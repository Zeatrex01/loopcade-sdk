// Node only. Never expose adb, a CDP method name, or the debugging socket to the panel.
import { execFile } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { promisify } from 'node:util';
import { setTimeout as wait } from 'node:timers/promises';

const run = promisify(execFile);
const chrome = 'localabstract:chrome_devtools_remote';
const closed = () => new Error('The Android test tab disconnected.');

async function adb(...args) {
  const env = { ...process.env };
  // Ignore inherited remote adb configuration. Never use a shell or print serial numbers.
  for (const name of Object.keys(env)) {
    if (/^(ADB_SERVER_SOCKET|ANDROID_ADB_SERVER_ADDRESS|ANDROID_ADB_SERVER_PORT|ANDROID_SERIAL)$/i.test(name))
      delete env[name];
  }
  try {
    const { stdout } = await run('adb', args, { timeout: 6000, maxBuffer: 65536, windowsHide: true, env });
    return stdout.trim();
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('Install Android SDK Platform-Tools and add adb to PATH.');
    throw Error('ADB failed. Check USB authorization and update Android SDK Platform-Tools.');
  }
}

async function selectUsb(command, serial) {
  const rows = (await command('devices', '-l')).split(/\r?\n/).map(line => line.trim().split(/\s+/))
    .filter(([id, state]) => state === 'device' && /^\w[\w.-]*$/.test(id)
      && !/^emulator-|_adb-tls-connect\./.test(id) && (!serial || id === serial));
  // Some Windows drivers omit the "usb:" path. Let adb select the single USB transport.
  const explicit = rows.filter(row => row.some(field => field.startsWith('usb:')));
  const single = rows.length && !explicit.length ? await command('-d', 'get-serialno').catch(() => '') : '';
  const usb = explicit.length ? explicit : rows.filter(([id]) => id === single);
  if (usb.length > 1) throw Error('Multiple USB devices. Select one with --serial.');
  if (!usb.length) throw Error('Connect one Android phone via USB, authorize debugging and open Chrome.');
  const [id, , ...info] = usb[0];
  const model = info.find(field => field.startsWith('model:'))?.slice(6);
  return { id, model: model?.replaceAll('_', ' ').slice(0, 64) || 'Android' };
}

// Bind to a *new page* socket only. A command timeout or a navigation outside the
// test wrapper permanently stops event delivery, including any screencast output.
function pageChannel(socket, expected, disconnect) {
  const events = new EventEmitter();
  const pending = new Map();
  let next = 0, main, owned = false, stopped = false;
  function stop(notify) {
    if (stopped) return;
    stopped = true;
    events.removeAllListeners();
    for (const request of pending.values()) request.reject(closed());
    pending.clear();
    if (socket.readyState <= 1) socket.close();
    if (notify) disconnect();
  }
  function send(method, params = {}) {
    if (stopped || socket.readyState !== 1) return Promise.reject(closed());
    const id = ++next;
    let timer;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      timer = setTimeout(() => stop(true), 6000);
      socket.send(JSON.stringify({ id, method, params }));
    }).finally(() => { clearTimeout(timer); pending.delete(id); });
  }
  function check(frame) {
    if (frame.url === expected && !frame.urlFragment && !frame.unreachableUrl) {
      owned = true;
      main = frame.id;
    } else if (owned || (frame.url && frame.url !== 'about:blank')) {
      owned = false;
      stop(true);
    }
  }
  socket.addEventListener('message', ({data}) => {
    if (stopped) return;
    let message;
    try { message = JSON.parse(data); } catch { return stop(true); }
    const { id, method, params, error, result } = message;
    if (id) {
      const request = pending.get(id);
      if (!request) return;
      if (error) request.reject(Error('Chrome refused a test command (' + error.code + ').'));
      else request.resolve(result);
      return;
    }
    if (method === 'Page.frameNavigated' && !params.frame.parentId) check(params.frame);
    if ((method === 'Page.navigatedWithinDocument' || method === 'Page.frameStartedNavigating') &&
        params.frameId === main) check({ id: main, url: params.url });
    if (method === 'Inspector.detached' || method === 'Inspector.targetCrashed') return stop(true);
    if (owned && !stopped) events.emit(method, params);
  });
  socket.addEventListener('error', () => stop(true));
  socket.addEventListener('close', () => stop(true));
  return {
    send,
    on(event, callback) {
      events.on(event, callback);
      return () => events.off(event, callback);
    },
    async ready() {
      await send('Page.enable');
      const deadline = Date.now() + 6000;
      do {
        check((await send('Page.getFrameTree')).frameTree.frame);
        if (stopped) throw closed();
        if (owned) return;
        await wait(75);
      } while (Date.now() < deadline);
      throw Error('Android Chrome could not load the local test page.');
    },
    async close() {
      events.removeAllListeners();
      try {
        if (!stopped && owned) {
          check((await send('Page.getFrameTree')).frameTree.frame);
          if (!stopped && owned) await send('Page.close');
        }
      } catch { /* The tab may already be gone. */ }
      stop(false);
    }
  };
}

// Some Android Chrome versions return 500 for PUT /json/new. Ask Chrome to
// create just our local test tab. Never list, attach to or reuse existing tabs.
async function createTestTab(host, game, request, Socket) {
  const response = await request('http://' + host + '/json/new?' + encodeURIComponent(game),
    { method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(6000) });
  if (response.ok) return response.json();
  if (response.status !== 500) throw closed();

  const info = await request('http://' + host + '/json/version',
    { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(6000) });
  if (!info.ok) throw closed();
  const { webSocketDebuggerUrl } = await info.json();
  const endpoint = 'ws://' + host + '/devtools/browser';
  if (typeof webSocketDebuggerUrl !== 'string' || !webSocketDebuggerUrl.startsWith(endpoint)
      || !/^(?:\/[\w-]{1,128})?$/.test(webSocketDebuggerUrl.slice(endpoint.length))) throw closed();

  const socket = new Socket(webSocketDebuggerUrl);
  const signal = AbortSignal.timeout(6000);
  try {
    await once(socket, 'open', { signal });
    const reply = new Promise((resolve, reject) => {
      socket.addEventListener('message', ({ data }) => {
        try {
          const message = JSON.parse(data);
          if (message.id !== 1) return;
          if (message.error || typeof message.result?.targetId !== 'string') return reject(closed());
          resolve({ type: 'page', id: message.result.targetId, url: game });
        } catch { reject(closed()); }
      });
      for (const event of ['close', 'error']) socket.addEventListener(event, () => reject(closed()), { once: true });
      signal.addEventListener('abort', () => reject(closed()), { once: true });
      socket.send(JSON.stringify({ id: 1, method: 'Target.createTarget', params: { url: game } }));
    });
    return await reply;
  } finally {
    if (socket.readyState <= 1) socket.close();
  }
}

export async function connectAndroid({ port, path, serial, onDisconnect },
  { command = adb, request = fetch, Socket = WebSocket } = {}) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^\/[\w/-]+$/.test(path))
    throw Error('Invalid local game address.');
  const game = 'http://127.0.0.1:' + port + path;
  const { id, model } = await selectUsb(command, serial);
  const device = (...args) => command('-s', id, ...args);
  const local = 'tcp:' + port;
  let reverse, forward, page, active = false, closing;

  // Avoid deleting a mapping replaced by another adb client during this session.
  async function release(kind, from, to) {
    const list = await device(kind, '--list');
    const ours = list.split(/\r?\n/).some(line => {
      const fields = line.trim().split(/\s+/);
      return (kind === 'reverse' || fields[0] === id) && fields.at(-2) === from && fields.at(-1) === to;
    });
    if (ours) await device(kind, '--remove', from);
  }
  function close() {
    active = false;
    return closing ??= (async () => {
      await page?.close();
      // Attempt both removals even if one fails. A detached phone releases them automatically.
      const results = await Promise.allSettled([
        forward && release('forward', forward, chrome),
        reverse && release('reverse', local, local)
      ]);
      if (results.some(r => r.status === 'rejected')) throw Error('Disconnect USB to release the test mappings.');
    })();
  }
  function disconnected() {
    if (active) {
      void close().catch(() => {}); // The caller also awaits this same cleanup promise.
      onDisconnect?.(closed());
    }
  }
  try {
    await device('reverse', '--no-rebind', local, local);
    reverse = true;
    const debugPort = await device('forward', '--no-rebind', 'tcp:0', chrome);
    if (!/^\d{4,5}$/.test(debugPort) || +debugPort < 1024 || +debugPort > 65535)
      throw Error('ADB did not allocate a debugging port.');
    forward = 'tcp:' + debugPort;
    const host = '127.0.0.1:' + debugPort;
    try {
      const target = await createTestTab(host, game, request, Socket);
      if (target.type !== 'page' || typeof target.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(target.id) ||
          (target.url && target.url !== 'about:blank' && target.url !== game)) throw closed();
      // Never follow a supplied WebSocket address or enumerate existing tabs.
      const socket = new Socket('ws://' + host + '/devtools/page/' + target.id);
      page = pageChannel(socket, game, disconnected);
      await once(socket, 'open', { signal: AbortSignal.timeout(6000) });
    } catch {
      throw Error('Cannot create a test tab. Unlock Android, open Chrome and check USB debugging.');
    }
    // Remove the browser-wide debugging listener. The accepted page stream stays open.
    await release('forward', forward, chrome);
    forward = null;
    await page.ready();
    active = true;
    const send = (method, params) => active ? page.send(method, params) : Promise.reject(closed());
    return { model, close, send, on: page.on };
  } catch (error) {
    await close();
    throw error;
  }
}
