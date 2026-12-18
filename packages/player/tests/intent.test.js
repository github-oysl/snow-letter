import test from 'node:test'
import assert from 'node:assert/strict'
import { groupGestures } from '../src/intent.js'

const rest = [
  [0.62, -0.88],
  [0.62, -0.88],
]
const chest = [
  [0.22, -0.33],
  [0.22, -0.33],
]
const spread = [
  [0.84, -0.29],
  [0.84, -0.29],
]
function body(x, wrists = rest, width = 0.13, aspect = 16 / 9) {
  const point = (dx, dy) => ({
    x: x + dx * width,
    y: 0.45 - dy * width * aspect,
    visibility: 0.99,
    presence: 0.99,
  })
  const b = []
  b[11] = point(0.5, 0)
  b[12] = point(-0.5, 0)
  b[15] = point(...wrists[0])
  b[16] = point(-wrists[1][0], wrists[1][1])
  return b
}

const album = { key: '3/0', album: true }
const seal = { key: '0', target: { cx: 500, cy: 520, height: 1000, radius: 65, scale: 320 } }
const aim = [[0, -0.13], rest[1]]
const left = [[1.23, -0.72], rest[1]],
  right = [rest[0], [1.23, -0.72]]
const height = (y) => [
  [0.62, y],
  [0.62, y],
]
const high = height(0.6)

function scenario(aspect = 16 / 9, width = 0.13, mirror = true, far = false) {
  const actions = []
  const gestures = groupGestures((...args) => actions.push(args), { far, mirror })
  let time = 0
  function hold(wrists, n, other = rest, page = album, delay = 70) {
    let result
    for (let i = 0; i < n; i++) {
      const poses = [body(0.3, wrists || rest, width, aspect), body(0.73, other, width, aspect)]
      if (!wrists) poses[0][15].visibility = 0.15
      result = gestures.frame(i % 2 ? poses : poses.reverse(), (time += delay), aspect, page)
    }
    return result
  }
  return { actions, hold, gestures }
}

test('touch requires entering and dwelling on the target, without accumulating across people', () => {
  const { actions, hold } = scenario()
  hold(aim, 20, rest, seal)
  hold(rest, 3, rest, seal)
  hold(aim, 9, rest, seal)
  hold(rest, 9, aim, seal)
  assert.deepEqual(actions, [])
  hold(rest, 20, aim, seal)
  hold(rest, 20, aim, seal)
  assert.deepEqual(actions, [['confirm']])
})
test('only the treetop star accepts dwell in tree mode', () => {
  const { actions, hold } = scenario()
  const star = { key: '2', target: { ...seal.target, cy: 186 } }
  hold(rest, 2, rest, star)
  hold(aim, 24, rest, star)
  assert.deepEqual(actions, [])
  hold([[0, 0.61], rest[1]], 20, rest, star)
  assert.deepEqual(actions, [['confirm']])
})
test('first completed motion wins regardless of detection order, and another person can go next', () => {
  const { actions, hold } = scenario()
  hold(rest, 6)
  hold(rest, 1, right)
  hold(left, 20, right)
  hold(rest, 8)
  hold(left, 20)
  assert.deepEqual(actions, [
    ['swipe', 1],
    ['swipe', -1],
  ])
})
test('simultaneous commands produce only one page turn', () => {
  const { actions, hold } = scenario()
  hold(rest, 6)
  hold(right, 28, right)
  assert.deepEqual(actions, [['swipe', 1]])
})
test('anatomical left and right stay consistent across distances, aspect ratios and mirroring', () => {
  for (const [a, w] of [
    [16 / 9, 0.13],
    [4 / 3, 0.05],
    [9 / 16, 0.2],
  ])
    for (const mirror of [true, false]) {
      const { actions, hold } = scenario(a, w, mirror, true)
      hold(left, 16)
      hold(rest, 6)
      hold(right, 23)
      hold(left, 18)
      hold(rest, 6)
      hold(left, 18)
      assert.deepEqual(actions, [
        ['swipe', 1],
        ['swipe', -1],
      ])
    }
})
test('static holds, vertical raises and brief reaches cannot flip photos', () => {
  const { actions, hold } = scenario()
  hold(rest, 7)
  hold(right, 1)
  hold(rest, 10)
  hold([rest[0], high[1]], 30)
  hold(high, 16)
  assert.deepEqual(actions, [])
})
test('return needs both wrists moving from high to low together in the same pose', () => {
  const { actions, hold } = scenario()
  hold(rest, 10)
  hold(high, 8)
  hold(height(0.25), 2)
  hold(height(-0.05), 2)
  hold(height(-0.52), 20)
  assert.deepEqual(actions, [['returnTree']])
})
test('no return for a jump, reversed direction, alternating arms or one arm per person', () => {
  for (const path of [
    [rest],
    [height(0.21), height(0.6), height(-0.2), rest],
    [[rest[0], high[1]], rest],
    [height(0.4), height(0.1), height(0.6)],
  ]) {
    const { actions, hold } = scenario()
    hold(high, 8)
    for (const pose of path) hold(pose, 2)
    hold(path.at(-1), 10)
    assert.deepEqual(actions, [])
  }
  const { actions, hold } = scenario()
  hold(high, 8, high)
  for (const y of [0.3, 0.1, -0.2, -0.65]) hold([[0.62, y], high[1]], 3, [high[0], [0.62, y]])
  assert.deepEqual(actions, [])
})
test('motions reset on occlusion, changed page, menu, long gap and crossing', () => {
  for (const interruption of ['wrist', 'page', 'menu', 'gap', 'cross']) {
    const { actions, hold, gestures } = scenario()
    hold(high, 8)
    hold(height(0.15), 2)
    if (interruption === 'wrist') hold(null, 1)
    if (interruption === 'page') hold(height(0.1), 1, rest, { key: '4' })
    if (interruption === 'menu') hold(height(0.1), 1, rest, null)
    if (interruption === 'gap') hold(height(0.1), 1, rest, album, 480)
    if (interruption === 'cross') {
      const { people } = gestures.frame([body(0.3), body(0.4)], 720, 16 / 9, album)
      assert.ok(people.every((p) => p.blocked))
    }
    hold(height(-0.22), 3)
    hold(rest, 8)
    assert.deepEqual(actions, [], interruption)
  }
})
test('deliberate two-hand spread still toggles focus', () => {
  const { actions, hold } = scenario()
  hold(chest, 9)
  hold(
    [
      [0.51, -0.3],
      [0.51, -0.3],
    ],
    2,
  )
  hold(spread, 18)
  assert.deepEqual(actions, [['confirm']])
})

test('a steady hand and a slow sweep reject alternating wrist noise without delaying a big move', () => {
  for (const [aspect, width, dt] of [
    [16 / 9, 0.07, 50],
    [4 / 3, 0.17, 33],
    [9 / 16, 0.13, 83],
  ]) {
    const { hold } = scenario(aspect, width)
    const sample = (y) => hold([[0.55, y], rest[1]], 1, rest, seal, dt).dots[0].y
    const noise = (i) => (i % 2 ? -0.035 : 0.035)
    const steady = Array.from({ length: 40 }, (_, i) => sample(-0.38 + noise(i))).slice(10)
    assert.ok(Math.max(...steady) - Math.min(...steady) < 10)
    const sweep = Array.from({ length: 40 }, (_, i) => sample(-0.38 + i * 0.019 + noise(i)))
    assert.ok(sweep.every((y, i) => i === 0 || y <= sweep[i - 1] + 1))
    assert.ok(Math.abs(sample(-0.7) - 775) < 40)
  }
})

test('the other hand keeps its own light when the first wrist disappears', () => {
  const { hold } = scenario()
  const a = hold(rest, 4, rest, seal).dots
  const b = hold(null, 1, rest, seal).dots
  assert.equal(new Set(a.map((p) => p.id)).size, 4)
  assert.equal(b[0].id, a[1].id)
  assert.equal(b[0].x, a[1].x)
})

test('small jitter at the seal edge preserves dwell, leaving or losing the hand cancels it', () => {
  for (const interruption of ['none', 'leave', 'lost']) {
    const { hold, actions } = scenario()
    hold(rest, 4, rest, seal)
    hold(aim, 6, rest, seal)
    if (interruption === 'leave') hold(rest, 2, rest, seal)
    if (interruption === 'lost') hold(null, 1, rest, seal)
    for (let i = 0; i < 10; i++) hold([[i % 2 ? 0.215 : 0.155, -0.13], rest[1]], 1, rest, seal)
    assert.deepEqual(actions, interruption === 'none' ? [['confirm']] : [])
  }
})

test('random noise is attenuated while a moving light follows within two camera frames', () => {
  const { hold } = scenario(16 / 9, 0.07)
  let seed = 43
  const noise = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 - 0.5) * 0.09
  const errors = []
  for (let i = 0; i < 50; i++) {
    const y = -0.75 + Math.max(0, i - 15) * 0.04
    const dot = hold([[0.55, y + noise()], rest[1]], 1, rest, seal, 50).dots[0]
    errors.push(dot.y - seal.target.height * (0.46 - 0.45 * y))
  }
  const rms = (xs) => Math.sqrt(xs.reduce((sum, x) => sum + x * x, 0) / xs.length)
  assert.ok(rms(errors.slice(4, 15)) < 8)
  const motion = errors.slice(15)
  assert.ok(rms(motion) < 2 * 0.04 * 0.45 * seal.target.height)
  assert.ok(rms(motion.slice(1).map((e, i) => e - motion[i])) < 12)
})

function seated({ aspect = 16 / 9, width = 0.12, mirror = true, dt = 50 } = {}) {
  const actions = []
  const tracker = groupGestures((...args) => actions.push(args), { far: true, mirror })
  let time = 0
  function pose(l, r, n = 1, page = album) {
    for (let i = 0; i < n; i++) {
      const b = body(0.5, [l ?? rest[0], r ?? rest[1]], width, aspect)
      if (!l) b[15].visibility = 0.1
      if (!r) b[16].visibility = 0.1
      tracker.frame([b], (time += dt), aspect, page)
    }
  }
  return { pose, actions }
}

test('seated outward lifts work from the lap, armrest and chest in either direction', () => {
  for (const dt of [33, 50, 85])
    for (const mirror of [true, false])
      for (const side of [0, 1]) {
        for (const start of [
          [0.27, -1.32],
          [0.78, -0.95],
          [0.25, -0.55],
        ]) {
          const { pose, actions } = seated({ dt, mirror })
          const show = (hand, n = 1) => (side === 0 ? pose(hand, start, n) : pose(start, hand, n))
          show(start, 14)
          for (const p of [
            [0.55, -0.49],
            [0.65, -0.19],
            [0.78, 0.14],
          ])
            show(p)
          show([0.88, 0.54], Math.ceil(160 / dt) + 1)
          assert.deepEqual(
            actions,
            [['swipe', side === 0 ? -1 : 1]],
            JSON.stringify({ start, dt, mirror, side }),
          )
          show([0.9, 0.58], 35)
          assert.equal(actions.length, 1)
        }
      }
})

test('a bent elbow can lift out to the side even with the other wrist hidden', () => {
  for (const width of [0.05, 0.13, 0.22]) {
    const { pose, actions } = seated({ width })
    pose(null, [0.45, -0.62], 6)
    for (const p of [
      [0.57, -0.34],
      [0.62, 0.04],
      [0.68, 0.23],
      [0.74, 0.46],
    ])
      pose(null, p)
    pose(null, [0.73, 0.62], 4)
    assert.deepEqual(actions, [['swipe', 1]])
  }
})

test('a continuous outward lift can start as the wrist enters the lower picture', () => {
  const { pose, actions } = seated()
  pose(null, null, 10)
  for (const p of [
    [0.57, -1.05],
    [0.63, -0.7],
    [0.72, -0.25],
    [0.82, 0.06],
    [0.92, 0.32],
  ])
    pose(p, null)
  pose([0.95, 0.46], null, 4)
  assert.deepEqual(actions, [['swipe', -1]])
})

test('a diagonal rise with a brief second-arm delay is a return preparation, not a page turn', () => {
  const { pose, actions } = seated()
  pose(...rest, 8)
  pose([0.85, 0.38], rest[1], 2)
  pose([0.89, 0.58], [0.66, 0.01])
  pose([0.89, 0.58], [0.86, 0.55], 7)
  assert.deepEqual(actions, [])
  for (const y of [0.29, 0.1, -0.17, -0.49]) pose([0.8, y], [0.8, y], 2)
  assert.deepEqual(actions, [['returnTree']])
})

test('a high wrist on entry or after a break cannot flip, nor can an isolated spike or face touch', () => {
  const { pose, actions } = seated()
  const up = [0.86, 0.53]
  pose(up, null, 16)
  pose(...rest, 7)
  pose(up, rest[1], 1)
  pose(...rest, 6)
  pose([0.22, 0.5], rest[1], 9)
  pose(...rest, 8)
  pose(up, rest[1], 2)
  pose(null, null, 4)
  pose(up, rest[1], 8)
  pose(...rest, 7)
  pose(up, rest[1], 2)
  pose(up, rest[1], 1, null)
  pose(up, rest[1], 10)
  assert.deepEqual(actions, [])
})

test('a gradual seated lift and a second lift after lowering each turn one page', () => {
  const { pose, actions } = seated()
  for (let i = 0; i < 2; i++) {
    pose(null, [0.42, -0.8], 16)
    for (let j = 1; j <= 17; j++) pose(null, [0.42 + 0.02 * j, -0.8 + 0.074 * j])
    pose(null, [0.76, 0.46], 12)
  }
  assert.deepEqual(actions, [
    ['swipe', 1],
    ['swipe', 1],
  ])
})

test('two hands lifting outwards together do not turn a page', () => {
  const { pose, actions } = seated()
  pose(...chest, 10)
  for (const hand of [
    [0.54, -0.27],
    [0.67, -0.1],
    [0.84, 0.17],
    [0.9, 0.52],
  ])
    pose(hand, hand, 4)
  pose(...rest, 8)
  assert.deepEqual(actions, [])
})

test('a gradual flat reach is still recognized after resting on an armrest', () => {
  const { pose, actions } = seated()
  pose([0.74, -0.75], null, 12)
  for (let j = 1; j <= 15; j++) pose([0.74 + 0.03 * j, -0.75], null)
  pose([1.19, -0.75], null, 8)
  assert.deepEqual(actions, [['swipe', -1]])
})

test('a low wrist resting on a wide armrest does not block the opposite lift', () => {
  const { pose, actions } = seated()
  const armrest = [0.98, -0.94]
  pose(armrest, armrest, 14)
  pose(armrest, [1, -0.48], 2)
  pose(armrest, [1.08, -0.06], 2)
  pose(armrest, [1.12, 0.38], 5)
  assert.deepEqual(actions, [['swipe', 1]])
})

const apart = (x) => [
  [x, -0.3],
  [x, -0.3],
]
const scenes = ['0', '1', '2', '4.6', '5', '6/0'].map((key) => ({ key }))

test('distance mode ignores pointing, opens each scene and zooms only on a fresh spread', () => {
  for (const page of [...scenes, album, { key: '4/0', album: true }]) {
    for (const [width, dt] of [
      [0.045, 85],
      [0.13, 50],
    ]) {
      const { actions, hold } = scenario(16 / 9, width, true, true)
      const show = (pose, n = 1) => hold(pose, n, rest, page, dt)
      show(spread, 12)
      show(chest, 7)
      const first = show(apart(0.38), 2).spread
      const more = show(apart(0.54), 2).spread
      assert.ok(first > 0 && more > first && more < 1)
      assert.deepEqual(actions, [])
      show(spread, 28)
      assert.deepEqual(actions, [['confirm']])
    }
  }
  const { actions, hold } = scenario(16 / 9, 0.1, true, true)
  hold(rest, 5, rest, seal)
  const view = hold(aim, 30, rest, seal)
  assert.equal(view.target, undefined)
  assert.deepEqual(view.dots, [])
  assert.deepEqual(actions, [])
})

test('distance preview recedes and cancels on withdrawal, wrist loss, menu or scene change', () => {
  for (const cancel of ['withdraw', 'lost', 'menu', 'scene', 'late', 'jump']) {
    const { actions, hold } = scenario(16 / 9, 0.1, true, true)
    const page = scenes[0]
    hold(chest, 8, rest, page)
    if (cancel !== 'jump') {
      const peak = hold(apart(0.57), 3, rest, page).spread
      assert.ok(peak > 0.5)
      if (cancel === 'withdraw') {
        assert.ok(hold(apart(0.48), 1, rest, page).spread < peak)
        hold(chest, 1, rest, page)
      }
      if (cancel === 'lost') hold(null, 1, rest, page)
      if (cancel === 'menu') hold(chest, 1, rest, null)
      if (cancel === 'scene') hold(chest, 1, rest, scenes[1])
      if (cancel === 'late') hold(apart(0.59), 1, rest, page, 420)
    }
    assert.equal(hold(spread, 20, rest, page).spread, 0)
    assert.deepEqual(actions, [], cancel)
  }
})

test('distance mode never borrows a wrist or interprets paging and returns outside albums', () => {
  const { actions, hold } = scenario(16 / 9, 0.09, false, true)
  const page = scenes[2]
  hold(chest, 7, chest, page)
  for (const x of [0.4, 0.58, 0.8]) hold([apart(x)[0], chest[1]], 4, [chest[0], apart(x)[1]], page)
  hold(rest, 8, rest, page)
  hold(right, 10, rest, page)
  hold(high, 8, rest, page)
  for (const y of [0.2, -0.14, -0.51]) hold(height(y), 3, rest, page)
  assert.deepEqual(actions, [])
  hold(chest, 8, chest, page)
  hold(apart(0.48), 3, apart(0.52), page)
  hold(spread, 8, spread, page)
  assert.deepEqual(actions, [['confirm']])
})

test('far spreads may arc up to shoulder level, but lowering both hands to the lap cancels', () => {
  for (const [end, expected] of [
    [-0.26, [['confirm']]],
    [-0.87, []],
  ]) {
    const { actions, hold } = scenario(16 / 9, 0.075, true, true)
    const pose = (x, y, n) =>
      hold(
        [
          [x, y],
          [x, y],
        ],
        n,
        rest,
        scenes[1],
      )
    pose(0.14, -0.54, 9)
    pose(0.32, -0.54 + (end + 0.54) * 0.4, 2)
    pose(0.48, -0.54 + (end + 0.54) * 0.7, 2)
    pose(0.65, end, 8)
    assert.deepEqual(actions, expected)
  }
})
