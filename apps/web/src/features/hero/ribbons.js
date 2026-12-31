import { halo, seedRandom } from './drawing.js'

export function createRibbons(sky) {
  const ctx = sky.getContext('2d')
  const random = seedRandom(10991)
  const ribbons = [
    ['#7042ff00', '#7243ff', '#9a60ff', '#745dff00'],
    ['#692bff00', '#4d4cff', '#6951ff', '#e16aff00'],
    ['#a16bff00', '#8635ff', '#b64bfa', '#4166ff00'],
  ].map((colors) => ({
    colors,
    lines: Array.from({ length: 24 }, (_, i) => ({
      u: i / 23,
      width: 0.7 + random() * 1.9,
      opacity: (0.027 + 0.196 * (i / 23) ** 4) * (0.4 + random()),
    })),
  }))
  function resize() {
    const scale = Math.min(window.devicePixelRatio, 1.75)
    sky.width = Math.round(sky.clientWidth * scale)
    sky.height = Math.round(sky.clientHeight * scale)
    ctx.scale(sky.width / 1160, sky.height / 320)
    ctx.globalCompositeOperation = 'lighter'
    for (const ribbon of ribbons) {
      ribbon.gradient = ctx.createLinearGradient(75, 0, 1100, 0)
      ribbon.colors.forEach((c, j) => ribbon.gradient.addColorStop([0, 0.45, 0.68, 1][j], c))
    }
  }

  // Move the control points independently, keeping all three ribbons
  // crossing near the medal. Lights travel along the outermost strands.
  function drawRibbon({ gradient, lines }, i, time) {
    const phase = time * 0.89 + i * 2.2
    const a = 44 * Math.sin(phase),
      b = 52 * Math.sin(phase - 1.75)
    const x1 = [345, 475, 238][i],
      x2 = [631, 596, 650][i]
    let y0, y1, y2, y3
    ctx.strokeStyle = gradient
    for (const { u, width, opacity } of lines) {
      if (i === 0) {
        y0 = 117 + 200 * u
        y1 = 100 + 215 * u
        y2 = 440 - 380 * u
        y3 = -210 + 236 * u
      } else if (i === 1) {
        y0 = 326 - 139 * u
        y1 = 324 + 128 * u
        y2 = 2 + 58 * u
        y3 = -44 - 130 * u
      } else {
        y0 = 70 - 127 * u
        y1 = -100 + 210 * u
        y2 = 510 - 127 * u
        y3 = 65 - 140 * u
      }
      y1 += a * (0.4 + u)
      y2 += b * u
      y3 -= a * 0.8
      ctx.lineWidth = width
      ctx.globalAlpha = opacity * (0.92 + 0.22 * Math.cos(phase + u * 5))
      ctx.beginPath()
      ctx.moveTo(0, y0)
      ctx.bezierCurveTo(x1, y1, x2, y2, 1160, y3)
      ctx.stroke()
    }
    const t = (time / (4.8 + i * 0.65) + 0.31 * i + 0.28) % 1
    const s = 1 - t
    const x = 3 * s * s * t * x1 + 3 * s * t * t * x2 + t ** 3 * 1160
    const y = s ** 3 * y0 + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t ** 3 * y3
    ctx.globalAlpha = Math.sin(t * Math.PI) ** 2
    halo(ctx, x, y, 21, '#9563ffb5')
    halo(ctx, x, y, 4, '#faf1ff')
  }

  function draw(time) {
    ctx.clearRect(0, 0, 1160, 320)
    ribbons.forEach((r, i) => drawRibbon(r, i, time))
  }
  return { draw, resize }
}
