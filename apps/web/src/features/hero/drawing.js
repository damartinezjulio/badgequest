export function seedRandom(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
export function halo(ctx, x, y, r, color) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r)
  fill.addColorStop(0, color)
  fill.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = fill
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}
