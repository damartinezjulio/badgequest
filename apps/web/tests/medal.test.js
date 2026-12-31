import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3 } from 'three'
import { createMedal } from '../src/features/hero/medal.js'

test('the pearl sits above its bevel and casts onto the recessed face', () => {
  const medal = createMedal()
  const pearl = medal.getObjectByName('Pearl inlay')
  const bevel = medal.getObjectByName('Star bevel')
  const enamel = medal.getObjectByName('Enamel')
  const top = (mesh) => new Box3().setFromObject(mesh).max.z
  assert.ok(top(pearl) > top(bevel) && top(bevel) > top(enamel))
  assert.ok(pearl.castShadow && enamel.receiveShadow)
})

test('the star cap stays flat across all triangulation seams', () => {
  const { position, normal } = createMedal().getObjectByName('Pearl inlay').geometry.attributes
  const z = Math.max(...Array.from({ length: position.count }, (_, i) => position.getZ(i)))
  for (let i = 0; i < position.count; i++) {
    assert.ok(Number.isFinite(normal.getZ(i)))
    if (position.getZ(i) === z) assert.equal(normal.getZ(i), 1)
  }
})
