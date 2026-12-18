import { test } from 'node:test'
import assert from 'node:assert/strict'
import { giftGroups, motionStart } from '../src/gift-files.js'
import { storyFor } from '../src/model.js'
import { giftsFrom } from '@snow-letter/player/story'

test('Live Photo pairs stay together in selection order, even when the video comes first', () => {
  const [clip, song, other, cover, jpg, mp4] = [
    'IMG_1.MOV',
    'song.mp3',
    'IMG_2.jpg',
    'img_1.heic',
    'snow.jpeg',
    'snow.mp4',
  ].map((name) => ({ name }))
  assert.deepEqual(giftGroups([clip, song, other, cover, jpg, mp4]), [
    [cover, clip],
    [song],
    [other],
    [jpg, mp4],
  ])
  assert.deepEqual(giftGroups([other, clip]), [[other], [clip]])
})

test('Motion Photo requires a JPEG end followed by a complete file type box', () => {
  const bytes = new Uint8Array(40).subarray(5)
  bytes.set([255, 217, 0, 0, 0, 16, 102, 116, 121, 112, 105, 115, 111, 109], 4)
  assert.equal(motionStart(bytes), 6)
  assert.equal(motionStart(bytes.subarray(0, 21)), -1)
  bytes[5] = 0
  assert.equal(motionStart(bytes), -1)
})

test('the player reads all gift types, Live Photo posters, legacy photos and notes', () => {
  const gifts = ['video', 'audio', 'animated', 'live'].map((type) => ({
    type,
    src: 'data:' + type,
    title: type,
    text: '寄语',
    ...(type === 'live' ? { poster: 'data:cover' } : {}),
  }))
  const photo = { src: 'data:photo', title: '', text: '' }
  const note = { title: '', text: '好久不见' }
  const story = storyFor({ inscription: '', photos: [], gifts: [...gifts, photo, note] })
  assert.deepEqual(giftsFrom(story), [
    ...gifts,
    { type: 'photo', ...photo },
    { type: 'letter', ...note },
  ])
})
