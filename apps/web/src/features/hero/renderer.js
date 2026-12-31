import {
  NeutralToneMapping,
  DirectionalLight,
  HemisphereLight,
  VSMShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
  MathUtils,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createMedal } from './medal.js'

export function createRenderer(canvas, context) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 0.78
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  const scene = new Scene()
  const camera = new PerspectiveCamera(38, 1, 0.1, 30)
  camera.position.z = 9
  const medal = createMedal()
  scene.add(medal)

  // Bake the reflection probes once. Local lights supply the moving edge
  // highlights and cast the raised star's shadow onto the enamel.
  const studio = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(studio, 0.04, 0.1, 100, { size: 128 })
  scene.environment = environment.texture
  scene.environmentIntensity = 0.44
  studio.dispose()
  pmrem.dispose()
  scene.add(new HemisphereLight(0xfffaff, 0x8366f8, 0.51))
  const key = new DirectionalLight(0xfff6ff, 1.95)
  key.position.set(-3, 6, 4)
  key.castShadow = true
  key.shadow.mapSize.set(384, 384)
  key.shadow.normalBias = 0.006
  key.shadow.radius = 4
  key.shadow.blurSamples = 12
  key.shadow.camera.left = key.shadow.camera.bottom = -2.5
  key.shadow.camera.right = key.shadow.camera.top = 2.5
  key.shadow.camera.far = 16
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.0005
  scene.add(key)
  const rim = new DirectionalLight(0x9eacff, 2.6)
  rim.position.set(5, 1, 1)
  scene.add(rim)
  const fill = new DirectionalLight(0xad73ff, 1.9)
  fill.position.set(-2, -4, 1)
  scene.add(fill)
  return {
    resize(side) {
      if (side !== canvas.width || side !== canvas.height) renderer.setSize(side, side, false)
    },
    draw(t, x, y) {
      const cycle = (t * Math.PI * 2) / 6.8
      medal.rotation.set(
        MathUtils.degToRad(-14 + 6 * Math.sin(cycle + 0.75) - y * 11),
        MathUtils.degToRad(-27 + 13 * Math.sin(cycle) + x * 14),
        MathUtils.degToRad(-12 + 5 * Math.sin(cycle - 0.35) + x * 3),
        'ZYX',
      )
      key.position.x = -4 + Math.cos(cycle) * 1.6
      scene.environmentRotation.y = 0.4 + 0.23 * Math.sin(cycle)
      renderer.render(scene, camera)
    },
    dispose() {
      medal.children.forEach((part) => part.geometry.dispose())
      new Set(medal.children.map((part) => part.material)).forEach((material) => material.dispose())
      environment.dispose()
      key.shadow.dispose()
      renderer.dispose()
    },
  }
}
