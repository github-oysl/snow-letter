import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import config from '../src/config.js'
import { documentFor } from '../src/model.js'
import { guide } from '../src/templates.js'
import { strings } from '../src/i18n.js'
import { names } from '@snow-letter/player/dictionary'

test('the support action and its privacy note are localized', () => {
  for (const key of ['在爱发电支持作者', '将在新标签页打开，不会发送你的信件和照片。']) {
    assert.equal(strings.get(key).length, Object.keys(names).length)
  }
})

for (const suffix of ['', '-lite']) {
  test('only the editor and studio README carry the public support link ' + suffix, () => {
    const zip = unzipSync(readFileSync('../../releases/snow-letter-studio' + suffix + '.zip'))
    const html = strFromU8(zip['index.html'])
    const readme = strFromU8(zip['README.txt'])
    assert(!html.includes('ifdian.net/dashboard'))
    assert(!readme.includes('ifdian.net/dashboard'))
    if (config.ifdian) {
      assert.match(config.ifdian, /^https:\/\/ifdian\.net\/a\/[\w-]+\/?$/)
      assert(readme.includes(config.ifdian))
      assert(html.includes(config.ifdian))
    } else {
      assert(!readme.includes('ifdian.net/'))
    }
    const start = html.indexOf('window.assets=')
    assert(start >= 0)
    const assets = JSON.parse(html.slice(start + 'window.assets='.length, html.indexOf(';\n', start)))
    assert.equal(assets.config.ifdian, config.ifdian)
    const gift = documentFor(assets, { language: 'zh-CN' })
    for (const text of [gift, ...Object.values(guide)]) assert(!text.includes('ifdian.net/'))
  })
}
