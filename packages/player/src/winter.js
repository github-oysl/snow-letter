import { random } from './art.js'

export const TREE_RISE = 5400
export const PILE = 1.6

export function snowfallMs(seconds) {
  return Math.round(1000 * Math.min(60, Math.max(4, Number(seconds) || 10)))
}
// Separate clocks. Tree buds are forbidden until the whole snowfall has played.
export function winterPhase(ms, snowMs) {
  if (ms < snowMs) return 1 + (0.6 * Math.max(0, ms)) / snowMs
  return PILE + 0.4 * Math.min(1, (ms - snowMs) / TREE_RISE)
}

const clamp = (v) => Math.max(0, Math.min(1, v))
function ramp(from, to, value) {
  const p = clamp((value - from) / (to - from))
  return p * p * (3 - 2 * p)
}

// Horizontal position in [-1,1], height in half-screen units, shared with WebGL.
export function snowHeight(x) {
  return (
    0.188 +
    0.057 * x * x +
    0.015 * Math.sin(6 * x - 0.4) +
    0.009 * Math.cos(10 * x + 0.5) +
    0.004 * Math.sin(21 * x) +
    0.002 * Math.cos(38 * x)
  )
}

function canvas(width, height) {
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  return sheet
}

// Bake the rolling surface once. Two shallow crests cast diffuse shadows
// into the snow below them. Fine grain remains fixed as the bank builds up.
function snowfield(width, height) {
  const sheet = canvas(width, height)
  const ctx = sheet.getContext('2d')
  const image = ctx.createImageData(width, height)
  const rng = random(309)
  for (let i = 0; i < width; i++) {
    const x = (2 * i) / width - 1
    const edge = 1 - snowHeight(x) / 0.28 + (0.5 - rng()) * 0.006
    const mid = 0.54 + 0.065 * Math.cos(5 * x + 0.4) + 0.037 * Math.sin(12 * x) - 0.08 * x
    const front = 0.81 + 0.14 * Math.cos(4 * x + 0.35) + 0.034 * Math.sin(10 * x - 1.3)
    const moon = Math.exp(-3 * (x + 0.22) ** 2)
    for (let j = Math.floor(edge * height); j < height; j++) {
      const y = j / height,
        d = y - edge
      const ripple = 0.007 * Math.sin(x * 42 + y * 14) + 0.004 * Math.sin(x * 87 - y * 10)
      const fold = y - mid + ripple,
        ridge = y - front - ripple * 0.6
      let light = 0.46 + 0.24 * moon - 0.23 * y + 0.29 * Math.exp(-Math.max(0, d) * 16)
      light += 0.08 * Math.sin(8 * x - 6 * y) * Math.sin(3 * x + y)
      light +=
        (0.12 + 0.09 * moon) * Math.exp(-((fold / 0.125) ** 2)) -
        0.085 * Math.exp(-(((fold + 0.11) / 0.08) ** 2))
      light +=
        0.2 * Math.exp(-((ridge / 0.135) ** 2)) - 0.09 * Math.exp(-(((ridge + 0.14) / 0.12) ** 2))
      const grain = (rng() + rng() - 1) * (6 + 8 * y) + (rng() > 0.997 ? rng() * 84 : 0)
      const k = 4 * (j * width + i)
      image.data[k] = 49 + 168 * light + grain
      image.data[k + 1] = 78 + 151 * light + grain
      image.data[k + 2] = 123 + 121 * light + grain
      image.data[k + 3] = 255 * clamp(0.5 + d * height)
    }
  }
  ctx.putImageData(image, 0, 0)
  return sheet
}

// Irregular clusters of ice with progressively softer edges near the lens.
function flakeSprite(index) {
  const sheet = canvas(48, 48)
  const ctx = sheet.getContext('2d')
  const rng = random(7802 + index * 313)
  const blur = index >= 6
  for (let j = 0; j < 9; j++) {
    const x = 24 + (rng() - 0.5) * 13,
      y = 24 + (rng() - 0.5) * 10
    const radius = blur ? 17 : 7 + rng() * 6
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
    glow.addColorStop(0, blur ? '#f4f8ff55' : '#fffefaac')
    glow.addColorStop(0.4, blur ? '#e5f1ff28' : '#edf6ff76')
    glow.addColorStop(1, '#e5f3ff00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 48, 48)
  }
  return sheet
}

export function snowfallLayers(w, h) {
  const rng = random(374)
  const area = Math.min(2.5, Math.sqrt((w * h) / 330000))
  const scale = Math.min(1.32, Math.max(1, Math.min(w, h) / 480))
  const flakes = []
  for (const [count, diameter, speed, alpha] of [
    [125, 6.3, 0.068, 0.79],
    [14, 14, 0.137, 0.98],
    [5, 26, 0.19, 0.56],
  ]) {
    for (let i = 0; i < Math.round(count * area); i++) {
      flakes.push({
        x: rng(),
        y: rng(),
        sway: rng() * 6.28,
        spin: rng() - 0.5,
        speed: speed * (0.67 + 0.62 * rng()),
        size: diameter * (0.74 + 0.65 * rng()) * scale,
        alpha: alpha * (0.62 + 0.38 * rng()),
        sprite: diameter > 20 ? 6 + (i % 3) : i % 6,
      })
    }
  }
  return flakes
}

let field, flakes, sprites, mist, viewportWidth, viewportHeight
export function winterWeather(ctx, w, h, phase, time, dpr, landscape) {
  if (phase <= 1 || phase >= 2.55) return
  const width = Math.min(2048, Math.round(w * dpr)),
    height = Math.min(320, Math.ceil(h * 0.14 * dpr))
  if (
    !field ||
    field.width !== width ||
    field.height !== height ||
    viewportWidth !== w ||
    viewportHeight !== h
  ) {
    viewportWidth = w
    viewportHeight = h
    field = snowfield(width, height)
    // Light scattered by the falling snow softens the distant stars and trees.
    mist = canvas(Math.ceil(w / 2), Math.ceil(h / 2))
    const sky = mist.getContext('2d')
    sky.filter = 'blur(0.9px)'
    sky.drawImage(landscape, 0, 0, mist.width, mist.height)
    sky.filter = 'none'
    const haze = sky.createLinearGradient(0, 0, 0, mist.height)
    haze.addColorStop(0, '#8097ce16')
    haze.addColorStop(0.65, '#b3cfff36')
    haze.addColorStop(1, '#ede4ff08')
    sky.fillStyle = haze
    sky.fillRect(0, 0, mist.width, mist.height)
    flakes = snowfallLayers(w, h)
    sprites ??= Array.from({ length: 9 }, (_, i) => flakeSprite(i))
  }
  const bank = clamp((phase - 1.06) / 0.504)
  const fade = 1 - ramp(2, 2.55, phase)
  const falling = ramp(1.015, 1.12, phase) * (1 - ramp(1.48, 1.68, phase))
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  if (falling > 0) {
    ctx.globalAlpha = falling * 0.84
    ctx.drawImage(mist, 0, 0, w, h)
    for (const f of flakes) {
      const a = f.sway + time * (0.89 + f.spin * 0.61)
      const y = ((f.y + time * f.speed) % 1) * (h + 60) - 30
      const wind =
        Math.sin(0.65 * time + (2 * y) / h) * 23 + Math.sin(a) * 15 + Math.cos(a * 1.41) * 6
      const x = f.x * (w + 32) - 16 + wind
      const size = f.size * (0.88 + 0.12 * Math.cos(a))
      ctx.globalAlpha = falling * f.alpha * (0.83 + 0.17 * Math.sin(a * 1.74))
      ctx.drawImage(
        sprites[f.sprite],
        x - size / 2,
        y - size / 2,
        size,
        size * (0.91 + f.spin * 0.3),
      )
    }
  }
  if (bank > 0) {
    ctx.globalAlpha = fade * clamp(bank * 9)
    ctx.drawImage(field, 0, h - h * 0.14 * bank, w, h * 0.14 * bank)
    if (phase > PILE) {
      ctx.globalAlpha *= ramp(PILE, 1.92, phase)
      ctx.translate(w * 0.5, h * 0.956)
      ctx.scale(w * 0.34, h * 0.063)
      const reflection = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      reflection.addColorStop(0, '#ffda9794')
      reflection.addColorStop(1, '#ffddb000')
      ctx.fillStyle = reflection
      ctx.fillRect(-1, -1, 2, 2)
    }
  }
  ctx.restore()
}
