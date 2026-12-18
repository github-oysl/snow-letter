export function progress(x, lo, hi) {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

const sun = '#ffcb73',
  pearl = '#ffefd0',
  amber = '#9e511e',
  ruby = '#b42a27'

// Pixel landmarks on the transparent 3:2 sleigh plate. Keep the curved
// runners out of the leg chains, even where a hind hoof passes below them.
export const plate = { width: 1536, height: 1024, cx: 768, cy: 506, unit: 0.405 }
export const kneesY = [770, 770, 784, 772]
export const anklesY = [864, 837, 829, 846]
const legDepth = [17, 32, 32, 15]
export function anatomy(x, y) {
  if (y < 770 || x < (y < 856 ? 823 : 740)) return 0
  if (x < 1148) return x < Math.max(898, 988 - (y - 770) * 0.89) ? 1 : 2
  if (x > Math.max(1276, 1424 - 1.07 * (y - 770))) return 4
  return y >= 784 && x < 1338 ? 3 : 0
}

// The carriage is rigid. A soft transition along the reins lets the deer
// lead the sleigh. The hand, head and neck inherit the parent transforms.
function skin(x, y, weights, offset) {
  const neck = progress(x, 948, 1195) * (1 - progress(y, 424, 629))
  weights[offset] = (1 - progress(y, 270, 515)) * (1 - progress(x, 602, 808))
  weights[offset + 1] =
    progress(x, 39, 144) *
    (1 - progress(x, 299, 475)) *
    progress(y, 245, 391) *
    (1 - progress(y, 473, 597))
  weights[offset + 2] = (1 - progress(y, 148, 323)) * (1 - progress(x, 494, 686))
  weights[offset + 3] = neck
}
export function surface(x, y) {
  const oval = (cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
  const hull =
    35 * oval(453, 643, 352, 294) +
    87 * oval(1347, 422, 190, 186) +
    54 * oval(1189, 649, 245, 212) +
    28 * oval(412, 144, 194, 173) +
    106 * oval(231, 420, 154, 158)
  const index = anatomy(x, y) - 1
  if (index < 0) return hull
  const start = kneesY[index]
  return hull + (legDepth[index] - hull) * progress(y, start, start + 45)
}
export function modelPoints(image, count, rng) {
  const canvas = document.createElement('canvas')
  const { width, height, cx, cy, unit } = plate
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, width, height)
  const pixels = ctx.getImageData(0, 0, width, height).data
  // An even layer of finer points preserves facial features and small details.
  const available = (width * height) / 4
  const xyz = new Float32Array(available * 4),
    weights = new Float32Array(available * 4),
    rgb = new Float32Array(available * 3)
  let n = 0
  for (let y = 1; y < height; y += 2)
    for (let x = 1; x < width; x += 2) {
      const i = 4 * (x + y * width)
      if (pixels[i + 3] < 160) continue
      const j = anatomy(x, y)
      skin(x, y, weights, n * 4)
      const z = surface(x, y) + 3 * (rng() - 0.5)
      // Back-project onto the curved surface, accounting for the camera focal length.
      const scale = (1 - z / 1150) * unit
      xyz[n * 4] = (x - cx + 0.48 * (rng() - 0.5)) * scale
      xyz[n * 4 + 1] = (cy - y + 0.48 * (rng() - 0.5)) * scale
      xyz[n * 4 + 2] = z
      xyz[n * 4 + 3] = j
      const edge =
        pixels[i - 4 * 7 + 3] < 120 ||
        pixels[i + 4 * 7 + 3] < 120 ||
        pixels[i - 4 * 7 * width + 3] < 120 ||
        pixels[i + 4 * 7 * width + 3] < 120
      for (let c = 0; c < 3; c++) {
        const ink = pixels[i + c] / 255
        rgb[n * 3 + c] = Math.min(
          1,
          Math.pow(ink, 1.12) * 1.14 + (edge ? [0.57, 0.35, 0.13][c] : 0),
        )
      }
      n++
    }
  const dust = {
    weights: new Float32Array(count * 4),
    xyz: new Float32Array(count * 4),
    rgb: new Float32Array(count * 3),
  }
  for (let p = 0; p < count; p++) {
    const j = Math.floor(rng() * n)
    for (let k = 0; k < 4; k++) {
      dust.xyz[p * 4 + k] = xyz[j * 4 + k]
      dust.weights[p * 4 + k] = weights[j * 4 + k]
    }
    for (let k = 0; k < 3; k++) dust.rgb[p * 3 + k] = rgb[j * 3 + k]
  }
  return {
    dust,
    detail: {
      weights: weights.slice(0, n * 4),
      xyz: xyz.slice(0, n * 4),
      rgb: rgb.slice(0, n * 3),
    },
  }
}

function parcel(draw) {
  draw(0, 'M-173 -46L-13 -4L173 -48L173 141L-13 193L-173 140Z', '#672336', sun, 3)
  draw(0, 'M-173 -46L-13 -95L173 -48L-13 -4Z', null, sun, 2)
  draw(0, 'M-13 -4V193M-169 135L-13 187L169 136', null, sun, 2)
  draw(0, 'M-107 -31L-79 -25V171L-107 162ZM66 -15L96 -21V163L66 172Z', amber, sun, 3)
  draw(0, 'M-94 -25V164M81 -17V166', null, pearl, 1.4)
  draw(1, 'M-182 -101L15 -146L182 -101V-43L-12 5L-182 -43Z', ruby, sun, 3.5)
  draw(1, 'M-182 -101L-12 -58L182 -101M-12 -58V5', null, pearl, 2)
  draw(
    1,
    'M-111 -23V-83L82 -128L113 -119L-78 -73V-14ZM67 -13V-76L-93 -121L-60 -129L100 -86V-23Z',
    amber,
    sun,
  )
  for (const d of [-1, 1]) {
    const side = (s) => s.replace(/@/g, d < 0 ? '-' : '')
    draw(1, side('M0 -100C@50 -206 @163 -253 @132 -157Q@115 -105 0 -100Z'), null, sun, 4)
    draw(
      1,
      side('M0 -100C@80 -205 @169 -203 @119 -139Q@89 -108 0 -100M0 -100Q@67 -193 @132 -193'),
      null,
      pearl,
      1.8,
    )
    draw(
      1,
      side('M0 -104C@87 -121 @98 -22 @156 -8L@126 -11L@116 14C@70 -28 @92 -79 0 -104Z'),
      amber,
      sun,
    )
  }
  draw(1, 'M0 -121a17 15 0 1 0 1 0', sun, pearl)
}

export function parcelPoints(count, rng) {
  const a = document.createElement('canvas')
  a.width = 680
  a.height = 600
  const c = a.getContext('2d', { willReadFrequently: true })
  c.translate(340, 300)
  c.lineCap = c.lineJoin = 'round'
  const samples = []
  const parts = 2
  for (let joint = 0; joint < parts; joint++) {
    c.clearRect(-340, -300, 680, 600)
    const draw = (tag, d, fill, stroke, width = 2.5) => {
      if (joint !== tag) return
      const path = new Path2D(d)
      if (fill) {
        c.fillStyle = fill
        c.fill(path)
      }
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke(path)
    }
    parcel(draw)
    const pixels = c.getImageData(0, 0, 680, 600).data
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 110) continue
      if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) < 224 && rng() < 0.49) continue
      const p = i / 4
      samples.push(
        (p % 680) - 340,
        300 - Math.floor(p / 680),
        joint,
        pixels[i],
        pixels[i + 1],
        pixels[i + 2],
      )
    }
  }
  const xyz = new Float32Array(count * 3),
    rgb = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const j = Math.floor((rng() * samples.length) / 6) * 6
    const halo = 1.6 + Math.pow(rng(), 11) * 23
    xyz[3 * i] = samples[j] + (rng() - 0.5) * halo
    xyz[3 * i + 1] = samples[j + 1] + (rng() - 0.5) * halo
    xyz[3 * i + 2] = samples[j + 2]
    for (let k = 0; k < 3; k++) rgb[3 * i + k] = samples[j + 3 + k] / 255
  }
  return { xyz, rgb }
}
// World units. The camera looks down -Z, upward is positive Y.
export function flight(phase, halfWidth, halfHeight = 500, seconds = null) {
  // One continuous glide through the timed visit. An early handoff eases
  // the remaining distance out while the hand comes forward.
  const t =
    seconds === null
      ? progress(phase, 4.12, 4.6)
      : 1 - (1 - progress(seconds, 1.42, 8.06)) * (1 - progress(phase, 4.6, 4.794))
  const departure = progress(phase, 4.826, 4.996)
  const wide = progress(halfWidth / halfHeight, 0.78, 1.64)
  const y = 26 + (halfHeight * 0.8 - 26) * (1 - t)
  return [
    halfWidth * (-0.49 * (1 - t) + 0.19 * Math.sin(Math.PI * t) * (1 - t) + departure * 1.32),
    y -
      27 * progress(phase, 4.6, 4.72) +
      59 * progress(phase, 4.74, 4.85) +
      departure * (halfHeight + 204),
    (0.155 + (0.873 + 0.405 * wide) * t) * (1 - 0.72 * departure),
  ]
}

export function drop(phase, ride = flight(phase, 360), palm) {
  const reach = progress(phase, 4.6, 4.726)
  const down = progress(phase, 4.72, 4.814)
  const focus = progress(phase, 4.89, 5)
  const scale = (0.251 + 0.065 * reach) * ride[2]
  const [x, y] = palm ?? [ride[0] - 199 * ride[2], ride[1] + (83 - 80 * reach) * ride[2]]
  const settle = 4 * Math.sin(Math.PI * progress(phase, 4.814, 4.866)) ** 2
  return [
    x * (1 - down),
    ((y + 173 * scale) * (1 - down) - 178 * down + 34 * Math.sin(Math.PI * down) + settle) *
      (1 - focus),
    scale * (1 - down) + 0.77 * down + 0.35 * focus,
  ]
}
