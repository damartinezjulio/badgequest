"""Generate the fallback at the medal's initial angle using the Vite dev server."""

import base64
import os
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

web = Path(__file__).resolve().parents[1] / "apps" / "web"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(device_scale_factor=4, reduced_motion="reduce")
    page.route("**/api/**", lambda route: route.abort())
    page.goto(os.getenv("DEV_URL", "http://localhost:5173"))
    data = page.evaluate("""async () => {
      const { createRenderer } = await import('/src/features/hero/renderer.js')
      const canvas = document.querySelector('#emblem canvas')
      const gl = canvas.getContext('webgl2', {alpha:true, antialias:true})
      const model = createRenderer(canvas, gl)
      model.resize(1206)
      model.draw(0,0,0)
      return canvas.toDataURL('image/webp', .98).split(',')[1]
    }""")
    browser.close()
    (web / "public/static/emblem.webp").write_bytes(base64.b64decode(data))
