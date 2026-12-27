// Optional Canvas actors. The game owns the clock, decoded images and shared renderer.
// Compensated summation keeps fractional steps (e.g. 1/60 s) on the same
// timeline as the game. Never round each step or discard a loop's overshoot.
function clock() {
  let time = 0, lost = 0
  return dt => {
    const step = dt - lost
    const next = time + step
    lost = (next - time) - step
    time = next
    return time
  }
}

// Keyframe stores keys and clip lengths as float32 seconds. Match that
// precision inside each lap, without rounding the entire session to float32.
function clipClock(duration, loop, entry) {
  const advance = clock()
  const ms = Math.round(duration * 1000) / 1000
  // Restore an authored millisecond boundary only when it round-trips exactly.
  const period = Math.fround(ms) === duration ? ms : duration
  let previous = 0
  return dt => {
    // Let the mixer dispatch the seam first. Rebase before the next step so
    // converting its track time to float32 doesn't lose pose precision.
    if (loop && duration > 0 && entry?.trackTime >= duration) entry.trackTime %= duration
    const elapsed = advance(dt)
    const lap = loop && period > 0 ? Math.floor(elapsed / period) : 0
    // A rounded lap product can be just above elapsed at an exact boundary.
    const local = Math.max(0, elapsed - lap * period)
    const target = lap * duration + Math.fround(local)
    const delta = target - previous
    previous = target
    return delta
  }
}

export function keyframeActor(engine, { skeleton, atlas, pages, clip, loop = true, onEvent, renderer }) {
  const model = engine.compileSkeleton(skeleton)
  const parsed = engine.parseAtlas(atlas)
  for (const { name } of parsed.pages) if (!pages.get(name)) throw Error('Missing atlas page: ' + name)
  const regions = engine.atlasRegions(parsed)
  const pose = new engine.Pose(model)
  const mixer = new engine.Mixer(model, { pose })
  if (onEvent) mixer.addListener({ event: ({ event }) => onEvent(event) })
  const painter = renderer ?? engine.createCanvasRenderer({
    makeCanvas: (width, height) => Object.assign(document.createElement('canvas'), { width, height })
  })
  let advance
  function play(name, repeat = true) {
    const animation = model.animations.get(name)
    if (!animation) return false
    const entry = mixer.setAnimation(0, name, { loop: repeat, mix: 0 })
    advance = clipClock(animation.duration, repeat, entry)
    mixer.apply()
    return true
  }
  if (!play(clip, loop)) throw Error('Unknown clip: ' + clip)
  return {
    play,
    update(dt) { if (Number.isFinite(dt) && dt > 0) mixer.step(advance(dt)) },
    draw(ctx, x = 0, y = 0, scale = 1) {
      const { draws } = engine.collectDraws(pose, regions)
      ctx.save()
      try {
        ctx.translate(x - ctx.canvas.width / 2, y - ctx.canvas.height / 2)
        painter.render(ctx, draws, name => pages.get(name), { x: 0, y: 0, scale })
      } finally { ctx.restore() }
    }
  }
}

// Single horizontal sheet. Durations are in milliseconds, dt is in seconds.
export function sheetActor(image, { frames, durations, anchor, loop = true }) {
  const pixels = image?.naturalWidth ?? image?.width
  const height = image?.naturalHeight ?? image?.height
  if (!Number.isSafeInteger(frames) || frames < 1 || !Array.isArray(durations) ||
      durations.length !== frames || !Array.isArray(anchor) || anchor.length !== 2 ||
      !Number.isFinite(anchor[0]) || !Number.isFinite(anchor[1]) ||
      !Number.isSafeInteger(pixels) || pixels < frames || !Number.isSafeInteger(height) || height < 1)
    throw Error('Invalid frame count, durations, anchor or image dimensions')
  const ends = [], addDuration = clock()
  for (const ms of durations) {
    if (!Number.isFinite(ms) || ms <= 0) throw Error('Invalid frame duration')
    const end = addDuration(ms)
    if (!Number.isFinite(end) || end <= (ends.at(-1) ?? 0)) throw Error('Invalid strip duration')
    ends.push(end)
  }
  const total = ends.at(-1)
  // A strip resized as one image can have fractional source rectangles.
  const width = pixels / frames
  const advance = clock()
  let frame = 0
  return {
    get frame() { return frame },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return
      const elapsed = advance(dt) * 1000
      // Account for roundoff at a boundary, including the end of a loop.
      const time = (loop ? elapsed % total : elapsed) + 4 * Number.EPSILON * elapsed
      frame = 0
      if (loop && time >= total) return
      while (frame < frames - 1 && time >= ends[frame]) frame++
    },
    draw(ctx, x = 0, y = 0, scale = 1) {
      ctx.drawImage(image, frame * width, 0, width, height, x - anchor[0] * scale,
        y - anchor[1] * scale, width * scale, height * scale)
    }
  }
}
