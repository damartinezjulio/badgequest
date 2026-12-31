// The UI sends the latest pose only when the previous frame is finished.
// Keep the WebGL context, mesh construction and shader compilation off the UI thread.
let model

self.onmessage = async ({ data }) => {
  try {
    if (data.canvas) {
      const context = data.canvas.getContext('webgl2', { alpha: true, antialias: true })
      if (!context) return self.postMessage('fallback')
      data.canvas.addEventListener('webglcontextlost', () => self.postMessage('fallback'))
      const { createRenderer } = await import('./renderer.js')
      model = createRenderer(data.canvas, context)
    }
    model.resize(data.side)
    model.draw(data.time, data.x, data.y)
    self.postMessage('drawn')
  } catch (error) {
    console.warn('Using the rendered medal image', error)
    self.postMessage('fallback')
  }
}
