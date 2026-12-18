import { defaults } from './gesture-settings.js'

const dist = (a, b, aspect = 1) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)
const clamp = (x) => Math.max(0, Math.min(1, x))

export function pose(h, aspect = 1, closing = false) {
  // MediaPipe normalizes x and y separately. Measure in units of image height.
  const size = Math.max(0.001, dist(h[0], h[9], aspect), dist(h[5], h[17], aspect))
  const reach = (i) => dist(h[i], h[0], aspect) / size
  const fingers = [8, 12, 16, 20].map((tip) => clamp((reach(tip) - reach(tip - 2)) * 2.6 + 0.04))
  const open = fingers.reduce((a, b) => a + b, 0) / 4
  const freeFingers = fingers.slice(1).filter((v) => v > 0.38).length
  const pinch = dist(h[4], h[8], aspect) / size
  // A curled fist can also bring the two tips close together. For relaxed
  // fingers, check that the index still projects beyond the palm.
  const separation = dist(h[8], h[12], aspect) / size
  const lead = reach(8) - reach(12)
  const okSign =
    freeFingers >= 2 && lead < 0.15 && (pinch < 0.18 || (pinch < 0.37 && separation > 0.52))
  // Closing from a visible gap is stronger evidence than a static pose.
  const relaxed = closing
    ? pinch < 0.34 && reach(8) > 1.1 && separation > 0.32 && reach(8) - reach(6) > -0.12
    : pinch < 0.22 && reach(8) > 1.2 && lead > 0.51 && fingers[0] > 0.7
  const mean = (i, axis) => (h[i][axis] + h[i + 4][axis] + h[i + 8][axis] + h[i + 12][axis]) / 4
  return {
    open: clamp((open - 0.12) / 0.73),
    contact: okSign || relaxed,
    pinch,
    x: 1 - h[9].x,
    y: h[9].y,
    tipX: 1 - h[8].x,
    tipY: h[8].y,
    // Include the fingers so a wave pivoting at the wrist also registers.
    waveX: 1 - (0.25 * mean(5, 'x') + 0.75 * mean(8, 'x')),
    waveY: mean(5, 'y') / aspect,
    palmY: h[9].y,
  }
}

export const WAVE = {
  open: 0.43,
  horizontal: 1.45,
  duration: 65,
  window: 540,
  noise: 0.032,
  settle: 135,
}

function swipeDetector(emit, settings) {
  const history = []
  let recovery = null,
    interrupted = false,
    distance = settings.distance,
    speed = settings.speed
  function reset(keepReturn = false) {
    history.length = 0
    interrupted = false
    if (!keepReturn) recovery = null
    else if (recovery) recovery.rest = null
  }
  function interrupt() {
    interrupted = true
    if (recovery) recovery.rest = null
  }
  function reacquire(time, palmY) {
    // A dropped hand can leave the frame entirely. Establish a new open
    // resting position before treating its upward movement as navigation.
    if (recovery && (recovery.parked || time - recovery.started < settings.guard * 1000)) {
      reset(true)
      recovery.parked = true
      recovery.palmY = palmY
    } else reset()
  }
  // Once a successful wave ends with the hand dropping or closing, ignore
  // the entire release, even if a fist is held past the protection period.
  function finishing(hand, time, trace) {
    if (!recovery) return false
    const low = hand.palmY - recovery.palmY > 0.1
    if (low || hand.open <= WAVE.open || hand.contact) {
      recovery.parked = true
      recovery.rest = null
      history.length = 0
    }
    if (!recovery.parked) return false
    if (!low && !hand.contact && hand.open > 0.65) {
      const rest = recovery.rest
      if (!rest || Math.abs(hand.waveX - rest.x) > 0.024 || Math.abs(hand.palmY - rest.y) > 0.035) {
        recovery.rest = { x: hand.waveX, y: hand.palmY, time }
      } else if (time - rest.time >= WAVE.settle) {
        reset()
        return false
      }
    } else recovery.rest = null
    if (trace) trace.reason = low ? 'lowered' : 'release'
    return true
  }
  function track(hand, time, trace) {
    const { waveX: x, waveY: y, palmY } = hand
    const sample = { x, y, palmY, time }
    if (distance !== settings.distance || speed !== settings.speed) {
      // Do not apply a lower threshold retroactively to an earlier stroke.
      history.length = 0
      distance = settings.distance
      speed = settings.speed
    }
    const threshold = distance / 100
    const velocity = speed / 100000
    if (trace) {
      trace.threshold = threshold
      trace.reason = 'start'
    }
    if (interrupted) {
      // Only bridge a short gap along a plausible continuation of the stroke.
      const prev = history.at(-1)
      if (!prev || time - prev.time > 155 || dist(prev, sample) > 0.12) reset(true)
      interrupted = false
    }
    if (recovery) {
      const { direction, origin, started } = recovery
      if ((x - recovery.peak) * direction > 0) recovery.peak = x
      const back = (recovery.peak - x) * direction
      const required = Math.min(0.03, Math.abs(recovery.peak - origin) * 0.42)
      const returned = back >= required
      // A small return to any comfortable position is enough. If the palm
      // stays at the edge, rearm after a longer pause. Allow a slow return
      // to finish, but bound the wait even if tracking is noisy.
      if (
        !recovery.rest ||
        Math.abs(x - recovery.rest.x) > 0.024 ||
        recovery.rest.returned !== returned
      ) {
        recovery.rest = { x, time, returned }
      }
      const quiet = time - recovery.rest.time
      const elapsed = time - started
      const guard = settings.guard * 1000
      // A brief hesitation halfway home is still part of the return.
      const home = Math.abs(x - origin) <= 0.045
      const settle = home ? WAVE.settle : Math.max(WAVE.settle, guard * 0.25)
      const remaining = Math.min(
        guard + 1200 - elapsed,
        Math.max((returned ? settle : WAVE.settle) - quiet, returned ? 0 : guard - elapsed),
      )
      if (trace) {
        trace.reason = returned ? 'rest' : 'return'
        trace.wait = Math.max(0, remaining)
      }
      if (remaining <= 0) {
        reset()
        history.push(sample)
        if (trace) trace.reason = 'start'
        return
      }
      // While returning, allow a second outward wave without a pause.
      if (!returned && !history.length) return
    }
    // Use a sliding time window so idling never cuts a gesture in half.
    while (history.length && time - history[0].time > WAVE.window) history.shift()
    for (const start of history) {
      const ms = time - start.time
      if (ms < WAVE.duration) break
      const dx = x - start.x
      const direction = Math.sign(dx)
      const verticalLimit = WAVE.horizontal * Math.abs(y - start.y)
      const required = Math.max(threshold, velocity * ms, verticalLimit)
      const short = Math.abs(dx) < required
      const returning = recovery && direction !== recovery.direction
      // On a miss report the largest horizontal excursion still in the
      // detector's window. On a hit always report the accepted segment.
      if (
        trace &&
        ((!short && !returning) || !trace.motion || Math.abs(dx) > Math.abs(trace.motion.dx))
      ) {
        trace.motion = { dx, ms }
        if (!short && !returning) trace.reason = 'swipe'
        else if (!recovery) {
          if (Math.abs(dx) < Math.min(WAVE.noise, threshold * 0.7) && verticalLimit < 0.06)
            trace.reason = 'start'
          else if (required === verticalLimit) trace.reason = 'vertical'
          else if (Math.abs(dx) < threshold) trace.reason = 'distance'
          else trace.reason = 'speed'
        }
      }
      if (short || returning) continue
      history.length = 0
      // Hitting the first-photo boundary did not turn a page. Accept an
      // immediate left swipe rather than consuming it as the return leg.
      if (emit('swipe', -direction) === false) {
        reset()
        history.push(sample)
        if (trace) trace.reason = 'boundary'
      } else {
        recovery = {
          direction,
          origin: start.x,
          palmY: start.palmY,
          peak: x,
          rest: null,
          started: time,
        }
      }
      return
    }
    history.push(sample)
  }
  return { reset, track, interrupt, finishing, reacquire }
}

export function interpreter(emit, settings = defaults) {
  const swipe = swipeDetector(emit, settings)
  let last = null,
    hold = null,
    heldAt = 0,
    pinched = false,
    pinchAt = null,
    spacing = 0,
    absentAt = null,
    separatedAt = -Infinity
  return (hands, time, aspect = 1, canSwipe = true, trace = null) => {
    if (!canSwipe) swipe.reset()
    if (hands.length !== 1) {
      if (trace) trace.reason = hands.length ? 'multiple' : 'missing'
      absentAt ??= time
      if (hands.length === 0) swipe.interrupt()
      else swipe.reset(true)
      if (last) emit('lost')
      last = hold = pinchAt = null
      separatedAt = -Infinity
      const gap = hands.length > 1 ? dist(hands[0][9], hands[1][9], aspect) : 0
      if (spacing > 0.04 && gap > 0.04) emit('zoom', gap / spacing)
      spacing = gap
      return
    }
    if (absentAt !== null) {
      if (time - absentAt >= 350) pinched = false
      if (time - absentAt >= 900) swipe.reacquire(time, hands[0][9].y)
      absentAt = null
    }
    spacing = 0
    const now = pose(hands[0], aspect, time - separatedAt < 350)
    if (now.pinch > 0.55) separatedAt = time
    const finishing = canSwipe && swipe.finishing(now, time, trace)
    const previous = last
    if (last) {
      for (const key of ['x', 'y', 'open', 'tipX', 'tipY'])
        now[key] = 0.58 * now[key] + 0.42 * last[key]
    }
    last = now
    if (trace) trace.pose = now
    emit('pointer', now)
    if (finishing) {
      pinchAt = hold = null
      pinched = false
      separatedAt = -Infinity
      return
    }
    // Keep pinch and swipe mutually exclusive. Release by opening the
    // tips, not by waiting out a cooldown shared with the next action.
    if (now.pinch > 0.5 || (now.open < 0.09 && !now.contact)) pinched = false
    // The thumb can rest near the index after a pinch. A clearly open
    // hand can wave again without rearming a second pinch.
    const waving = canSwipe && now.open > 0.65 && now.pinch > 0.38
    if (now.contact || (pinched && !waving)) {
      swipe.reset(true)
      hold = null
      if (!pinched) {
        if (pinchAt === null || time - pinchAt > 210) pinchAt = time
        else if (time - pinchAt >= 32) {
          swipe.reset()
          pinched = true
          emit('pinch', now)
        }
      }
      if (trace) trace.reason = pinched ? 'pinch' : 'pinching'
      return
    }
    pinchAt = null
    const state = now.open < 0.09 ? 'closed' : now.open > 0.91 ? 'open' : null
    if (state !== hold) {
      hold = state
      heldAt = time
    }
    if (previous) emit('move', { ...now, dx: now.x - previous.x })
    if (state && time - heldAt >= 320 && heldAt !== Infinity) {
      if (state === 'closed') swipe.reset()
      emit(state, now)
      heldAt = Infinity
    }
    if (canSwipe && now.open > WAVE.open) swipe.track(now, time, trace)
    else {
      if (trace) trace.reason = canSwipe ? 'closed' : 'disabled'
      swipe.reset(true)
    }
  }
}
