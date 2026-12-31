import { createAnimation } from './animation.js'
import './hero.css'
import { createSky } from './starfield.js'
import { createRibbons } from './ribbons.js'

export function startHero() {
  const scene = document.querySelector('.scene')
  const hero = scene.closest('.hero')
  const emblem = document.querySelector('#emblem')
  const animation = createAnimation(emblem)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const sky = createSky(document.querySelector('#starfield'))
  const ribbons = createRibbons(document.querySelector('#aurora'))
  const pointer = { x: 0, y: 0 }
  let x = 0,
    y = 0,
    time = 0,
    previous = 0,
    lastSky = -1,
    frame = 0
  let visible = false
  function background() {
    sky.draw(time, x, y)
    ribbons.draw(time)
    lastSky = time
  }
  function tick(now) {
    const dt = previous ? Math.min(0.2, (now - previous) / 1000) : 0
    previous = now
    time += dt
    const damping = 1 - Math.exp(-5.8 * dt)
    x += (pointer.x - x) * damping
    y += (pointer.y - y) * damping
    if (time - lastSky >= 0.032) background()
    // Give the poster and search field two paints before starting WebGL.
    if (time > 0.08) animation.draw(time, x, y)
    const phase = (time * Math.PI * 2) / 6.8
    emblem.style.transform =
      'translate(' + 1.35 * Math.sin(phase * 2) + '%,' + 3.8 * Math.sin(phase + 1.1) + '%)'
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    const active = visible && !document.hidden && !reduce.matches
    if (active && !frame) {
      previous = 0
      frame = requestAnimationFrame(tick)
    } else if (!active) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    if (reduce.matches) {
      time = x = y = 0
      animation.reset()
      emblem.style.transform = ''
      background()
    }
  }
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !frame) return
    const rect = emblem.getBoundingClientRect()
    const clamp = (v) => Math.max(-1, Math.min(1, v))
    pointer.x = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1)
    pointer.y = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1)
  })
  hero.addEventListener('pointerleave', () => {
    pointer.x = pointer.y = 0
  })
  document.addEventListener('visibilitychange', sync)
  reduce.addEventListener('change', sync)
  new ResizeObserver(() => {
    sky.resize()
    ribbons.resize()
    background()
  }).observe(scene)
  // Browser zoom can change the device pixel ratio without resizing the hero.
  function updateResolution() {
    animation.resize()
  }
  new ResizeObserver(updateResolution).observe(emblem)
  window.addEventListener('resize', updateResolution)
  window.visualViewport?.addEventListener('resize', updateResolution)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  }).observe(scene)
}
