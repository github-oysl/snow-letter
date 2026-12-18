import assert from 'node:assert/strict'
import test from 'node:test'
import { detectorFor } from '../src/detector.js'

const assets = {
  workerUrl: 'offline',
  wasm: { wasmLoaderPath: new Blob(['loader']), wasmBinaryPath: new Blob(['binary']) },
  baseOptions: { modelAssetBuffer: Uint8Array.of(1) },
}
test('a failed worker falls back locally, keeping embedded files and camera lifetime scoped', async (t) => {
  let terminated = 0,
    closed = 0,
    paths
  class UnsupportedWorker {
    postMessage() {
      this.onmessage({ data: { error: 'OffscreenCanvas unavailable' } })
    }
    terminate() {
      terminated++
    }
  }
  for (const key of ['Worker', 'OffscreenCanvas', 'createImageBitmap']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
    globalThis[key] = UnsupportedWorker
  }
  const task = {
    async createFromOptions(wasm, options) {
      paths = wasm
      assert.equal(options.numPoses, 4)
      assert.equal(options.runningMode, 'VIDEO')
      assert.equal(await (await fetch(wasm.wasmLoaderPath)).text(), 'loader')
      assert.equal(await (await fetch(wasm.wasmBinaryPath)).text(), 'binary')
      return {
        detectForVideo: () => ({ landmarks: [] }),
        close() {
          closed++
        },
      }
    },
  }
  const controller = new AbortController()
  const detector = await detectorFor(assets, task, { numPoses: 4 }, controller.signal)
  assert.equal(terminated, 1)
  assert.equal(detector.background, false)
  assert.deepEqual(await detector.detect({}, 10), { landmarks: [] })
  for (const path of Object.values(paths)) await assert.rejects(fetch(path))
  controller.abort()
  assert.equal(closed, 1)
})

test('a camera closed during initialization releases the late detector', async () => {
  let finish,
    closed = 0
  const controller = new AbortController()
  const task = {
    createFromOptions: () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  }
  const pending = detectorFor(
    { ...assets, workerUrl: null },
    task,
    { numHands: 2 },
    controller.signal,
  )
  controller.abort()
  finish({
    close() {
      closed++
    },
  })
  await pending
  assert.equal(closed, 1)
})
