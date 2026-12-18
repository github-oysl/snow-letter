import { t } from './i18n.js'
import { names } from '@snow-letter/player/dictionary'
const graphemes =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null
const splitClusters = (text) =>
  graphemes ? Array.from(graphemes.segment(text), (g) => g.segment) : Array.from(text)
export function lines(text, width = 14) {
  const measure = (c) => (/^[\p{Script=Latin}\d\s\x21-\x7e]/u.test(c) ? 0.55 : 1)
  const result = []
  for (const row of text.trim().split('\n')) {
    let line = '',
      size = 0,
      word = []
    function flush() {
      result.push(line.trimEnd())
      line = ''
      size = 0
    }
    function put(token) {
      if (!token.length) return
      const length = token.reduce((sum, c) => sum + measure(c), 0)
      if (
        size &&
        size + length > width &&
        length <= width &&
        !/^[，。、！？；：」』）,.!?]/u.test(token[0])
      )
        flush()
      for (const c of token) {
        if (!size && !c.trim()) continue
        if (size && size + measure(c) > width && length > width) flush()
        line += c
        size += measure(c)
      }
    }
    for (const ch of splitClusters(row)) {
      if (/^[\p{Script=Latin}\p{Script=Hangul}\d’'-]/u.test(ch)) {
        word.push(ch)
        continue
      }
      put(word)
      word = []
      put([ch])
    }
    put(word)
    flush()
  }
  return result
}
export function storyFor(draft) {
  return {
    language: draft.language || 'zh-CN',
    heading: (draft.heading ?? 'Merry Christmas').trim(),
    headingFont: draft.headingFont || 'auto',
    inscriptionFont: draft.inscriptionFont || 'auto',
    bodyFont: draft.bodyFont || 'auto',
    inscription: draft.inscription.trim(),
    letter: lines(draft.letter || '').map((s) => s.trimEnd()),
    snowSeconds: draft.snowSeconds,
    secondsPerPhoto: draft.secondsPerPhoto,
    photos: draft.photos.map((p) => [p.src, p.title, p.text]),
    gifts: draft.gifts.map(({ src, title, text, type, poster }) =>
      src
        ? { type: type || 'photo', src, title, text, ...(poster ? { poster } : {}) }
        : { type: 'letter', title, text },
    ),
  }
}
export function validate(draft) {
  if (!draft.letter.trim()) return [0, 0, t('请先写下信件正文。')]
  if (lines(draft.letter).length > 10) return [0, 0, t('排版超过 10 行，请减少换行或精简内容。')]
  for (const [tab, items] of [
    [1, draft.photos],
    [2, draft.gifts],
  ]) {
    if (!items.length)
      return [tab, 0, tab === 1 ? t('至少保留一张照片。') : t('至少保留一页礼物。')]
    for (const [i, item] of items.entries()) {
      const name = tab === 1 ? t('照片') : t('礼物')
      if (!item.src && !item.text.trim()) return [tab, i, t('请填写第 {0} 页礼物的留言。', i + 1)]
      if (lines(item.text, 18).length > (item.src ? 4 : 10))
        return [tab, i, t('{0} {1} 的文字过长，请减少换行或精简内容。', name, i + 1)]
    }
  }
}
export function documentFor({ viewer, player, santa }, story, vision = '') {
  const json = JSON.stringify(story ?? null).replaceAll('<', '\\u003c')
  const embedded = story
    ? `<script type="application/json" id="story">${json}</script><script type="text/plain" id="santa">${santa}</script>` +
      (vision ? `<script type="application/json" id="vision-pack">${vision}</script>` : '')
    : '<script>window.studioPreview=true</script>'
  return viewer
    .replace(
      'lang="zh-CN"',
      () => 'lang="' + (Object.hasOwn(names, story?.language) ? story.language : 'zh-CN') + '"',
    )
    .replace('<!--CONTENT-->', () => embedded + '<script>' + player + '</script>')
}
