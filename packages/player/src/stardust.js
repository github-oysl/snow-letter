import { crystal, glow, random, star } from './art.js'

// Paint only the small patch around the interactive object. Its position
// comes from the same target as gesture detection, including after a resize.
export function stardust(canvas) {
  const ctx = canvas.getContext('2d')
  const rand = random(2412)
  const sparks = Array.from({ length: 38 }, () => ({
    angle: rand() * 2 * Math.PI,
    radius: 34 + rand() * 104,
    size: 0.9 + rand() ** 3 * 4,
    drift: 0.25 + rand() * 0.8,
  }))
  let energy = 0,
    goal = 0,
    flake = false,
    last
  function update(target, points) {
    if (!target) {
      canvas.hidden = true
      last = undefined
      flake = false
      energy = goal = 0
      return
    }
    canvas.style.left = target.cx + 'px'
    canvas.style.top = target.cy + 'px'
    canvas.style.width = 4 * target.radius + 'px'
    flake = target.snowflake
    goal = 0
    for (const p of points) {
      const distance = Math.hypot(p.x - target.cx, p.y - target.cy) / target.radius
      const proximity = Math.max(0, Math.min(1, 2 - distance))
      goal = Math.max(goal, proximity * 0.24 + 0.76 * p.progress)
    }
  }
  function paint(now, hideHints, reduced) {
    const dt = Math.min(100, now - (last ?? now))
    last = now
    energy = reduced ? goal : energy + (goal - energy) * (1 - Math.exp(-dt / 70))
    const show = flake || (hideHints && energy > 0.01)
    if (canvas.hidden === show) canvas.hidden = !show
    if (!show) return
    const t = reduced ? 0 : now / 1000
    ctx.setTransform(1, 0, 0, 1, 160, 160)
    ctx.clearRect(-160, -160, 320, 320)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 1
    if (flake) {
      const pulse = 1 + 0.08 * Math.sin(t * 2.4)
      glow(ctx, 0, 0, 84 * pulse, '#73cfff68')
      crystal(ctx, 0, 0, 0.46 * pulse, '#fff3d1')
    }
    if (!hideHints || energy < 0.01) return
    glow(ctx, 0, 0, 145, 'rgba(255,163,56,' + energy * 0.68 + ')')
    glow(ctx, 0, 0, 42 + 28 * energy, 'rgba(255,235,163,' + energy + ')')
    for (const spark of sparks) {
      const a = spark.angle + t * spark.drift + 1.6 * energy
      const r = spark.radius * (1 - 0.77 * energy * energy)
      const x = r * Math.cos(a),
        y = r * Math.sin(a)
      ctx.globalAlpha = Math.min(1, energy * 2.8) * (0.6 + 0.4 * Math.sin(a * 5 + t))
      if (spark.size > 2.5) star(ctx, x, y, spark.size * 1.5)
      else {
        ctx.fillStyle = '#ffdf90'
        ctx.fillRect(x, y, spark.size, spark.size)
      }
    }
  }
  // Two bright leading stars draw a pair of trails out of the active object.
  // Both directions are sampled from the same extent, so reversing the
  // gesture pulls every spark back into the centre, even with hints hidden.
  function unfold(now, reduced, extent, origin) {
    if (!extent) {
      if (!canvas.hidden) canvas.hidden = true
      return
    }
    if (canvas.hidden) {
      canvas.style.removeProperty('left')
      canvas.style.removeProperty('width')
      canvas.hidden = false
    }
    canvas.style.top = origin + 'px'
    const t = reduced ? 0 : now / 1000
    ctx.setTransform(1, 0, 0, 1, 160, 160)
    ctx.clearRect(-160, -160, 320, 320)
    ctx.globalCompositeOperation = 'lighter'
    const brightness = Math.min(1, 4 * extent)
    ctx.globalAlpha = brightness * (1 - 0.6 * extent)
    glow(ctx, 0, 0, 36, '#ffb539ab')
    const reach = extent * 128
    for (const side of [-1, 1]) {
      ctx.globalAlpha = brightness
      const lift = -13 * Math.sin(Math.PI * extent)
      glow(ctx, side * reach, lift, 22, '#ffaa38bf')
      glow(ctx, side * reach, lift, 9, '#fff6c9')
      star(ctx, side * reach, lift, 6 + extent * 4)
      for (const s of sparks) {
        const u = s.radius / 140
        const a = s.angle + t * s.drift + side * u * 4
        const x = side * u * reach
        const y = lift * u + Math.sin(a) * (3 + 17 * extent) * (1.2 - u)
        ctx.globalAlpha = brightness * (0.5 + 0.4 * Math.sin(3 * a + t))
        if (s.size > 3) star(ctx, x, y, s.size * 0.75)
        else {
          ctx.fillStyle = '#ffe9a8'
          ctx.fillRect(x, y, 1.1, 1.1)
        }
      }
    }
    ctx.globalAlpha = 1
  }
  return { update, paint, unfold }
}
