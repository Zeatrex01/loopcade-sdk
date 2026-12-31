const count = n => Number.isSafeInteger(n) && n >= 0;

export function frames(value) {
  const fail = message => { throw new Error(message); };
  if (!value || !count(value.frames) || value.frames < 60 || value.frames > 1200 ||
      ![value.p95Ms,value.fps].every(n=>Number.isFinite(n)&&n>0&&n<=60000) ||
      !count(value.over33Ms) || value.over33Ms>value.frames) fail('Use 60 to 1200 active frame samples.');
  const {frames,fps,p95Ms,over33Ms} = value;
  const tail = frames - Math.ceil(frames * 0.95);
  if ((p95Ms > 1000 / 30) !== (over33Ms > tail)) fail('Frame report has inconsistent p95 and slow frame counts.');
  // Optional: reports made before guide.20 have no median.
  const {medianMs} = value;
  if (medianMs!==undefined && !(Number.isFinite(medianMs)&&medianMs>0&&medianMs<=p95Ms)) fail('Frame report has an invalid median.');
  return {frames,fps,...(medianMs===undefined?{}:{medianMs}),p95Ms,over33Ms};
}
