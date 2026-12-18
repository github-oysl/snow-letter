import test from 'node:test'
import assert from 'node:assert/strict'
import { interpreter, pose } from '../src/hands.js'
function hand(flat = true, x = 0.5, pinch = false) {
  const h = Array.from({ length: 21 }, () => ({ x, y: 0.6 }))
  h[0].y = 0.9
  h[4].x = x - 0.21
  for (const i of [8, 12, 16, 20]) {
    h[i - 2].y = 0.48
    h[i].y = flat ? 0.29 : 0.63
  }
  if (pinch) h[4] = { ...h[8] }
  return h
}
function events() {
  const result = []
  const receive = interpreter((name, value) => result.push({ name, value }))
  return { receive, by: (key) => result.filter((e) => e.name === key) }
}
test('open hand and fist are distinct, intermediate flex stays continuous', () => {
  assert.equal(pose(hand()).open, 1)
  assert.equal(pose(hand(false)).open, 0)
  const h = hand(false)
  h[8].y = h[12].y = 0.23
  assert.ok(pose(h).open > 0.3 && pose(h).open < 0.7)
})
test('holding a gesture fires once, loss rearms it', () => {
  const { receive, by } = events()
  for (const ms of [0, 100, 180, 300]) receive([hand()], ms)
  assert.equal(by('open').length, 0)
  receive([hand()], 340)
  receive([hand()], 1500)
  assert.equal(by('open').length, 1)
  receive([], 1700)
  receive([hand(false)], 1750)
  receive([hand(false)], 2140)
  assert.equal(by('closed').length, 1)
  assert.equal(by('lost').length, 1)
})
test('pinch uses hysteresis, swipe uses mirrored x', () => {
  const { receive, by } = events()
  receive([hand(true, 0.6, true)], 1200)
  receive([hand(true, 0.6, true)], 1330)
  receive([hand(true, 0.6, true)], 2100)
  assert.equal(by('pinch').length, 1)
  receive([hand(true, 0.8)], 2500)
  receive([hand(true, 0.3)], 2610)
  receive([hand(true, 0.3)], 2710)
  assert.equal(by('swipe')[0].value, -1)
})
test('zoom uses a ratio, no single-hand events', () => {
  const { receive, by } = events()
  receive([hand(true, 0.25), hand(true, 0.75)], 800)
  receive([hand(true, 0.125), hand(true, 0.875)], 1250)
  assert.equal(by('zoom')[0].value, 1.5)
  assert.equal(by('open').length, 0)
})
test('a fist with touching thumb and index never triggers pinch', () => {
  const { receive, by } = events()
  receive([hand()], 1200)
  receive([hand()], 1580)
  for (let t = 1600; t < 3000; t += 64) receive([hand(false, 0.5, true)], t)
  assert.equal(by('pinch').length, 0)
  assert.equal(by('closed').length, 1)
})

function wave(receive, samples) {
  for (const [time, x] of samples) receive(x == null ? [] : [hand(true, x)], time)
}
test('one wave and a delayed return to rest turn one page', () => {
  const { receive, by } = events()
  wave(receive, [
    [1000, 0.5],
    [1100, 0.94],
    [1150, 0.94],
    [1200, 0.94],
    [1250, 0.94],
    [1300, 0.94],
    [1500, 0.94],
    [1700, 0.94],
    [1850, 0.7],
    [1960, 0.52],
    [2100, 0.5],
  ])
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('an open palm crossing the whole camera and coming back after a tracking gap is one swipe', () => {
  const { receive, by } = events()
  wave(receive, [
    [1000, 0.2],
    [1100, 0.66],
    [1200, 0.85],
    [1300, 0.92],
    [1500, null],
    [1600, 0.91],
    [1950, 0.82],
    [2000, 0.65],
    [2050, 0.55],
    [2100, 0.42],
    [2200, 0.25],
    [2300, 0.2],
  ])
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('resting after a return enables the next wave in either direction', () => {
  for (const target of [0.93, 0.07]) {
    const { receive, by } = events()
    wave(receive, [
      [1000, 0.5],
      [1100, 0.05],
      [1180, 0.04],
      [1350, 0.05],
      [1490, 0.05],
      [2010, 0.05],
      [2040, 0.23],
      [2140, 0.42],
      [2240, 0.5],
      [2300, 0.51],
      [2410, 0.49],
      [2460, 0.5],
      [2550, target],
      [2650, target],
    ])
    assert.deepEqual(
      by('swipe').map((e) => e.value),
      [-1, target > 0.5 ? 1 : -1],
    )
  }
})
test('one long sweep cannot re-trigger and a new tracking session can swipe', () => {
  const { receive, by } = events()
  wave(receive, [
    [1000, 0.04],
    [1100, 0.48],
    [1250, 0.5],
    [1400, 0.5],
    [1560, 0.55],
    [1700, 0.7],
    [1810, 0.9],
    [1900, 0.97],
    [2000, null],
    [3600, 0.76],
    [3700, 0.23],
    [3800, 0.16],
  ])
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1, -1],
  )
})

test('slow return with tracking jitter followed by an intentional reverse swipe', () => {
  const { receive, by } = events()
  let t = 1000
  function motion(frames, from, to) {
    for (let i = 1; i <= frames; i++) {
      const x = from + ((to - from) * i) / frames + Math.sin(t * 0.03) * 0.009
      receive([hand(true, x)], t)
      t += 50
    }
  }
  motion(6, 0.5, 0.5)
  motion(7, 0.5, 0.88)
  motion(25, 0.88, 0.88)
  motion(20, 0.88, 0.5)
  motion(5, 0.5, 0.5)
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
  motion(8, 0.5, 0.11)
  motion(16, 0.11, 0.5)
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1, -1],
  )
  assert.equal(by('closed').length, 0)
  assert.equal(by('pinch').length, 0)
})

test('a short relaxed wave after a pause turns exactly one page', () => {
  const { receive, by } = events()
  for (let i = 0; i < 22; i++) {
    const h = hand(true, 0.5 + Math.min(0.15, Math.max(0, (i - 12) * 0.03)))
    h[20].y = 0.51
    h[16].y = 0.42
    receive([h], 1000 + i * 50)
  }
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('two frames of thumb and index contact with the other fingers resting are a pinch', () => {
  const { receive, by } = events()
  const h = hand(false)
  h[8].y = 0.38
  h[4] = { x: 0.47, y: 0.395 }
  receive([h], 1000)
  receive([h], 1060)
  receive([hand()], 1120)
  assert.equal(by('pinch').length, 1)
})
test('two deliberate pinches separated by an open hand both register', () => {
  const { receive, by } = events()
  for (let i = 0; i < 10; i++) receive([hand(true, 0.5, i < 3 || i >= 6)], 1000 + i * 60)
  assert.equal(by('pinch').length, 2)
})
test('a second short wave after returning off centre works', () => {
  const { receive, by } = events()
  wave(receive, [
    [1000, 0.5],
    [1050, 0.74],
    [1100, 0.9],
    [1150, 0.9],
    [1200, 0.89],
    [1300, 0.74],
    [1380, 0.68],
    [1440, 0.68],
    [1510, 0.68],
    [1570, 0.68],
    [1630, 0.68],
    [1700, 0.8],
    [1770, 0.89],
    [1840, 0.9],
  ])
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1, 1],
  )
})

test('a wrist-led wave, with less palm travel than finger travel, can turn a page', () => {
  const { receive, by } = events()
  for (let i = 0; i <= 6; i++) {
    const h = hand()
    for (const [j, p] of h.entries())
      p.x += Math.min(i, 5) * ([8, 12, 16, 20].includes(j) ? 0.048 : 0.012)
    receive([h], 1000 + 50 * i)
  }
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('diagonal lift, slow pointing drift and hand tremor do not swipe', () => {
  for (const [dx, dy] of [
    [0.04, 0.059],
    [0.007, 0],
    [0, 0],
  ]) {
    const { receive, by } = events()
    for (let i = 0; i <= 34; i++) {
      const h = hand(true, 0.4 + Math.min(i, dx > 0.02 ? 8 : 34) * dx + 0.008 * Math.sin(i))
      for (const p of h) p.y -= Math.min(i, 8) * dy
      receive([h], 1000 + 50 * i)
    }
    assert.equal(by('swipe').length, 0)
  }
})
test('a pinch held across a brief tracking dropout emits once and does not swipe', () => {
  const { receive, by } = events()
  for (let i = 0; i < 22; i++)
    receive(i === 4 ? [] : [hand(true, 0.4 + 0.02 * i, true)], 1000 + i * 60)
  assert.equal(by('pinch').length, 1)
  assert.equal(by('swipe').length, 0)
})
test('a single noisy contact does not activate pinch', () => {
  const { receive, by } = events()
  for (let i = 0; i < 12; i++) receive([hand(true, 0.5, i === 5)], 1000 + i * 50)
  assert.equal(by('pinch').length, 0)
})

test('a light closing motion is enough when fingertips are separated from the curled fingers', () => {
  const { receive, by } = events()
  for (let i = 0; i < 8; i++) {
    const h = hand(false)
    h[8].y = 0.45
    h[4] = { x: i < 3 ? 0.27 : 0.42, y: 0.45 }
    receive([h], 1000 + 50 * i)
  }
  assert.equal(by('pinch').length, 1)
})
test('two brisk waves without a long rest have no reverse event', () => {
  const { receive, by } = events()
  const x = [
    0.5, 0.55, 0.61, 0.68, 0.73, 0.68, 0.6, 0.52, 0.49, 0.53, 0.61, 0.68, 0.73, 0.66, 0.6, 0.52,
    0.5,
  ]
  x.forEach((v, i) => receive([hand(true, v)], 1000 + i * 50))
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1, 1],
  )
})
test('a wave during a transition cannot consume the first album gesture', () => {
  const { receive, by } = events()
  for (let i = 0; i < 10; i++) receive([hand(true, 0.35 + 0.04 * i)], 1000 + i * 50, 1, false)
  for (let i = 0; i < 6; i++) receive([hand(true, 0.7 - 0.04 * i)], 1500 + i * 50, 1, true)
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [-1],
  )
})

test('the camera aspect ratio and subject distance do not change pinch geometry', () => {
  for (const aspect of [9 / 16, 4 / 3, 16 / 9]) {
    for (const scale of [0.28, 0.68]) {
      const h = hand()
      h[8].y = 0.51
      h[4] = { x: 0.59, y: 0.51 }
      const points = h.map(({ x, y }) => ({
        x: 0.5 + (scale * (x - 0.5)) / aspect,
        y: 0.5 + scale * (y - 0.5),
      }))
      assert.ok(Math.abs(pose(points, aspect).pinch - 0.3) < 0.001)
      const { receive, by } = events()
      for (const time of [1000, 1040, 1080]) receive([points], time, aspect)
      assert.equal(by('pinch').length, 1)
    }
  }
})

test('a short horizontal stroke is preserved through a single missing frame', () => {
  const { receive, by } = events()
  const x = [0.47, 0.5, 0.53, null, 0.59, 0.62, 0.625, 0.623]
  x.forEach((v, i) => receive(v === null ? [] : [hand(true, v)], 1000 + i * 40))
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('a measured side-to-side sweep can take half a second', () => {
  const { receive, by } = events()
  for (let i = 0; i <= 11; i++) receive([hand(true, 0.42 + 0.015 * i)], 1000 + i * 50)
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('a small wrist wave with a stationary palm works in either direction', () => {
  for (const dir of [-1, 1]) {
    const { receive, by } = events()
    for (let i = 0; i <= 6; i++) {
      const h = hand()
      for (const j of [8, 12, 16, 20]) h[j].x += dir * i * 0.029
      receive([h], 1000 + i * 40)
    }
    assert.deepEqual(
      by('swipe').map((e) => e.value),
      [dir],
    )
  }
})
test('reappearing somewhere else after tracking loss is not a swipe', () => {
  const { receive, by } = events()
  wave(receive, [
    [1000, 0.5],
    [1040, 0.5],
    [1080, null],
    [1120, 0.84],
    [1160, 0.84],
    [1200, 0.85],
  ])
  assert.equal(by('swipe').length, 0)
})

test('a wave after pinch works when the thumb rests close to the open hand', () => {
  const { receive, by } = events()
  for (let i = 0; i < 15; i++) {
    const h = hand(true, 0.5 + Math.max(0, i - 7) * 0.025, i < 4)
    if (i >= 4) h[4] = { x: h[8].x - 0.135, y: h[8].y }
    receive([h], 1000 + 50 * i)
  }
  assert.equal(by('pinch').length, 1)
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
})
test('bringing just the index finger to the thumb does not turn the page', () => {
  const { receive, by } = events()
  for (let i = 0; i < 10; i++) {
    const h = hand()
    h[8].x -= 0.021 * i
    receive([h], 1000 + 45 * i)
  }
  assert.equal(by('swipe').length, 0)
})

test('the debug trace explains the same decisions the album receives', () => {
  const { receive, by } = events()
  const sample = (x, time, y = 0, album = true) => {
    const h = hand(true, x)
    for (const p of h) p.y += y
    const trace = {}
    receive([h], time, 1, album, trace)
    return trace
  }
  assert.equal(sample(0.4, 1000).reason, 'start')
  const miss = sample(0.46, 1100)
  assert.equal(miss.reason, 'distance')
  assert.ok(Math.abs(miss.motion.dx) < miss.threshold)
  assert.equal(sample(0.55, 1210, 0.22).reason, 'vertical')
  assert.equal(by('swipe').length, 0)
  assert.equal(sample(0.6, 1300).reason, 'swipe')
  assert.deepEqual(
    by('swipe').map((e) => e.value),
    [1],
  )
  assert.equal(sample(0.64, 1350).reason, 'return')
  assert.equal(sample(0.42, 1450).reason, 'rest')
  assert.equal(sample(0.42, 1650).reason, 'start')
  assert.equal(sample(0.61, 1800, 0, false).reason, 'disabled')
  assert.equal(by('swipe').length, 1)
})

test('the trace distinguishes a slow sweep, pinch, fist, two hands and lost tracking', () => {
  const { receive, by } = events()
  function trace(hands, time) {
    const info = {}
    receive(hands, time, 1, true, info)
    return info.reason
  }
  trace([hand(true, 0.4)], 1000)
  assert.equal(trace([hand(true, 0.506)], 1520), 'speed')
  assert.equal(by('swipe').length, 0)
  assert.equal(trace([hand(true, 0.5, true)], 1650), 'pinching')
  assert.equal(trace([hand(true, 0.5, true)], 1710), 'pinch')
  assert.equal(trace([], 1760), 'missing')
  assert.equal(trace([hand(false)], 1900), 'closed')
  assert.equal(trace([hand(), hand()], 1960), 'multiple')
})

function replayPalm(xs, step = 50, emit = () => {}, aspect = 1) {
  const update = interpreter(emit)
  return xs.map((x, i) => {
    const trace = {}
    update([hand(true, x)], 1000 + i * step, aspect, true, trace)
    return trace
  })
}
test('small stationary tracking jitter does not keep showing a short stroke', () => {
  const frames = replayPalm(Array.from({ length: 45 }, (_, i) => 0.5 + 0.011 * Math.sin(i)))
  assert.ok(frames.every((f) => f.reason === 'start'))
})
test('a small wave followed by a natural short return can be repeated', () => {
  const xs = [
    0.5, 0.52, 0.54, 0.56, 0.58, 0.58, 0.56, 0.54, 0.52, 0.5, 0.5, 0.5, 0.5, 0.52, 0.54, 0.56, 0.58,
  ]
  const frames = replayPalm(xs)
  assert.equal(frames.filter((f) => f.reason === 'swipe').length, 2)
})
test('a palm held at the end of a stroke eventually accepts a new direction', () => {
  const frames = replayPalm([0.5, 0.55, 0.61, 0.68, ...Array(48).fill(0.68), 0.63, 0.57, 0.52])
  assert.equal(frames[50].reason, 'start')
  assert.equal(frames.filter((f) => f.reason === 'swipe').length, 2)
})
test('a first-photo boundary does not lock out the next valid gesture', () => {
  const attempted = []
  replayPalm([0.5, 0.43, 0.35, 0.3, 0.3, 0.36, 0.42, 0.5], 50, (name, value) => {
    if (name === 'swipe') {
      attempted.push(value)
      return value > 0
    }
  })
  assert.deepEqual(attempted, [-1, 1])
})
test('a small return after a large wave should allow a new stroke', () => {
  const xs = [0.5, 0.6, 0.7, 0.8, 0.85, 0.82, 0.79, ...Array(9).fill(0.79), 0.74, 0.68, 0.62]
  const frames = replayPalm(xs)
  assert.equal(frames.filter((f) => f.reason === 'swipe').length, 2)
})

function albumSequence(frames, settings) {
  const actions = []
  const update = interpreter((type, value) => {
    if (['pinch', 'closed', 'swipe'].includes(type)) actions.push(type === 'swipe' ? value : type)
  }, settings)
  for (const [i, h] of frames.entries()) update(h ? [h] : [], 1000 + 50 * i)
  return actions
}
const palms = (xs) => xs.map((x) => hand(true, x))
const outward = () => palms([0.5, 0.55, 0.62, 0.69, 0.76, 0.82])
test('a fist held after a swipe is part of the same stroke until a fresh open palm', () => {
  const down = Array.from({ length: 40 }, () => hand(false, 0.75, true))
  const reopen = palms([0.75, 0.68, 0.57, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])
  assert.deepEqual(albumSequence([...outward(), ...down, ...reopen]), [1])
  assert.deepEqual(albumSequence([...outward(), ...down, ...reopen, ...down]), [1, 'closed'])
})
test('lowering and lifting a hand after a swipe does not turn back', () => {
  const low = palms([0.78, 0.72, 0.68, 0.68, 0.68, 0.68, 0.68, 0.61, 0.54, 0.46, 0.46, 0.46])
  for (const h of low) for (const p of h) p.y += 0.19
  assert.deepEqual(
    albumSequence([...outward(), ...low, ...palms([0.48, 0.5, 0.5, 0.5, 0.5, 0.5])]),
    [1],
  )
})
test('a pause partway through the return is not an intentional reverse gesture', () => {
  assert.deepEqual(
    albumSequence([
      ...outward(),
      ...palms([0.75, 0.69, 0.69, 0.69, 0.69, 0.69, 0.64, 0.6, 0.54, 0.5]),
    ]),
    [1],
  )
})
test('a passing fingertip contact while closing the palm cannot zoom the album', () => {
  assert.deepEqual(
    albumSequence([
      ...outward(),
      hand(true, 0.81, true),
      hand(true, 0.8, true),
      hand(false, 0.7),
      hand(false, 0.65),
    ]),
    [1],
  )
})

test('distance and speed tuning apply immediately without replaying old samples', () => {
  const settings = { distance: 16, speed: 21, guard: 1.6 }
  const update = interpreter(() => {}, settings)
  function track(time, x) {
    const trace = {}
    update([hand(true, x)], time, 1, true, trace)
    return trace.reason
  }
  track(1000, 0.35)
  assert.equal(track(1150, 0.46), 'distance')
  settings.distance = 5
  assert.equal(track(1200, 0.46), 'start')
  settings.speed = 65
  track(1300, 0.46)
  assert.equal(track(1510, 0.55), 'speed')
  settings.speed = 16
  assert.equal(track(1560, 0.55), 'start')
  assert.equal(track(1760, 0.62), 'swipe')
  settings.guard = 2.3
  assert.equal(track(1800, 0.62), 'return')
  assert.equal(track(3550, 0.62), 'return')
  settings.guard = 1.1
  assert.equal(track(3600, 0.62), 'start')
})
test('a deliberately long guard also suppresses a delayed reverse stroke', () => {
  const movement = [
    ...outward(),
    ...palms(Array(38).fill(0.82)),
    ...palms([0.76, 0.7, 0.61, 0.55, 0.5]),
  ]
  assert.deepEqual(albumSequence(movement, { distance: 6.5, speed: 21, guard: 2.5 }), [1])
  assert.deepEqual(albumSequence(movement, { distance: 6.5, speed: 21, guard: 1.2 }), [1, -1])
})
test('a hand lifted after going out of frame needs a fresh rest, not a reverse page', () => {
  const dropped = hand(true, 0.78)
  for (const p of dropped) p.y += 0.18
  const frames = [
    ...outward(),
    dropped,
    ...Array(32).fill(null),
    ...palms([0.8, 0.72, 0.63, 0.55, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]),
  ]
  assert.deepEqual(albumSequence(frames), [1])
  assert.deepEqual(albumSequence([...frames, ...palms([0.46, 0.4, 0.35])]), [1, -1])
})
