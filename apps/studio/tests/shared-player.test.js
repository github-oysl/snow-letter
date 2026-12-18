import { templatePath, assetsDir } from '@snow-letter/player/build'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { giftsFrom } from '@snow-letter/player/story'
import { documentFor } from '../src/model.js'

const template = readFileSync(templatePath, 'utf8')
const stage = template.slice(template.indexOf('<body>'), template.indexOf('<!--CONTENT-->')).trim()
const sheets = Array.from(template.matchAll(/href="(\/src\/[^"]+\.css)"/g), ([, src]) => src)

for (const file of ['index.html', 'index-lite.html']) {
  test(
    file + ' embeds the shared player layout, styles and rider in both preview and export',
    () => {
      const html = readFileSync('dist/' + file, 'utf8')
      const start = html.indexOf('window.assets=') + 'window.assets='.length
      const assets = JSON.parse(html.slice(start, html.indexOf(';\n', start)))
      assert.ok(sheets.length && stage.includes('id="stage"'))
      for (const src of sheets)
        assert.ok(
          assets.viewer.includes(readFileSync(join(dirname(templatePath), src), 'utf8')),
          src,
        )
      assert.ok(
        assets.santa === 'data:image/webp;base64,' + readFileSync(assetsDir + 'santa.webp', 'base64'),
      )
      const song = 'data:audio/mpeg;base64,' + readFileSync(assetsDir + 'snow-letter.mp3', 'base64')
      for (const story of [null, assets.sample]) {
        const page = documentFor(assets, story)
        assert.ok(page.includes(stage))
        assert.ok(page.includes(song) && page.indexOf(song) === page.lastIndexOf(song))
        assert.ok(!page.includes('./snow-letter.mp3'))
        assert.ok(page.includes('Content-Security-Policy'))
        assert.ok(!page.includes('src="/src/'))
      }
      for (const gift of giftsFrom(assets.sample))
        if (gift.type === 'photo') assert.match(gift.src.slice(0, 24), /^data:image\/jpeg;base64,/)
    },
  )
}
