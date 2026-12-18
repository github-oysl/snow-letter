// Use unmirrored PoseLandmarker coordinates. Indices 15/16 always refer to
// the person's own left/right wrist. Only the preview is mirrored.
const visible = (p) =>
  p &&
  p.x >= 0 &&
  p.x <= 1 &&
  p.y >= 0 &&
  p.y <= 1 &&
  p.visibility >= 0.62 &&
  (p.presence ?? 1) >= 0.6
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
function candidate(body, aspect, far) {
  const left = body[11],
    right = body[12]
  if (!visible(left) || !visible(right)) return null
  const width = left.x - right.x
  if (width < (far ? 0.035 : 0.065) || Math.abs(left.y - right.y) > width * aspect * 0.48)
    return null
  return { body, x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 / aspect, width }
}

// Work in shoulder widths, with positive x pointing outwards for either hand.
// The mirrored preview never swaps the anatomical left and right commands.
function wrists(person, aspect) {
  return [15, 16].map((index) => {
    const p = person.body[index]
    if (!visible(p)) return null
    return {
      x: ((p.x - person.x) / person.width) * (index === 15 ? 1 : -1),
      y: (person.y - p.y / aspect) / person.width,
      rawY: p.y / aspect,
    }
  })
}

// Filter in shoulder widths, so the same physical movement has the same
// response at different camera distances. Average consecutive samples for
// fine motion, progressively bypassing both filters for a deliberate reach.
function follow(finger, hand, time) {
  const dt = time - finger.time
  if (!finger.raw || dt > 150 || distance(hand, finger.raw) > 0.28) {
    finger.x = hand.x
    finger.y = hand.y
    finger.vx = finger.vy = 0
  } else {
    // Use sustained velocity rather than the size of a noisy single step.
    const weight = 1 - Math.exp(-dt / 125)
    const dx = hand.x - finger.raw.x
    const dy = hand.y - finger.raw.y
    finger.vx += weight * ((dx * 1000) / dt - finger.vx)
    finger.vy += weight * ((dy * 1000) / dt - finger.vy)
    const speed = Math.hypot(finger.vx, finger.vy)
    const motion = Math.min(1, Math.max(0, (speed - 0.16) / 2))
    const blend = 0.5 - 0.2 * motion
    const ex = hand.x - dx * blend - finger.x
    const ey = hand.y - dy * blend - finger.y
    const gain = 1 - Math.exp((-dt * (8 + motion * 55)) / 1000)
    if (Math.hypot(ex, ey) > 0.008) {
      finger.x += ex * gain
      finger.y += ey * gain
    }
  }
  finger.time = time
  finger.raw = hand
}

const DWELL = 850
function touch(state, hands, time, target, mirror, dots) {
  state.fingers ??= [{ id: Symbol() }, { id: Symbol() }]
  for (const [i, hand] of hands.entries()) {
    const finger = state.fingers[i]
    if (!hand) {
      // Cancel the hold on tracking loss, even if the other wrist remains visible.
      finger.since = null
      finger.armed = false
      continue
    }
    follow(finger, hand, time)
    const scale = (mirror === (i === 0) ? -1 : 1) * target.scale
    const x = target.cx + scale * finger.x
    const y = target.height * (0.46 - finger.y * 0.45)
    const d = Math.hypot(x - target.cx, y - target.cy) / target.radius
    const raw =
      Math.hypot(scale * hand.x, target.height * (0.46 - hand.y * 0.45) - target.cy) / target.radius
    // A little hysteresis at the edge prevents noise resetting an intentional
    // hold. The raw position still cancels it immediately on a clear exit.
    if (d > 1.2 && raw > 1.2) finger.armed = true
    if (d > 1.12 || raw > 1.4) finger.since = null
    else if (finger.armed && d <= 1 && raw <= 1) finger.since ??= time
    const progress = finger.since == null ? 0 : Math.min(1, (time - finger.since) / DWELL)
    dots.push({ id: finger.id, x, y, progress, near: d < 1.6 })
    if (progress >= 1 && raw <= 1.12) return { action: ['confirm'], at: finger.since + DWELL }
  }
}

// Keep a low starting point for each wrist, including a wrist entering from
// below the picture. A raised hand already in view is not a new gesture.
const onArmrest = (p) => p.y < -0.7 && p.x <= 1.1

function pageReach(state, hands, time) {
  state.arms ??= [null, null]
  for (const [i, p] of hands.entries()) {
    const other = hands[1 - i]
    const arm = state.arms[i]
    const otherExtended = other && other.x > 0.9
    if (!p || other?.y >= 0 || (otherExtended && !onArmrest(other))) {
      state.arms[i] = null
      continue
    }
    const low = p.y < -0.1 && p.x >= -0.15 && (p.x <= 0.88 || onArmrest(p))
    if (!arm || time - arm.since > 1350) {
      state.arms[i] = low ? { start: p, since: time, samples: 1 } : null
      continue
    }
    const dx = p.x - arm.start.x
    const dy = p.y - arm.start.y
    // Refresh the baseline at rest. A seated arm may tuck in on the way up.
    if (low && dx < 0.13 && dy < 0.18) {
      if (dx < 0 || dy < -0.12) arm.start = p
      arm.since = time
      arm.end = null
      arm.samples++
      continue
    }
    const lift = p.x >= 0.7 && p.y >= 0.12 && dy >= 0.4 && (dx >= 0.14 || p.x >= 0.8)
    const reach = !otherExtended && p.x >= 0.96 && dx >= 0.38 && p.y >= -1.15 && dy >= -0.4
    if (!lift && !reach) {
      arm.end = null
      arm.samples++
      continue
    }
    // Leave a short window for the second hand to join a two-hand return.
    if (arm.samples < 2) continue
    arm.end ??= time
    const wait = p.y >= 0 ? 140 : 100
    if (time - arm.end >= wait) return { action: ['swipe', i === 0 ? -1 : 1], at: arm.end + wait }
    return { label: i === 0 ? '左手 · 上一张' : '右手 · 下一张', progress: (time - arm.end) / wait }
  }
}

function motion(state, hands, time, width, album, far) {
  const both = hands.every(Boolean)
  const high = album && both && hands.every((p) => p.y >= 0.3 && p.x > 0 && p.x < 1.4)
  const close =
    both &&
    hands.every((p) => p.x > (far ? -0.08 : 0) && p.x < 0.42 && p.y > -0.8 && p.y < 0.1) &&
    Math.abs(hands[0].y - hands[1].y) < 0.32
  const stable = (a, b) => a.every((p, i) => distance(p, b[i]) < 0.16)
  // Arm a two-hand motion only after a steady start on the same tracked torso.
  if (!both) state.pair = null
  // Keep observing the wrists while hands rest together. A single outward
  // lift can then leave the zoom pose without losing its starting point.
  let page
  if (high || state.pair?.kind === 'down') state.arms = null
  else if (album) page = pageReach(state, hands, time)
  if (!state.pair?.ready && (high || close)) {
    const kind = high ? 'down' : 'spread'
    if (state.pair?.kind !== kind || !stable(state.pair.start, hands))
      state.pair = { kind, start: hands, since: time, max: 0, steps: 0 }
    const pair = state.pair
    pair.ready = time - pair.since >= (high ? 130 : far ? 180 : 350)
    if (!pair.ready) return
    if (high) return { label: '双手一起向下划', progress: 0 }
    return { label: '双手向外拉开', progress: 0, spread: 0 }
  }
  if (state.pair?.ready) {
    const pair = state.pair
    const down = pair.kind === 'down'
    const travel = hands.map((p, i) => (down ? pair.start[i].y - p.y : p.x - pair.start[i].x))
    const least = Math.min(...travel)
    const drift = hands.some((p, i) =>
      down ? Math.abs(p.x - pair.start[i].x) > 0.52 : Math.abs(p.y - pair.start[i].y) > 0.38,
    )
    const unfolding = far && !down
    if (least > 0.1) pair.moved ??= time
    // Require several synchronized samples. A low pose, a single jump,
    // a reversal or lowering the two hands in turn cannot complete a stroke.
    if (
      drift ||
      // Allow a slight upward arc from low on the chest, but neither the
      // preparation for a return nor simply dropping both arms into the lap.
      (!down && hands.every((p, i) => p.y - pair.start[i].y > 0.18 && (!far || p.y > -0.12))) ||
      (unfolding && hands.every((p) => p.y < -0.8)) ||
      Math.max(...travel) - least > 0.36 ||
      (unfolding && !pair.steps && least >= 0.45) ||
      least < pair.max - 0.18 ||
      (pair.moved != null && time - pair.moved > (unfolding ? 2400 : 1350))
    ) {
      state.pair = null
      return page
    }
    if (least > pair.max + 0.07) pair.steps++
    pair.max = Math.max(pair.max, least)
    const reached = down
      ? least >= 0.85 &&
        hands.every((p, i) => p.y <= -0.4 && p.rawY - pair.start[i].rawY >= width * 0.65)
      : least >= 0.45
    if (reached && pair.steps >= 2 && time - pair.moved >= 100)
      return { action: [down ? 'returnTree' : 'confirm'], at: time }
    // Only travel shared by both wrists counts. A single arm cannot drag
    // the preview open. Use the current extent, not the peak, on withdrawal.
    const progress = Math.min(1, Math.max(0, least / (down ? 0.85 : 0.45)))
    return {
      label: down ? '双手一起向下划' : '双手向外拉开',
      progress,
      spread: unfolding ? progress : undefined,
    }
  }
  state.pair = null
  return page
}

// No persistent owner. Match only consecutive, unambiguous positions and
// discard every unfinished action when one participant completes a command.
export function groupGestures(emit, prefs) {
  let previous = [],
    last,
    key,
    cooldown = 0
  function reset() {
    previous = []
  }
  function frame(groups, time, aspect, page) {
    if (!page || key !== page.key || !(time > last && time - last <= 320)) reset()
    key = page?.key
    last = time
    const people = groups
      .map((body) => candidate(body, aspect, prefs.far))
      .filter(Boolean)
      .sort((a, b) => a.x - b.x)
    const dots = [],
      active = []
    const target = prefs.far ? undefined : page?.target
    let message,
      winner,
      spread = 0
    for (const p of people) {
      p.blocked = people.some((q) => p !== q && distance(p, q) < 1.25 * Math.max(p.width, q.width))
      if (!page || p.blocked || time < cooldown) continue
      const matches = previous.filter(
        (q) =>
          distance(p, q) < 0.46 * q.width && p.width / q.width > 0.72 && p.width / q.width < 1.38,
      )
      p.state = matches.length === 1 ? matches[0].state : {}
      active.push(p)
      const hands = wrists(p, aspect)
      const result = target
        ? touch(p.state, hands, time, target, prefs.mirror, dots)
        : motion(p.state, hands, time, p.width, page.album, prefs.far)
      if (prefs.far && result?.spread != null)
        spread = Math.max(spread, 0.08 + 0.92 * result.spread)
      if (result?.action && (!winner || result.at < winner.at)) winner = result
      if (result?.label && (!message || result.progress > message.progress)) message = result
    }
    previous = active
    if (winner) {
      reset()
      cooldown = time + 550
      emit(...winner.action)
      return { people, dots: [], spread: 0 }
    }
    return { people, dots, message, target, spread }
  }
  return { frame, reset }
}
