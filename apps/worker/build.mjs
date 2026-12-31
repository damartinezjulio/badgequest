import { build } from 'vite'
import { fileURLToPath } from 'node:url'
const path = (name) => fileURLToPath(new URL(name, import.meta.url))
await build({
  configFile: false,
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: path('dist/server'),
    emptyOutDir: true,
    lib: { entry: path('index.mjs'), formats: ['es'], fileName: () => 'index.js' },
  },
})
