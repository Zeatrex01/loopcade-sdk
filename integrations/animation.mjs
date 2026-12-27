// Optional Canvas actors. The game owns the clock, decoded images and shared renderer.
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
  function play(name, repeat = true) {
    if (!model.animations.has(name)) return false
    mixer.setAnimation(0, name, { loop: repeat, mix: 0 })
    mixer.apply()
    return true
  }
  if (!play(clip, loop)) throw Error('Unknown clip: ' + clip)
  return {
    play,
    update(dt) { if (Number.isFinite(dt) && dt > 0) mixer.step(dt) },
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
  if (!Number.isSafeInteger(frames) || frames < 1 || !Array.isArray(durations) ||
      durations.length !== frames || !durations.every(n => Number.isFinite(n) && n > 0) ||
      !Array.isArray(anchor) || anchor.length !== 2 || !anchor.every(Number.isFinite) ||
      !(image?.width > 0 && image.height > 0) || image.width % frames)
    throw Error('Invalid frame count, durations, anchor or image dimensions')
  let time = 0, frame = 0
  const total = durations.reduce((sum, n) => sum + n, 0)
  const width = image.width / frames
  return {
    get frame() { return frame },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return
      time = loop ? (time + dt * 1000) % total : Math.min(total, time + dt * 1000)
      let remaining = time
      frame = 0
      while (frame < frames - 1 && remaining >= durations[frame]) remaining -= durations[frame++]
    },
    draw(ctx, x = 0, y = 0, scale = 1) {
      ctx.drawImage(image, frame * width, 0, width, image.height, x - anchor[0] * scale,
        y - anchor[1] * scale, width * scale, image.height * scale)
    }
  }
}
