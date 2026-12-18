// Pose Landmarker reports image coordinates. Use shoulder widths for both axes
// so a seated person can stand farther back without changing the thresholds.
export function armGestures(emit) {
  let locked = false,
    releaseArm,
    lowered,
    previous,
    arm,
    anchor,
    hold,
    samples
  function reset() {
    lowered = arm = anchor = hold = undefined
    samples = []
  }
  reset()
  return (points, time, aspect, album) => {
    if (time - previous > 300) reset()
    previous = time
    const visible = (p) => p && p.visibility >= 0.55 && (p.presence ?? 1) >= 0.5
    const left = points?.[11],
      right = points?.[12]
    const width = Math.abs(left?.x - right?.x)
    if (!visible(left) || !visible(right) || !(width > 0.035)) {
      reset()
      return 'missing'
    }
    const center = (left.x + right.x) / 2
    const wrists = [points[15], points[16]]
    const hands = wrists.map((w, i) =>
      visible(w)
        ? {
            x: (center - w.x) / width,
            y: ((i ? right : left).y - w.y) / (width * aspect),
          }
        : null,
    )
    const raised = hands.filter((p) => p && p.y > 0.1)
    if (!raised.length) {
      arm = anchor = hold = undefined
      samples = []
      // A resting hand can be outside the picture. Require visible release of
      // the arm that completed the gesture, never infer release from tracking loss.
      const required = releaseArm === 'both' ? hands : [hands[releaseArm]]
      if (locked && required.every((p) => p && p.y < -0.12)) {
        lowered ??= time
        if (time - lowered >= 180) locked = false
      } else lowered = undefined
      return locked ? 'lower' : hands.some(Boolean) ? 'ready' : 'missing'
    }
    lowered = undefined
    if (locked) return 'lower'
    const id = raised.length === 2 ? 'both' : hands.indexOf(raised[0])
    const p = raised[0]
    if (arm !== id) {
      arm = id
      anchor = p
      hold = time
      samples = []
    }
    if (!album) samples = []
    if (id !== 'both' && album) {
      samples = samples.filter((s) => time - s.time <= 700)
      for (const s of samples) {
        const dx = p.x - s.x,
          ms = time - s.time
        if (ms >= 90 && Math.abs(dx) >= Math.max(0.65, ms * 0.0011, Math.abs(p.y - s.y) * 1.35)) {
          locked = true
          releaseArm = id
          emit('swipe', -Math.sign(dx))
          return 'lower'
        }
      }
      samples.push({ ...p, time })
    }
    if (Math.hypot(p.x - anchor.x, p.y - anchor.y) > 0.23) {
      anchor = p
      hold = time
    }
    if (time - hold >= 750) {
      locked = true
      releaseArm = id
      emit(id === 'both' ? 'returnTree' : 'confirm')
      return 'lower'
    }
    return 'holding'
  }
}
