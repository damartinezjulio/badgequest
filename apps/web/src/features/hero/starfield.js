import { halo, seedRandom } from './drawing.js'

// Build the distant star clouds once. Nearby points and diffraction spikes
// get their own motion so the sky has depth without a full-screen shader.
const TAU = Math.PI * 2
const palette = ['#bacfff', '#fff4df', '#e6dcff', '#fffaf1', '#a1baff', '#cfbeff']
function point(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}
function cloud(width, height, random) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.globalCompositeOperation = 'lighter'
  halo(ctx, width * 0.56, height * 0.46, height * 0.93, '#42199c77')
  // Multiple scales of irregular gas and dust along a diagonal band.
  for (let i = 0; i < 950; i++) {
    const u = random()
    const x = u * width
    const y =
      (0.84 - u * 0.72 + 0.13 * Math.sin(u * 10) + (random() + random() - 1) * 0.48) * height
    const radius = (0.016 + 0.22 * random() ** 3) * height
    halo(ctx, x, y, radius, random() > 0.55 ? '#5022a414' : '#37287914')
  }
  for (let i = 0; i < Math.floor((width * height) / 172); i++) {
    const x = random() * width,
      y = random() * height
    ctx.globalAlpha = random() ** 3 * 0.8 + 0.06
    point(ctx, x, y, 0.36 + random() ** 5 * 0.74, palette[i % palette.length])
  }
  return canvas
}
function glimmer(ctx, x, y, r, color) {
  halo(ctx, x, y, r * 9, color + '28')
  halo(ctx, x, y, r * 3.5, color + '6c')
  if (r > 1.3) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.22)
    for (let j = 0; j < 4; j++) {
      const length = r * (j % 2 ? 5.5 : 7)
      const beam = ctx.createLinearGradient(0, 0, length, 0)
      beam.addColorStop(0, color)
      beam.addColorStop(1, color + '00')
      ctx.fillStyle = beam
      ctx.beginPath()
      ctx.moveTo(0, -0.78)
      ctx.lineTo(length, 0)
      ctx.lineTo(0, 0.78)
      ctx.fill()
      ctx.rotate(Math.PI / 2)
    }
    ctx.restore()
  }
  point(ctx, x, y, r, '#fffefa')
}
function meteor(ctx, t, width, height) {
  const cycle = Math.floor((t + 4) / 9)
  const u = ((t + 4) % 9) / 1.05
  if (u > 1) return
  const x = width * ((cycle % 2 ? 0.99 : 0.57) - 0.27 * u)
  const y = height * (0.035 + 0.59 * u)
  const tail = Math.min(width * 0.14, 126)
  const light = ctx.createLinearGradient(x, y, x + tail, y - tail * 0.51)
  light.addColorStop(0, '#fffaff')
  light.addColorStop(0.13, '#c2cfffba')
  light.addColorStop(1, '#9c7aff00')
  ctx.globalAlpha = Math.sin(u * Math.PI) ** 2
  ctx.strokeStyle = light
  ctx.lineWidth = 1.15
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + tail, y - tail * 0.51)
  ctx.stroke()
  halo(ctx, x, y, 6, '#d5caff95')
  point(ctx, x, y, 1.25, 'white')
}

export function createSky(canvas) {
  const ctx = canvas.getContext('2d')
  let width, height, backdrop, stars
  function resize() {
    const dpr = Math.min(devicePixelRatio, 1.75)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    ctx.globalCompositeOperation = 'lighter'
    const random = seedRandom(10991)
    backdrop = cloud(canvas.width + 48, canvas.height + 48, random)
    stars = Array.from({ length: Math.round((width * height) / 1080) }, (_, i) => ({
      x: random() * width,
      y: random() * height,
      r: 0.26 + 1.48 * random() ** 9,
      phase: random() * TAU,
      speed: 0.5 + random() * 1.46,
      color: palette[i % palette.length],
    }))
    for (const [u, v] of [
      [0.34, 0.31],
      [0.644, 0.66],
      [0.63, 0.145],
      [0.75, 0.37],
      [0.278, 0.8],
    ]) {
      stars.push({
        x: u * width,
        y: v * height,
        r: 1.87,
        phase: random() * TAU,
        speed: 1.6,
        color: '#aebdff',
      })
    }
  }
  function draw(t, x, y) {
    if (!backdrop) return
    ctx.clearRect(0, 0, width, height)
    ctx.globalAlpha = 0.95
    ctx.drawImage(backdrop, -12 + x * 4, -12 + y * 4, width + 24, height + 24)
    for (const star of stars) {
      const p = star.phase + t * star.speed
      const sx = star.x + (x * 6 + Math.sin(p * 0.27) * 8) * star.r
      const sy = star.y + (y * 4 + Math.cos(p * 0.2) * 4) * star.r
      ctx.globalAlpha = 0.58 + 0.34 * Math.sin(p) + 0.06 * Math.sin(4.5 * p)
      if (star.r > 0.95) glimmer(ctx, sx, sy, star.r, star.color)
      else point(ctx, sx, sy, star.r, star.color)
    }
    meteor(ctx, t, width, height)
  }
  return { resize, draw }
}
