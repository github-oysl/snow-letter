import test from 'node:test'
import assert from 'node:assert/strict'
import { lines, storyFor, validate, documentFor } from '../src/model.js'
import { giftsFrom } from '@snow-letter/player/story'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
function draft() {
  return {
    letter: '你好\n\n亲爱的朋友',
    inscription: ' For you ',
    photos: [{ title: '一', text: '海边', src: 'data:image/jpeg;base64,AAA' }],
    gifts: [
      { title: '给你', text: '', src: 'data:image/jpeg;base64,BBB' },
      { title: '', text: '这是礼物', src: '' },
    ],
    snowSeconds: 10,
    secondsPerPhoto: 5,
    demo: false,
  }
}
test('keeps paragraphs, wraps CJK and keeps surrogate pairs', () => {
  assert.deepEqual(lines(' 你好\n\n明天🤍 ', 2), ['你好', '', '明天', '🤍'])
  assert.deepEqual(lines('abcdefghijklmnopqrst'), ['abcdefghijklmnopqrst'])
})
test('only exports display fields, in order', () => {
  const x = draft()
  x.photos.push({ title: '后', text: '山顶', src: 'data:image/jpeg;base64,CCC' })
  const story = storyFor(x)
  assert.deepEqual(
    story.photos.map((p) => p[1]),
    ['一', '后'],
  )
  assert.deepEqual(
    giftsFrom(story).map((g) => g.type),
    ['photo', 'letter'],
  )
  assert.equal(story.inscription, 'For you')
  assert(!('demo' in story))
})
test('blocks empty letters, empty gifts and long text before sharing', () => {
  const x = draft()
  assert.equal(validate(x), undefined)
  assert.equal(validate({ ...x, letter: ' \n ' })[0], 0)
  assert.equal(validate({ ...x, letter: '中'.repeat(141) })[0], 0)
  x.gifts[1].text = ''
  assert.deepEqual(validate(x).slice(0, 2), [2, 1])
})
test('typed content cannot terminate a script element or replace template groups', () => {
  const x = draft()
  x.gifts[0].text = "</script><img src=x> $& $' $$"
  const result = documentFor({ viewer: '<!--CONTENT-->', santa: 'data:', player: '' }, storyFor(x))
  assert(!result.includes('<img'))
  assert.deepEqual(JSON.parse(result.match(/id="story">(.*?)<\/script>/)[1]), storyFor(x))
  assert(!result.includes('vision-pack'))
})
test('offline delivery ZIP matches built studio and contains no remote assets', () => {
  const zip = unzipSync(readFileSync('../../releases/snow-letter-studio.zip'))
  const studio = strFromU8(zip['index.html'])
  assert.equal(studio, readFileSync('dist/index.html', 'utf8'))
  assert(studio.includes("connect-src 'none'"))
  assert(!/<(?:img|link|script) [^>]*(?:href|src)="https?:/.test(studio))
})

test('both editor packages and the exported viewer identify the license and source', () => {
  const source = 'https://github.com/github-oysl/snow-letter'
  for (const suffix of ['', '-lite']) {
    const zip = unzipSync(readFileSync('../../releases/snow-letter-studio' + suffix + '.zip'))
    const notice = strFromU8(zip['licenses.txt'])
    assert.ok(notice.includes(source))
    assert.ok(notice.includes(readFileSync('../../LICENSE', 'utf8')))
    const html = strFromU8(zip['index.html'])
    const start = html.indexOf('window.assets=') + 'window.assets='.length
    const assets = JSON.parse(html.slice(start, html.indexOf(';\n', start)))
    const page = documentFor(assets, { language: 'ko' })
    assert.ok(assets.licenses.includes(source))
    assert.ok(page.includes(source) && page.includes('MPL-2.0'))
    assert.ok(!page.includes('picsum.photos'))
  }
})
