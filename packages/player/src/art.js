export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const tau = Math.PI * 2
function path(c, shape, color, stroke, width = 1) {
  const p = new Path2D(shape)
  if (color) {
    c.fillStyle = color
    c.fill(p)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(p)
  }
}
function stops(g, colors) {
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
function dot(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
export function glow(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  dot(c, x, y, r, g)
}
export function star(c, x, y, s) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  path(c, 'M0 -1 Q.04 -.06 .77 0 Q.04 .06 0 1 Q-.04 .06 -.77 0 Q-.04 -.06 0 -1', '#fff6d7')
  c.restore()
}
export function crystal(c, x, y, s, col) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  for (let n = 0; n < 6; n++) {
    path(c, 'M0 0V-72 M-18 -43L0 -58L18 -43 M-16 -27L0 -41L16 -27 M0 -21L17 -10L19 -6', null, col, 3)
    dot(c, 0, -72, 4, col)
    dot(c, 0, -26, 3, col)
    c.rotate(tau / 6)
  }
  c.restore()
}
export function envelope(canvas, inscription) {
  const c = canvas.getContext('2d', { willReadFrequently: true }),
    r = random(34)
  const grad = (y, h, ...colors) => stops(c.createLinearGradient(0, y, 0, h), colors)
  c.translate(60, 65)
  c.fillStyle = grad(0, 680, '#d2b187', '#f7dfb7', '#d9b784')
  c.fillRect(0, 0, 1080, 680)
  c.shadowColor = '#79441780'
  c.shadowBlur = 14
  c.shadowOffsetY = -3
  path(c, 'M0 0L527 384Q540 400 553 384L1080 0V680H0Z', grad(0, 675, '#fff9df', '#efd8ad'))
  path(
    c,
    'M0 680L511 287Q540 264 569 287L1080 680Z',
    grad(260, 680, '#d9ba8e', '#fff6da', '#f5e5c6'),
    '#fcf4da',
    4,
  )
  c.shadowColor = '#57321680'
  c.shadowBlur = 18
  c.shadowOffsetY = 12
  path(
    c,
    'M0 0H1080L575 372Q540 398 505 372Z',
    grad(0, 390, '#fff4d6', '#fff9e8', '#f5e2bf'),
    '#ffffef',
    3,
  )
  c.shadowColor = 'transparent'
  const gold = stops(c.createLinearGradient(0, 0, 1080, 240), [
    '#97622e',
    '#dfb358',
    '#ae7224',
    '#efc675',
    '#9c6227',
  ])
  for (const inset of [17, 25]) {
    c.strokeStyle = gold
    c.lineWidth = inset === 17 ? 2 : 1
    c.strokeRect(inset, inset, 1080 - inset * 2, 680 - inset * 2)
    c.save()
    c.beginPath()
    c.rect(0, 0, 1080, 680)
    c.clip()
    c.translate(0, -inset * 1.35)
    path(c, 'M23 17L524 387Q540 398 556 387L1057 17', null, gold, 2)
    c.restore()
  }
  for (const [x, y, sx, sy] of [
    [0, 0, 1, 1],
    [1080, 0, -1, 1],
    [0, 680, 1, -1],
    [1080, 680, -1, -1],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(sx, sy)
    path(
      c,
      'M26 130Q47 95 35 77 Q14 49 54 55 Q80 57 57 76 Q55 55 76 56Q92 56 87 40Q82 21 139 25',
      null,
      gold,
      2,
    )
    crystal(c, 82, 102, 0.35, '#bd8b42')
    c.restore()
  }
  for (let i = 0; i < 37; i++) {
    const x = r() * 1060 + 10,
      y = r() * 620 + 25
    if (Math.abs(x - 540) > 240 || y < 174) crystal(c, x, y, 0.03 + r() * 0.19, '#bd842856')
  }
  c.drawImage(inscription,342,488)
  for (const k of [-1, 1]) {
    c.save()
    c.translate(540, 554)
    c.scale(k, 1)
    path(c, 'M199 1Q271 -4 319 1Q260 4 199 1 M329 1l10 -5 10 5-10 5Z', gold)
    c.restore()
  }
  // Fibres are sampled once, including the ink, and become the colours of the departing particles.
  const paper = c.getImageData(60, 65, 1080, 680)
  for (let i = 0; i < paper.data.length; i += 4) {
    const d = (r() + r() - 1) * 20
    for (let j = 0; j < 3; j++) paper.data[i + j] += d
  }
  c.putImageData(paper, 60, 65)
  c.save()
  c.translate(535, 357)
  function twig(angle, length) {
    c.save()
    c.rotate(angle)
    path(c, 'M0 0 Q140 4 ' + length + ' 0', null, '#76512e', 5)
    for (let k = 0; k < 140; k++) {
      const x = length * (0.23 + 0.76 * r()),
        t = x / length,
        l = (0.3 + r() * 0.75) * (108 - 66 * t),
        y = (k % 2 ? 1 : -1) * l * (0.32 + r() * 0.68)
      path(
        c,
        'M' +
          x +
          ' 1q' +
          l * 0.4 +
          ' ' +
          y * 0.83 +
          ' ' +
          l +
          ' ' +
          y +
          'q-' +
          l * 0.5 +
          ' ' +
          -y * 0.18 +
          ' -' +
          l +
          ' ' +
          (2 - y),
        ['#183d35', '#385844', '#657044', '#35503a', '#123c31'][k % 5],
      )
    }
    c.restore()
  }
  twig(-0.29, 233)
  twig(0.08, 198)
  twig(-0.68, 174)
  twig(2.94, 227)
  twig(3.36, 180)
  twig(2.65, 151)
  for (const [x, y] of [
    [138, -44],
    [165, -29],
    [141, -13],
    [-145, 15],
    [-161, -11],
    [-178, 20],
  ]) {
    dot(
      c,
      x,
      y,
      19,
      stops(c.createRadialGradient(x - 7, y - 9, 0, x, y, 20), ['#ffab6d', '#ce3231', '#650914']),
    )
    dot(c, x - 7, y - 7, 3, '#fff0c8')
  }
  c.shadowColor = '#39101bc9'
  c.shadowBlur = 20
  c.shadowOffsetY = 14
  c.beginPath()
  for (let i = 0; i <= 180; i++) {
    const a = (i * tau) / 180,
      d = 124 + 3 * Math.cos(7 * a) + 4 * Math.sin(9 * a) + 2 * Math.cos(17 * a)
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d)
  }
  c.fillStyle = grad(-125, 128, '#900c22', '#ed4942', '#a9172b', '#630919')
  c.fill()
  c.shadowColor = 'transparent'
  dot(c, 0, 0, 113, grad(-118, 117, '#fc9471', '#b21a23', '#660619', '#dd352f'))
  dot(c, 0, 0, 104, grad(-100, 103, '#5c071a', '#bc1b29', '#ff7761'))
  dot(
    c,
    0,
    0,
    96,
    stops(c.createRadialGradient(-37, -60, 2, 0, 0, 126), ['#f44938', '#bb1420', '#710417']),
  )
  c.shadowColor = '#570005'
  c.shadowOffsetY = 4
  c.shadowBlur = 3
  crystal(c, 0, 0, 1, grad(-75, 74, '#ffebac', '#ffe09a', '#de9343'))
  c.restore()
  c.resetTransform()
}
export function landscape(canvas, w, h, dpr) {
  canvas.width = w * dpr
  canvas.height = h * dpr
  const c = canvas.getContext('2d'),
    r = random(55)
  c.scale(dpr, dpr)
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
    '#020a20',
    '#091c3b',
    '#133057',
    '#2f5980',
    '#8699ad',
  ])
  c.fillRect(0, 0, w, h)
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 2400; i++) {
    const t = r(),
      x = t * w,
      y = (0.64 - t * 0.42 + (r() + r() + r() - 1.5) * 0.24) * h
    glow(c, x, y, r() * 0.075 * h, 'rgba(74,105,166,' + r() * 0.027 + ')')
  }
  for (let i = 0; i < (w * h) / 420; i++) {
    const x = r() * w,
      y = r() * 0.85 * h,
      f = r()
    dot(c, x, y, 0.2 + f ** 6 * 1.12, 'rgba(215,234,255,' + r() * 0.73 + ')')
    if (f > 0.99) {
      glow(c, x, y, 14, '#a8cdff44')
      star(c, x, y, r() * 6 + 3)
    }
  }
  c.globalCompositeOperation = 'source-over'
  function pine(x, y, H, col) {
    c.fillStyle = col
    c.beginPath()
    c.moveTo(x, y - H)
    for (const side of [-1, 1]) {
      if (side === 1) c.moveTo(x, y - H)
      for (let j = 1; j <= 32; j++) {
        const b = (H * j) / 32,
          off = b * (0.12 + r() * 0.16) * side
        c.lineTo(x + off, y - H + b)
        c.lineTo(x + off * 0.55, y - H + b * 0.94)
      }
      c.lineTo(x, y)
    }
    c.fill()
  }
  for (let l = 0; l < 5; l++) {
    const col = ['#384f6b', '#233e60', '#142c4a', '#0a1e3a', '#041129'][l]
    const base = (x) =>
      h *
      (0.84 +
        l * 0.047 -
        (0.11 + 0.025 * l) * Math.abs(x / w - 0.5) * 2 +
        0.024 * Math.sin((7 * x) / w + l * 4) +
        0.017 * Math.sin((15 * x) / w + l))
    c.fillStyle = col
    for (let x = 0; x <= w; x += 2) {
      const y = base(x)
      c.fillRect(x, y, 3, h)
      if (l > 0) pine(x, y + 4, h * (0.01 + r() * 0.012 * l))
    }
    if (l === 2)
      for (let i = 0; i < 85; i++) {
        const x = r() * w,
          y = base(x) - r() * h * 0.022,
          sz = 0.6 + 1.5 * r()
        if (Math.abs(x - w / 2) < Math.min(w * 0.2, 150)) continue
        glow(c, x, y, sz * 6, '#ff92358a')
        dot(c, x, y, sz, '#ffdc96')
      }
  }
  for (let k = 0; k < 45; k++) {
    const x = (k % 2 ? w : 0) + (k % 2 ? -1 : 1) * r() ** 2 * w * 0.24
    pine(x, h * 1.03, h * (0.09 + r() * 0.37 * (1 - (4 * Math.min(x, w - x)) / w)), '#030e20')
  }
}
