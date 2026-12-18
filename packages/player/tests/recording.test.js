import { test } from 'node:test'
import assert from 'node:assert/strict'
import { movieSize } from '../src/movie.js'
import { recorderOptions, timerLabel } from '../src/recording.js'

test('movie fits portrait or landscape in full HD using even encoder dimensions', () => {
  assert.deepEqual(movieSize(2560, 1440, 2), [1920, 1080])
  assert.deepEqual(movieSize(390, 844, 3), [888, 1920])
  assert.deepEqual(movieSize(800, 600, 1), [800, 600])
  assert.deepEqual(movieSize(1024, 768, 2), [1440, 1080])
})
test('prefer H264 and include audio only for the animation soundtrack', () => {
  assert.match(recorderOptions(true, () => true).mimeType, /^video\/mp4.*mp4a/)
  assert.doesNotMatch(recorderOptions(false, () => true).mimeType, /mp4a/)
  assert.match(recorderOptions(true, (t) => t.includes('webm')).mimeType, /vp8,opus/)
  assert.deepEqual(
    recorderOptions(false, () => false),
    {},
  )
})
test('recording clock displays whole seconds and minutes past the hour', () => {
  assert.equal(timerLabel(59999), '00:59')
  assert.equal(timerLabel(60000), '01:00')
  assert.equal(timerLabel(3601000), '60:01')
})
