import test from 'node:test'
import assert from 'node:assert/strict'
import { music } from '../src/music.js'

test('the preview waits for opt-in and respects overlapping pauses without rewinding', (t) => {
  const doc = new EventTarget()
  doc.hidden = false
  // A plain media element can still play when Web Audio is unavailable.
  for (const [name, value] of Object.entries({ document: doc, window: {} })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before)
      else delete globalThis[name]
    })
  }
  const button = {
    pressed: 'false',
    setAttribute(key, value) {
      this.pressed = value
    },
    getAttribute() {
      return this.pressed
    },
  }
  const song = {
    currentTime: 0,
    paused: true,
    async play() {
      this.paused = false
    },
    pause() {
      this.paused = true
    },
  }
  const audio = music(button, song, false)
  audio.start()
  assert.ok(song.paused)
  button.onclick()
  assert.ok(!song.paused)
  song.currentTime = 35
  audio.media(true)
  assert.ok(song.paused)
  audio.sleep()
  audio.media(false)
  assert.ok(song.paused)
  audio.wake()
  assert.ok(!song.paused)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.ok(song.paused)
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.ok(!song.paused)
  assert.equal(song.currentTime, 35)
  button.onclick()
  audio.media(true)
  audio.media(false)
  audio.sleep()
  audio.wake()
  assert.ok(song.paused)
})
