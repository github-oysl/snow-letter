export const fonts = {
  auto: '智能匹配',
  vibes: 'Great Vibes',
  allura: 'Allura',
  wen: '霞鹜文楷',
  klee: 'Klee One',
  nanum: 'Nanum Pen Script',
  serif: '经典衬线',
}
const families = {
  vibes: '"Great Vibes"',
  allura: '"Allura"',
  wen: '"LXGW WenKai TC"',
  klee: '"Klee One"',
  nanum: '"Nanum Pen Script"',
  serif: '"Songti SC","Songti TC","Yu Mincho","Batang",serif',
}
export function matchFont(value, lang, body = false) {
  if (/[\p{Script=Hangul}]/u.test(value)) return 'nanum'
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value)) return 'klee'
  if (/\p{Script=Han}/u.test(value)) return lang === 'ja' ? 'klee' : 'wen'
  if (body) return 'serif'
  return /[^\u0000-\u00ff\u2000-\u206f]/u.test(value) ? 'allura' : 'vibes'
}
export function resolveFont(mode, text, lang, body = false) {
  const best = matchFont(text, lang, body)
  const id = mode !== 'auto' && Object.hasOwn(families, mode) ? mode : best
  const stack =
    [...new Set([id, best, 'wen', 'klee', 'nanum'])].map((key) => families[key]).join(',') + ',serif'
  return { id, stack, script: ['allura', 'vibes'].includes(id) }
}
function sheet(width, height) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c.getContext('2d')
}
// Use the actual ink bounds for centering, including calligraphic overhangs.
function write(c, font, text, size, x, y, width, height) {
  if (!text.trim()) return
  c.font = size + 'px ' + font.stack
  const m = c.measureText(text)
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  const scale = Math.min(1, width / (w || 1), height / (h || 1))
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.fillText(
    text,
    (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
    (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
  )
  c.restore()
}
export function drawText(key, rows, font) {
  if (key === 'body') {
    const c = sheet(1440, 1800)
    const spacing = Math.min(102, 645 / (rows.length - 0.2))
    for (const [i, line] of rows.entries()) {
      write(
        c,
        font,
        line,
        Math.min(font.script || font.id === 'nanum' ? 109 : 88, spacing * 1.27),
        720,
        900 + 2 * spacing * (i - (rows.length - 1) / 2),
        1250,
        spacing * 1.5,
      )
    }
    return c.canvas
  }
  const heading = key === 'heading'
  const c = heading ? sheet(1800, 344) : sheet(396, 132)
  c.fillStyle = heading ? '#ffe8b7' : '#895125'
  const size = heading
    ? font.script
      ? 248
      : font.id === 'nanum'
        ? 216
        : 178
    : font.script
      ? 94
      : font.id === 'nanum'
        ? 90
        : 72
  write(
    c,
    font,
    rows[0],
    size,
    c.canvas.width / 2,
    c.canvas.height / 2,
    c.canvas.width - 12,
    c.canvas.height - 12,
  )
  return c.canvas
}
const cache = new Map()
export function artwork(story) {
  return Promise.all(
    ['heading', 'inscription', 'body'].map((key) => {
      const rows = key === 'body' ? story.letter : [story[key]]
      const text = rows.join('')
      const font = resolveFont(story[key + 'Font'], text, story.language, key === 'body')
      const token = JSON.stringify([rows, font.stack])
      if (cache.get(key)?.token !== token) {
        const result = (async () => {
          await document.fonts.load('88px ' + font.stack, text || ' ')
          return [key, drawText(key, rows, font)]
        })()
        cache.set(key, { token, result })
      }
      return cache.get(key).result
    }),
  ).then(Object.fromEntries)
}
