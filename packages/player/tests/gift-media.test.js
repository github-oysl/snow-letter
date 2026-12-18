import { test } from 'node:test'
import assert from 'node:assert/strict'
import { giftMedia } from '../src/gift-media.js'

test('a note without a media source can follow any number of photos and resets', () => {
  const container = { addEventListener() {}, replaceChildren() {} }
  const media = giftMedia(container, { media() {} }, (x) => x)
  media.prepare({ type: 'photo', src: 'photo.jpg' })
  media.prepare({ type: 'letter', text: '雪' })
  media.sleep()
  media.wake()
  assert.equal(container.hidden, true)
})
