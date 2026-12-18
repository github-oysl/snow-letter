import { test } from 'node:test'
import assert from 'node:assert/strict'
import { skyLayout, advanceSky, skyIndex } from '../src/galaxy.js'

test('the full sky preserves both portrait and landscape proportions above the caption', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1280, 800],
    [320, 568],
  ]) {
    for (const [naturalWidth, naturalHeight] of [
      [1920, 1080],
      [1080, 1920],
      [800, 800],
    ]) {
      const image = { naturalWidth, naturalHeight }
      const { w, h, center } = skyLayout(image, width, height)
      assert.ok(Math.abs(w / h - naturalWidth / naturalHeight) < 1e-6)
      assert.ok(center - h / 2 >= 0 && center + h / 2 <= height * 0.8)
      assert.ok(w >= width * 0.99 || h >= height * 0.73)
      assert.ok(skyLayout(image, width, height, 1).w > w)
    }
  }
})
test('fast navigation and reversal close the sky before the new texture appears', () => {
  for (const [start, target] of [
    [0, 1],
    [1, 0],
    [0, 8],
    [8, 1],
    [1.4, 6],
    [3.68, 0],
  ]) {
    let pos = start
    for (let i = 0; i < 100 && pos !== target; i++) {
      const next = advanceSky(pos, target, 1 / 60)
      if (skyIndex(next, target) !== skyIndex(pos, target)) {
        assert.ok(next % 1 === 0.5 || pos % 1 === 0.5)
        assert.equal(skyIndex(next, target), target)
      }
      pos = next
    }
    assert.equal(pos, target)
  }
})
