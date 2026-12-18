import { random, glow, star } from './art.js'
const blend = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)

// Yield between strips and star clusters so the animation can keep rendering.
export function* paintGalaxy(canvas, w, h, dpr) {
  const rand = random(20261224)
  const noiseGrid = Float32Array.from({ length: 65536 }, () => rand() - 0.5)
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = smooth(x - i),
      b = smooth(y - j)
    const k = (i + j * 256) & 65535
    return blend(
      blend(noiseGrid[k], noiseGrid[(k + 1) & 65535], a),
      blend(noiseGrid[(k + 256) & 65535], noiseGrid[(k + 257) & 65535], a),
      b,
    )
  }
  function mist(x, y) {
    let sum = 0,
      amp = 1
    for (let i = 0; i < 7; i++) {
      sum += amp * noise(x, y)
      const v = x * 1.71 - y * 1.12
      y = x * 1.12 + y * 1.71
      x = v
      amp *= 0.64
    }
    return sum
  }
  const pixel = Math.min(dpr, 1800 / Math.max(w, h))
  canvas.width = w * pixel
  canvas.height = h * pixel
  const c = canvas.getContext('2d')
  const W = canvas.width,
    H = canvas.height
  const data = c.createImageData(W, H),
    bytes = data.data
  const line = (x) => 0.84 - x * 0.71 + 0.03 * Math.sin(x * 8)
  const gauss = (x) => Math.exp(-x * x)
  for (let y = 0, i = 0; y < H; y++) {
    if (y % 8 === 0) yield
    for (let x = 0; x < W; x++, i += 4) {
      const u = x / W,
        v = y / H,
        s = u * 7.5,
        t = v * 6
      const offset = v - line(u),
        a = mist(s, t),
        b = mist(s * 2 - 31, t * 2 + 133)
      const d = offset + 0.095 * a + 0.028 * b
      const haze = gauss(3.7 * d) * (0.71 + a * 0.37)
      const gas = gauss(9 * d) * Math.max(0.02, 0.67 + 0.49 * b + 0.39 * a)
      const dust = 1 - 0.89 * gauss(34 * (d - 0.027 * b + 0.045 * noise(t * 2, s * 2)))
      const light = gas * dust * (0.76 + 0.34 * noise(s * 6, t * 7)) * (1 + rand() * 0.25)
      const rosy = gauss((u - 0.26) * 3.8),
        blue = gauss((u - 0.8) * 4)
      bytes[i] = 4 + 14 * haze + light * (152 + rosy * 113 - blue * 42) + 9 * rosy
      bytes[i + 1] = 7 + 29 * haze + light * (157 + blue * 43)
      bytes[i + 2] = 22 + 71 * haze + light * 206 + 17 * blue
      bytes[i + 3] = 255
    }
  }
  c.putImageData(data, 0, 0)
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < Math.min(94000, 25000 + W * H * 0.048); i++) {
    if (i % 1024 === 0) yield
    const x = rand() * W,
      y = H * (rand() < 0.61 ? line(x / W) + (rand() + rand() + rand() - 1.5) * 0.225 : rand())
    const l = rand() ** 9,
      k = rand()
    c.globalAlpha = (0.15 + l * 0.79) * (0.44 + 0.56 * rand())
    c.fillStyle = k > 0.88 ? '#ffdaa1' : k > 0.4 ? '#a8d6ff' : '#efe2ff'
    c.fillRect(x, y, 0.6 + l * pixel, 0.6 + l * pixel)
    if (k > 0.994 && l > 0.28) {
      glow(c, x, y, pixel * (3 + l * 10), '#83caff9e')
      if (l > 0.72) star(c, x, y, pixel * (1 + rand() * 5))
    }
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  const vignette = c.createRadialGradient(
    W * 0.5,
    H * 0.46,
    0,
    W * 0.5,
    H * 0.46,
    Math.hypot(W, H) * 0.61,
  )
  vignette.addColorStop(0, '#04092283')
  vignette.addColorStop(0.48, '#00031208')
  vignette.addColorStop(1, '#010416ba')
  c.fillStyle = vignette
  c.fillRect(0, 0, W, H)
}

export function fit(image, maxW, maxH) {
  const ratio = image.naturalWidth / image.naturalHeight || 1
  const width = Math.min(maxW, ratio * maxH)
  return [width, width / ratio]
}

export function memorySize(image, width, height, focus = 0) {
  return fit(image, width * (1 + 0.1 * focus), height * (0.86 + 0.1 * focus))
}

// The same sky coordinates are used for the colour wash, stars and hit area.
// Keep a band of sky above the image and a horizon below for the caption.
export function skyLayout(image, width, height, focus = 0) {
  const portrait = width < height
  const [w, h] = fit(
    image,
    width * ((portrait ? 1.08 : 1) + 0.115 * focus),
    height * ((portrait ? 0.74 : 0.786) + 0.11 * focus),
  )
  const center = height * (0.405 + 0.022 * focus)
  return { w, h, center }
}

// Two streams of stars part above the treeline. The trails thin out as
// the picture develops, leaving a few stars around its upper edge.
const sprinkle = random(9724)
const sparks = Array.from({ length: 840 }, () => [sprinkle(), sprinkle(), sprinkle(), sprinkle()])
export function openSky(c, w, h, frame, time, light, amount) {
  const [fw, fh, center] = frame
  const apex = h * 0.1
  const span = Math.min(w * 0.535, Math.max(fw * 1.02, Math.min(w * 0.42, h * 0.48)))
  const height = Math.min(h * 0.57, center - apex + fh * 0.34)
  const open = Math.min(1, light * 1.22)
  const pulse = Math.sin(Math.PI * open)
  const u = Math.min(w / 510, h / 700, 1.7)
  c.save()
  c.translate(w * 0.5, apex)
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha =
    amount * (0.67 + 0.09 * Math.cos(time * 1.8) + 0.24 * pulse) * (1 - 0.62 * open ** 4)
  glow(c, 0, 0, u * (42 + 70 * pulse), '#7fc6ff8a')
  glow(c, 0, 0, u * (15 + 23 * pulse), '#ffdb8cfa')
  star(c, 0, 0, u * (16 + 9 * pulse + Math.sin(time * 2) * 3))
  for (const [k, a, b, d] of sparks) {
    const trail = (k + time * 0.016) % 1
    const front = 1 - Math.min(1, Math.max(0, (trail - open) * 12))
    if (!front) continue
    const t = trail * 1.48
    const side = a < 0.5 ? -1 : 1
    const scatter = (b - 0.5) * (0.13 + 0.22 * d) * Math.sqrt(t)
    const x = span * side * (Math.sin(t) + scatter)
    const y = height * (1 - Math.cos(t) + scatter + 0.038 * Math.sin(t * 8 + time * 0.56 + d))
    const shimmer = 0.55 + 0.45 * Math.sin(time * (0.9 + d) + a * 97)
    const gleam = Math.exp(-((open - trail) ** 2) * 128)
    c.globalAlpha = amount * front * (1 - trail ** 3) * shimmer * (0.28 + 0.7 * gleam)
    c.fillStyle = b > 0.56 ? '#ffdaa0' : '#d5ecff'
    const size = (0.7 + 1.64 * d * d + gleam) * u
    c.fillRect(x, y, size, size)
    if (d > 0.962) {
      glow(c, x, y, size * 5, '#94c5ff9e')
      star(c, x, y, size * 2)
    }
  }
  c.restore()
}

// Skip intermediate photos on a burst of key or gesture input. Change the
// texture only once the previous sky has closed, including after a drag.
export function advanceSky(offset, target, dt) {
  const d = Math.abs(target - offset)
  const sign = Math.sign(target - offset)
  const nearest = Math.round(offset)
  if (d <= 0.5) return offset + sign * Math.min(d, 0.68 * dt)
  const edge = nearest + 0.5 * sign
  if (Math.abs(edge - offset) <= 1.61 * dt) return target - 0.5 * sign
  return offset + sign * 1.61 * dt
}

// At the exact midpoint the texture is invisible. Preselect the requested
// photo here so backward jumps never load an intermediate frame.
export function skyIndex(offset, target) {
  return offset % 1 === 0.5 ? target : Math.round(offset)
}
