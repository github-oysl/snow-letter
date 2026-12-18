import { assetsDir, templatePath, fontDirectory } from '@snow-letter/player/build'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { detect, names } from '@snow-letter/player/dictionary'
import { guide, sample, applyLanguage } from '../src/templates.js'
import { matchFont, resolveFont } from '@snow-letter/player/typography'
import { lines, validate, storyFor } from '../src/model.js'
import * as editor from '../src/i18n.js'
import * as player from '@snow-letter/player/i18n'

const source = JSON.parse(readFileSync('../../examples/winter/story.json'))
source.letter = source.letter.join('\n')
source.photos = source.photos.map(([src, title, text]) => ({ src, title, text }))
const langs = Object.keys(names)
test('detects Chinese scripts and regions and falls back to English', () => {
  assert.deepEqual(
    ['zh', 'zh-Hant-HK', 'zh-Hans', 'zh-TW', 'zh-MO', 'ko-KR', 'ja-JP', 'en-US', 'fr'].map(detect),
    ['zh-CN', 'zh-TW', 'zh-CN', 'zh-TW', 'zh-TW', 'ko', 'ja', 'en', 'en'],
  )
})
test('all template strings and translations have the correct format', () => {
  for (const [name, ui] of [
    ['studio', editor],
    ['player', player],
  ]) {
    for (const [key, values] of ui.strings) {
      const fields = (s) => s.match(/\{\d+\}/g)?.sort()
      for (const str of values) assert.deepEqual(fields(str), fields(key), key)
    }
    let staticText = readFileSync(
      name === 'player' ? templatePath : 'src/index.html',
      'utf8',
    ).replace(/<title>.*?<\/title>/, '')
    if (name === 'player')
      staticText += readFileSync('../../packages/player/src/hand-debug.js', 'utf8')
        .match(/`<[^`]+`/g)
        .join('')
    for (const m of staticText.matchAll(
      /(?:>|(?:title|placeholder|alt|aria-label)=")([^"<>]*?\p{Script=Han}[^"<>]*)(?=<|")/gu,
    )) {
      assert(ui.strings.has(m[1].trim()), m[1])
    }
  }
})
test('editor language and player language are independent for all 25 pairs', () => {
  for (const a of langs)
    for (const b of langs) {
      editor.setLanguage(a)
      player.setLanguage(b)
      assert.equal(editor.t('写一封信'), editor.strings.get('写一封信')[langs.indexOf(a)])
      assert.equal(player.t('轻触火漆'), player.strings.get('轻触火漆')[langs.indexOf(b)])
      const draft = sample(source, b)
      assert.equal(validate(draft), undefined)
      assert.equal(storyFor(draft).language, b)
      assert.ok(guide[b].includes('index.html'))
    }
})
test('only untouched sample fields change, even after reordering and switching back', () => {
  const d = sample(source, 'en')
  d.letter = 'I made this for you.'
  d.defaults = d.defaults.filter((v) => v !== 'letter')
  d.gifts.reverse()
  d.gifts[1].title = '来年も一緒に'
  d.gifts[1].defaults = ['text']
  d.photos.push({ title: '我的相片', text: '家', src: 'data:image/jpeg;base64,123' })
  d.bodyFont = 'allura'
  for (const lang of langs) {
    applyLanguage(d, lang, source)
    const original = sample(source, lang)
    assert.equal(d.gifts[1].title, '来年も一緒に')
    assert.equal(d.gifts[1].text, original.gifts[0].text)
    assert.equal(d.gifts[0].title, original.gifts[1].title)
    assert.equal(d.letter, 'I made this for you.')
    assert.equal(d.photos.at(-1).title, '我的相片')
    assert.equal(d.bodyFont, 'allura')
  }
})
test('automatic font selection covers all scripts, and manual settings take precedence', () => {
  for (const [text, language, font] of [
    ['For you', 'zh-CN', 'vibes'],
    ['For 小满', 'en', 'wen'],
    ['愛與雪', 'zh-TW', 'wen'],
    ['雪の夜', 'ko', 'klee'],
    ['初雪', 'ja', 'klee'],
    ['첫눈', 'en', 'nanum'],
  ]) {
    assert.equal(matchFont(text, language), font)
    assert.equal(resolveFont('allura', text, language).id, 'allura')
  }
  assert.equal(matchFont('A letter', 'en', true), 'serif')
})
test('line breaks keep English words, Korean words, and emoji sequences together', () => {
  assert.deepEqual(lines('I still remember our first Christmas together.'), [
    'I still remember our',
    'first Christmas together.',
  ])
  assert.deepEqual(lines('가을 우리에게', 4), ['가을', '우리에게'])
  assert.deepEqual(lines('雪👨‍👩‍👧‍👦雪', 2), ['雪👨‍👩‍👧‍👦', '雪'])
  assert.deepEqual(lines('出发吧。明天', 3), ['出发吧。', '明天'])
})
test('light editor has all licenses, no vision model and stays within its size budget', () => {
  const bytes = readFileSync('../../releases/snow-letter-studio-lite.zip')
  assert.ok(bytes.length < 15 * 1024 * 1024)
  const files = unzipSync(bytes)
  const html = strFromU8(files['index.html'])
  assert.ok(html.includes('id="vision"></script>'))
  assert(!html.includes('data:font/woff;'))
  const licenses = strFromU8(files['licenses.txt'])
  for (const font of ['allura', 'klee-one', 'nanum-pen-script']) {
    assert.ok(
      licenses.includes(
        readFileSync(new URL(import.meta.resolve('@fontsource/' + font + '/LICENSE')), 'utf8'),
      ),
    )
  }
  assert.ok(licenses.includes(readFileSync(fontDirectory('lxgw-wenkai-tc') + 'LICENSE', 'utf8')))
  assert.ok(licenses.includes(readFileSync(assetsDir + 'font-license.txt', 'utf8')))
})

test('studio and standalone agree on all five demo letters, photos, and gift captions', async () => {
  const { localizedStory } = await import('../../../examples/locales.js')
  const raw = JSON.parse(readFileSync('../../examples/winter/story.json'))
  for (const language of langs) {
    const site = localizedStory(raw, language)
    const gift = storyFor(sample(source, language))
    for (const key of ['heading', 'inscription', 'language', 'letter', 'photos', 'gifts']) {
      assert.deepEqual(site[key], gift[key], language + ' / ' + key)
    }
  }
})

test('new sample media never overwrites a custom photo or Live Photo in an older draft', async () => {
  const { upgradeSamples } = await import('../src/upgrade-samples.js')
  const draft = sample(source, 'ko')
  draft.photos[1].src = 'data:image/jpeg;base64,AAAA'
  Object.assign(draft.gifts[0], {
    type: 'live',
    poster: 'my cover',
    src: 'data:video/mp4;base64,AAAA',
  })
  draft.photos.reverse()
  const before = structuredClone(draft)
  await upgradeSamples(draft, source)
  assert.deepEqual(draft, before)
})
