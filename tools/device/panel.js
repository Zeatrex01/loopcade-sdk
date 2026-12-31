'use strict';

const $ = id => document.getElementById(id);
const token = location.hash.slice(1);
const labels = {
  idle: 'Waiting', connecting: 'Connecting', agent: 'Agent is playing',
  ready: 'Agent stopped', manual: 'Your turn', finished: 'Round over',
  stopped: 'Stopped', error: 'Test interrupted'
};
const clock = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const pad = n => String(n).padStart(2, '0');
let state, pending, timer, revision = 0;

function write(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}

async function request(path, body) {
  const res = await fetch('/' + path, {
    method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
    signal: AbortSignal.timeout(body ? 45000 : 4000),
    headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
    body: JSON.stringify(body)
  });
  if ([401, 403].includes(res.status)) throw Error('Open the current panel link from the terminal.');
  const data = await res.json();
  if (!res.ok || data.error) throw Error(data.error || 'The local tool did not respond.');
  return data;
}

function showError(reason) {
  $('error').hidden = !reason;
  write('error', reason ? (reason instanceof TypeError || reason.name === 'TimeoutError'
    ? 'The local tool cannot be reached. Check the terminal.' : reason.message) : '');
}

function controls() {
  const status = state?.status;
  const connected = ['connecting', 'agent', 'ready', 'manual', 'finished'].includes(status);
  $('manual').hidden = !['agent', 'ready', 'finished'].includes(status);
  $('stop').hidden = !connected;
  $('start').hidden = connected;
  $('manual').disabled = $('start').disabled = !state || !!pending;
  $('stop').disabled = pending === 'stop';
  $('report').disabled = !state || !(state.rounds.length || state.actions.length);
  $('live').disabled = !state || connected || !!pending;
  $('mode').hidden = connected;
}

function backdrop(title, note) {
  $('screen').hidden = true;
  $('placeholder').hidden = false;
  write('screenTitle', title);
  write('screenNote', note);
}

function preview(s) {
  const remote = ['agent', 'manual', 'ready', 'finished'].includes(s.status);
  write('signal', !remote ? 'USB' : !s.live ? 'Measuring' : s.frame ? 'Live' : 'Waiting');
  if (s.status === 'error') return backdrop('Check the connection',
    'Android SDK Platform-Tools must be installed on the computer. Check the phone with adb devices in the terminal. Unlock the phone, allow USB debugging and open Chrome.');
  if (!remote) return backdrop(labels[s.status], 'Turn on USB debugging on the phone and allow this computer.');
  if (!s.live) return backdrop('Measuring round', 'The live view is off. The test steps appear in the panel.');
  if (!s.frame?.startsWith('data:image/jpeg;base64,')) {
    return backdrop('Waiting for the image', 'If needed, tap the Chrome test tab on the phone.');
  }

  const image = new Image();
  image.onload = () => {
    if (state !== s) return;
    const screen = $('screen');
    const ctx = screen.getContext('2d');
    screen.width = image.width;
    screen.height = image.height;
    ctx.drawImage(image, 0, 0);
    if (s.tap && Date.now() - s.tap.at < 1000) {
      const r = Math.max(8, Math.min(image.width, image.height) * 0.04);
      ctx.beginPath();
      ctx.arc(s.tap.x * image.width, s.tap.y * image.height, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc93c80';
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    screen.hidden = false;
    $('placeholder').hidden = true;
  };
  image.onerror = () => { if (state === s) backdrop('No image', 'Waiting for a new frame.'); };
  image.src = s.frame;
}

function metrics() {
  const history = $('history');
  const rounds = state.rounds;
  // Follow the newest round unless the developer explicitly selects an earlier one.
  if (history.dataset.last !== String(rounds.at(-1)?.start)) {
    history.dataset.last = String(rounds.at(-1)?.start);
    history.replaceChildren(...rounds.map((r, i) =>
      new Option((i + 1) + ' · ' + (r.mode === 'manual' ? 'You' : 'Agent'), i)));
    history.selectedIndex = rounds.length - 1;
  }
  history.hidden = rounds.length < 2;
  const r = rounds[history.selectedIndex];
  write('round', !r ? 'Round measurements' : r.mode === 'manual' ? 'Your round' : 'Agent round');
  const seconds = Math.floor(r?.seconds);
  write('time', Number.isFinite(seconds) ? pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60) : '—');
  for (const id of ['inputs', 'fps', 'p95', 'errors']) {
    write(id, Number.isFinite(r?.[id]) ? number.format(r[id]) : '—');
  }
  $('errors').classList.toggle('problem', r?.errors > 0);
  const raf = r?.callbacks?.fps;
  const cadence = Number.isFinite(raf) ? 'Browser callbacks ' + number.format(raf) + '/s' : '';
  const hint = r?.sample ? 'p95 measures the gap between canvas draws.' : 'Waiting for canvas draws.';
  write('result', [r?.result, cadence, r && hint, r?.live && 'Live view can lower FPS.'].filter(Boolean).join(' · ') ||
    'Draw FPS counts canvas frames. Browser callbacks are reported separately.');
}

let displayed = [];
function events(actions) {
  const log = $('actions');
  const append = displayed.every((a, i) => actions[i]?.at === a.at &&
    actions[i].text === a.text && actions[i].kind === a.kind);
  if (append && actions.length === displayed.length) return;
  displayed = actions;
  const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 20;
  log.hidden = !actions.length;
  $('empty').hidden = !log.hidden;
  if (!append) log.replaceChildren();
  for (const action of actions.slice(log.childElementCount)) {
    const item = document.createElement('li');
    const at = document.createElement('time');
    at.textContent = clock.format(action.at);
    item.className = action.kind;
    item.append(at, document.createTextNode(action.text));
    log.append(item);
  }
  if (follow) log.scrollTop = log.scrollHeight;
}

function render(data) {
  if (!state) showError();
  events(data.actions);
  state = data;
  $('status').dataset.state = data.status;
  write('status', labels[data.status]);
  write('model', data.model || 'Android');
  write('game', data.game || 'Phone test');
  $('scenario').hidden = !data.scenario;
  write('scenario', data.scenario || '');
  const instructions = {
    idle: 'Connect the Android phone by USB and open Chrome. You can take over after the test starts.',
    ready: 'The agent has stopped sending touches. You can play a new round on the phone.',
    finished: 'You finished the round. Download the report or play another one.'
  };
  write('message', instructions[data.status] || data.message || '');
  controls();
  preview(data);
  metrics();
}

async function poll() {
  clearTimeout(timer);
  const current = ++revision;
  try {
    const data = await request('state');
    if (current === revision) render(data);
  } catch (err) {
    if (current !== revision) return;
    state = null;
    controls();
    write('status', 'Connection lost');
    $('status').dataset.state = 'error';
    write('message', '');
    write('signal', 'Offline');
    backdrop('Connection lost', 'The last measurements may be out of date.');
    showError(err);
  }
  if (current === revision) timer = setTimeout(poll, state ? 500 : 2500);
}

for (const command of ['start', 'manual', 'stop']) {
  $(command).onclick = async () => {
    pending = command;
    showError();
    controls();
    try {
      await request(command, command === 'start' ? { live: $('live').checked } : {});
    } catch (err) {
      if (pending === command) showError(err);
    } finally {
      if (pending === command) { pending = null; poll(); }
    }
  };
}

$('report').onclick = async () => {
  try {
    const data = await request('report');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    link.download = 'loopcade-device-qa.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch (err) { showError(err); }
};
$('history').onchange = () => { if (state) metrics(); };
$('live').onchange = () => write('hint', $('live').checked
  ? 'Turn the live view off when you measure FPS.' : 'Only measurements and test steps will be shown.');

if (token) poll();
else {
  backdrop('Link needed', 'Open the panel link from the terminal.');
  write('status', 'Not connected');
}
