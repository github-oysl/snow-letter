import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const wasm = fileURLToPath(new URL('wasm/', import.meta.resolve('@mediapipe/tasks-vision')))
test('both wasm variants are local and match the installed MediaPipe version', () => {
  for (const name of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
    for (const ext of ['js', 'wasm']) {
      const hash = (path) =>
        createHash('sha256')
          .update(readFileSync(path + name + '.' + ext))
          .digest('hex')
      assert.equal(hash('assets/vision/'), hash(wasm))
    }
  }
  assert.equal(statSync('assets/vision/hand.task').size, 7819105)
  assert.equal(statSync('assets/vision/pose.task').size, 5777746)
})
