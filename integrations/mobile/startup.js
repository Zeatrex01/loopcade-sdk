// Call once after the SDK welcome, before allocating heavy renderer resources.
// The host (never a save) owns the short-lived hint for an interrupted launch.
export async function beginRenderer(sdk, { capture } = {}) {
  const supported = sdk?.host?.get?.('startupProbe', false) === true && typeof sdk.request === 'function';
  const canCapture = supported && typeof capture === 'function' && typeof sdk.on === 'function'
    && sdk.host.get('captureFrame', false) === true;
  let finished = false, safeStart = false;
  async function send(type, data = null, timeout = 450) {
    try { return await sdk.request(type, data, { timeout }); }
    catch { return null; } // Standalone or a departing host must not block play.
  }
  if (supported) {
    if (canCapture) sdk.on('host', msg => {
      const id = msg?.data?.id;
      if (msg?.type !== 'capture_frame' || typeof id !== 'string' || !/^s[0-9]{1,10}$/.test(id)) return;
      let image = null;
      try {
        const current = capture();
        if (typeof current === 'string' && current.length <= 12e6 &&
            /^data:image\/(jpeg|png);base64,/.test(current)) image = current;
      } catch { /* A lost or unavailable surface is not a picture. */ }
      void send('renderer_image', { id, image }, 1500);
    });
    const result = await send('renderer_start', { captureFrame: canCapture });
    safeStart = result?.safeStart === true;
  }
  function finish(type) {
    if (!supported || finished) return;
    finished = true;
    void send(type);
  }
  return Object.freeze({
    supported, safeStart, canCapture,
    presented: () => finish('renderer_presented'),
    failed: () => finish('renderer_failed')
  });
}
