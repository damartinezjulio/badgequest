export function resolution(width) {
  const density = devicePixelRatio * (window.visualViewport?.scale ?? 1)
  return Math.min(1536, Math.ceil(width * Math.max(1.4, density * 1.15)))
}

export function createAnimation(emblem) {
  const canvas = emblem.querySelector('canvas')
  const poster = emblem.querySelector('img')
  let worker,
    busy = false,
    ready = false,
    failed = !canvas.transferControlToOffscreen
  let side = resolution(emblem.clientWidth)
  function showModel(show) {
    canvas.hidden = !show
    poster.hidden = show
  }
  function fallback() {
    worker?.terminate()
    failed = true
    showModel(false)
  }
  return {
    resize() {
      side = resolution(emblem.clientWidth)
    },
    reset() {
      showModel(false)
    },
    draw(time, x, y) {
      if (failed) return
      if (ready && canvas.hidden) showModel(true)
      if (busy) return
      const pose = { side, time, x, y }
      busy = true
      if (worker) return worker.postMessage(pose)
      try {
        worker = new Worker(new URL('./medal.worker.js', import.meta.url), { type: 'module' })
        worker.onerror = fallback
        worker.onmessage = ({ data }) => {
          if (data !== 'drawn') return fallback()
          ready = true
          busy = false
        }
        const surface = canvas.transferControlToOffscreen()
        worker.postMessage({ ...pose, canvas: surface }, [surface])
      } catch {
        fallback()
      }
    },
  }
}
