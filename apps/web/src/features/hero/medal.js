import {
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Path,
  Shape,
  Vector2,
  Float32BufferAttribute,
} from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Cut a tangent arc at every vertex, including the valleys of the star.
function outline(radius, star = false, hole = false) {
  const count = star ? 10 : 6
  const corners = Array.from({ length: count }, (_, i) => {
    const angle = Math.PI / 2 + (i * Math.PI * 2) / count
    const r = star && i % 2 ? radius * 0.545 : radius
    return new Vector2(Math.cos(angle) * r, Math.sin(angle) * r)
  })
  if (hole) corners.reverse()
  const curve = hole ? new Path() : new Shape()
  const soften = star ? 0.215 : 0.145
  corners.forEach((point, i) => {
    const start = point.clone().lerp(corners[(i + count - 1) % count], soften)
    const end = point.clone().lerp(corners[(i + 1) % count], soften)
    if (i === 0) curve.moveTo(start.x, start.y)
    else curve.lineTo(start.x, start.y)
    curve.quadraticCurveTo(point.x, point.y, end.x, end.y)
  })
  curve.closePath()
  return curve
}

// The upper edge faces the key light. Use a two-tone enamel finish under
// the clear coat, so a reflection can travel over the gradient as it tilts.
function enamel(geometry, radius, colors) {
  const positions = geometry.getAttribute('position')
  const tint = new Color()
  const [bottom, top] = colors.map((hex) => new Color(hex))
  const shades = []
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i) - 0.25 * positions.getX(i)
    tint.lerpColors(bottom, top, Math.max(0, Math.min(1, 0.45 + y / (radius * 1.6))))
    shades.push(tint.r, tint.g, tint.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(shades, 3))
}

export function createMedal() {
  const medal = new Group()
  function layer(name, radius, z, depth, bevel, material, { hole, star = false, colors } = {}) {
    const shape = outline(radius, star)
    if (hole) shape.holes.push(outline(hole, false, true))
    const geometry = new ExtrudeGeometry(shape, {
      depth,
      curveSegments: 12,
      bevelSegments: 6,
      bevelSize: bevel,
      bevelThickness: bevel,
    })
    // Welding just the positions gives the curved bevels continuous normals.
    geometry.deleteAttribute('uv')
    geometry.deleteAttribute('normal')
    const smooth = mergeVertices(geometry)
    geometry.dispose()
    smooth.computeVertexNormals()
    // Keep the broad faces planar. Interpolating bevel normals across the
    // triangulated cap would leave faint diagonal creases in the reflections.
    const { position, normal } = smooth.attributes
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) >= depth + bevel - 1e-5) normal.setXYZ(i, 0, 0, 1)
    }
    if (colors) enamel(smooth, radius, colors)
    const part = new Mesh(smooth, material)
    part.name = name
    part.renderOrder = -z // Draw the inlay first so hidden faces skip shading.
    part.position.z = z
    part.castShadow = star
    part.receiveShadow = name === 'Enamel'
    medal.add(part)
  }
  const chrome = new MeshPhysicalMaterial({
    color: 0xada2ff,
    metalness: 0.87,
    roughness: 0.18,
    clearcoat: 0.6,
  })
  const violet = new MeshPhysicalMaterial({
    color: 0x593ac4,
    metalness: 0.62,
    roughness: 0.21,
    clearcoat: 0.65,
  })
  const dark = new MeshPhysicalMaterial({ color: 0x291a70, metalness: 0.63, roughness: 0.21 })
  const light = new MeshPhysicalMaterial({
    color: 0xede8ff,
    metalness: 0.65,
    roughness: 0.16,
    emissive: 0x47309a,
  })
  const face = new MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.39,
    roughness: 0.36,
    clearcoat: 0.14,
  })
  const pearl = new MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.49,
    roughness: 0.27,
    clearcoat: 0.42,
    clearcoatRoughness: 0.19,
  })
  layer('Back', 2.5, -0.39, 0.26, 0.105, violet)
  layer('Edge band', 2.596, -0.24, 0.045, 0.018, chrome)
  layer('Inset', 2.51, -0.13, 0.25, 0.04, dark)
  layer('Pinstripe', 2.54, -0.02, 0.022, 0.012, light)
  layer('Case', 2.56, 0.12, 0.19, 0.085, violet)
  layer('Polished bezel', 2.585, 0.32, 0.14, 0.055, chrome, { hole: 2.52 })
  layer('Anodized rim', 2.465, 0.34, 0.13, 0.04, violet, { hole: 2.3 })
  layer('Inner trim', 2.275, 0.385, 0.104, 0.018, light, { hole: 2.241 })
  layer('Recess', 2.235, 0.34, 0.08, 0.022, dark)
  layer('Enamel', 2.14, 0.395, 0.037, 0.031, face, { colors: [0x20169a, 0x6955ed] })
  layer('Star bevel', 1.69, 0.5, 0.095, 0.061, chrome, { star: true })
  layer('Pearl inlay', 1.61, 0.61, 0.107, 0.075, pearl, {
    star: true,
    colors: [0x9581ee, 0xfffaff],
  })
  return medal
}
