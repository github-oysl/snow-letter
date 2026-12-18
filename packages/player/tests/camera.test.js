import test from 'node:test'
import assert from 'node:assert/strict'
import { preferences, constraints } from '../src/camera.js'
import { armGestures } from '../src/distance.js'

test('restored device is explicit, sizes are ideals and no audio is requested', () => {
  const options = preferences({ device: 'usb', resolution: 2160, far: true, mirror: false })
  const { video, audio } = constraints(options)
  assert.equal(audio, false)
  assert.deepEqual(video.deviceId, { exact: 'usb' })
  assert.equal(video.width.ideal, 3840)
  assert.equal(video.height.ideal, 2160)
  assert.equal(options.mirror, false)
  assert.equal(constraints(preferences({ resolution: 'bad' })).video.height.ideal, 720)
  assert.equal(constraints(preferences({ far: true })).video.height.ideal, 1080)
  assert.equal(preferences({ mirror: 0, device: 1 }).device, '')
})

function gestureTest(width = 0.12, aspect = 16 / 9) {
  const events = []
  const update = armGestures((name, value) => events.push([name, value]))
  let time = 0
  const step = (x = 0, up = true, other = false, visible = 1, album = true, shift = 0) => {
    const pt = (x, y) => ({
      x: 0.5 + shift + width * x,
      y: 0.5 + y * width * aspect,
      visibility: visible,
    })
    const pts = []
    pts[11] = pt(0.5, 0)
    pts[12] = pt(-0.5, 0)
    pts[15] = pt(x, up ? -0.4 : 0.65)
    pts[16] = other === null ? null : pt(-0.6, other ? -0.55 : 0.65)
    update(pts, (time += 100), aspect, album)
  }
  const hold = (n, ...args) => {
    for (let i = 0; i < n; i++) step(...args)
  }
  return { events, step, hold }
}
test('single raise confirms once, two hands return only after release', () => {
  const { events, hold } = gestureTest()
  hold(20)
  hold(10, 0, true, true)
  assert.deepEqual(events, [['confirm', undefined]])
  hold(4, 0, false)
  hold(10, 0, true, true)
  assert.equal(events[1][0], 'returnTree')
})
test('one page per swipe, mirrored direction, independent of distance and aspect', () => {
  for (const [w, a] of [
    [0.06, 4 / 3],
    [0.22, 16 / 9],
    [0.1, 9 / 16],
  ]) {
    const { events, step, hold } = gestureTest(w, a)
    for (const x of [0, 0.24, 0.51, 0.75, 0.4, 0, -0.65]) step(x)
    hold(4, 0, false)
    for (const x of [0, -0.3, -0.5, -0.8]) step(x)
    assert.deepEqual(events, [
      ['swipe', 1],
      ['swipe', -1],
    ])
  }
})
test('low confidence, whole body motion and interrupted holds cannot skip a page', () => {
  const { events, step, hold } = gestureTest()
  hold(6)
  hold(4, 0, true, false, 0.1)
  for (let i = 0; i < 6; i++) step(0, true, false, 1, true, i * 0.03)
  assert.deepEqual(events, [])
})
test('outside album no navigation, unstable hand does not confirm', () => {
  const { events, step } = gestureTest()
  for (let i = 0; i < 20; i++) step(i % 2, true, false, 1, false)
  assert.deepEqual(events, [])
})

test('the active arm must lower, even if the unused arm is out of view', () => {
  const { events, hold } = gestureTest()
  hold(10, 0, true, null)
  hold(5, 0, false, null, 0.1)
  hold(10, 0, true, null)
  assert.equal(events.length, 1)
  hold(4, 0, false, null)
  hold(10, 0, true, null)
  assert.equal(events.length, 2)
})
