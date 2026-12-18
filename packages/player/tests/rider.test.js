import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anatomy } from '../src/delivery.js'
import { createRider } from '../src/rider.js'
import { RIDER, SCENE_MS, RIDER_HOLD } from '../src/story.js'

const arrival = SCENE_MS.rider / 1000

test('the near pass keeps advancing and the nod and arm move relative to the sleigh', () => {
  const actor = createRider()
  const start = actor.pose(RIDER, arrival, 360, 779)
  const relative = (i) => actor.bones[0].clone().invert().multiply(actor.bones[i])
  const head = relative(1)
  const arm = relative(2)
  const end = actor.pose(RIDER, arrival + RIDER_HOLD, 360, 779)
  assert.ok(end.ride[2] > start.ride[2] * 1.28)
  assert.ok(end.ride[1] < start.ride[1])
  assert.ok(!head.equals(relative(1)))
  assert.ok(!arm.equals(relative(2)))
})

test('the gold runners stay rigid and all four hoof edges follow their own ankles', () => {
  for (const [x, y, id] of [
    [775, 784, 0],
    [500, 890, 0],
    [693, 839, 0],
    [901, 799, 1],
    [791, 960, 1],
    [1012, 781, 2],
    [937, 890, 2],
    [1291, 796, 3],
    [1171, 885, 3],
    [1434, 783, 4],
    [1296, 929, 4],
  ]) {
    assert.equal(anatomy(x, y), id)
  }
})

test('an extended manual preview keeps the hooves separated and the gift on screen', () => {
  const actor = createRider()
  let low = Infinity,
    high = -Infinity
  for (let frame = 0; frame < 1800; frame++) {
    const { ride, gift } = actor.pose(RIDER, arrival + frame / 60, 360, 779)
    const feet = actor.hooves
    for (let i = 1; i < 4; i++) {
      assert.ok(feet[i].x - feet[i - 1].x > 40 * ride[2])
    }
    const height = (feet[3].y - ride[1]) / ride[2]
    low = Math.min(low, height)
    high = Math.max(high, height)
    assert.ok(Math.abs(gift[0]) + 183 * gift[2] < 360)
  }
  assert.ok(high - low > 24)
})

test('early, automatic and late handoffs keep the box on the palm until release', () => {
  const actor = createRider()
  for (const start of [arrival, arrival + RIDER_HOLD, 24, null]) {
    for (let i = 0; i <= 12; i++) {
      const { palm, gift } = actor.pose(
        RIDER + i * 0.01,
        start === null ? null : start + i * 0.1,
        800,
        500,
      )
      assert.ok(Math.abs(gift[0] - palm[0]) < 0.001)
      assert.ok(Math.abs(gift[1] - 173 * gift[2] - palm[1]) < 0.001)
    }
    const landed = actor.pose(4.814, start, 800, 500)
    assert.ok(Math.abs(landed.gift[0]) < 0.001)
    assert.deepEqual(landed.gift.slice(1), [-178, 0.77])
  }
})

test('sleigh glides into the hold without a pause or a sudden change of scale', () => {
  const actor = createRider()
  for (const [width, height] of [
    [360, 779],
    [800, 500],
  ]) {
    let previous = actor.pose(4.59, arrival - 0.1, width, height).ride
    for (let i = -5; i <= 12; i++) {
      const current = actor.pose(i < 0 ? 4.599 : RIDER, arrival + i / 60, width, height).ride
      assert.ok(current[2] > previous[2] && current[2] - previous[2] < 0.006)
      assert.ok(Math.hypot(current[0] - previous[0], current[1] - previous[1]) < 4)
      previous = current
    }
  }
})
