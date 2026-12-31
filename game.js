// A three-second round. One SDK start and one result per round.
const canvas = document.querySelector('#game')
const ctx = canvas.getContext('2d')
const sdk = window.Loopcade
const metrics = window.LoopcadeMetrics
let ready = false, paused = false, playing = false
let score = 0, remaining = 0, previous = 0, frame
const duration = 3000

function draw() {
  const tr = /^tr(-|$)/i.test(sdk.host.locale)
  document.documentElement.lang = tr ? 'tr' : 'en'
  const prompt = paused ? (tr ? 'Duraklatıldı' : 'Paused')
    : playing ? (tr ? 'Dokun!' : 'Tap!')
    : score ? (tr ? 'Tekrar dokun' : 'Tap to retry')
    : (tr ? 'Başlamak için dokun' : 'Tap to start')
  ctx.fillStyle = '#10172a'
  ctx.fillRect(0, 0, 540, 960)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f5f7ff'
  ctx.font = 'bold 48px system-ui'
  ctx.fillText('Tap Counter', 270, 245)
  ctx.fillStyle = '#58e7bd'
  ctx.font = 'bold 144px system-ui'
  ctx.fillText(score, 270, 510)
  ctx.fillRect(60, 600, 420 * remaining / duration, 8)
  ctx.font = '36px system-ui'
  ctx.fillText(prompt, 270, 715)
}

function update(now) {
  remaining = Math.max(0, remaining - Math.max(0, now - previous))
  previous = now
  if (!remaining) {
    playing = false
    sdk.end({ score })
    metrics?.emit('run_end', { score })
  }
}

function tick() {
  if (!playing || paused) return
  const now = performance.now()
  metrics?.frame(now)
  update(now)
  draw()
  if (playing) frame = requestAnimationFrame(tick)
}

function tap() {
  if (!ready || paused) return
  if (!playing) {
    sdk.play()
    metrics?.emit('run_start')
    playing = true
    score = 0
    remaining = duration
    previous = performance.now()
    frame = requestAnimationFrame(tick)
  } else update(performance.now())
  if (playing) score++
  draw()
}

sdk.on('welcome', draw)
sdk.on('pause', () => {
  paused = true
  cancelAnimationFrame(frame)
  metrics?.pause(true)
  draw()
})
sdk.on('resume', () => {
  if (!paused) return
  paused = false
  metrics?.pause(false)
  previous = performance.now()
  if (playing) frame = requestAnimationFrame(tick)
  draw()
})
canvas.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) tap() })
window.addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) tap() })
sdk.init({ canvas }).then(() => {
  ready = true
  draw()
  metrics?.emit('game_ready')
}).catch(() => {
  ctx.fillStyle = 'white'
  ctx.font = '24px system-ui'
  ctx.fillText('Could not load loopcade.json', 45, 480)
})
