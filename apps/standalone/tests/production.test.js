import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { giftsFrom } from '@snow-letter/player/story'
import { assetsDir, playerPage } from '@snow-letter/player/build'
import { relative, join } from 'node:path'

test('photo references match the bundled album', () => {
  const { photos, letter } = JSON.parse(readFileSync('dist/story.json'))
  assert.ok(photos.length && letter.join('').trim())
  for (const [id, title] of photos) {
    assert.ok(title)
    const image = readFileSync('dist/photos/' + id + '.jpg')
    assert.equal(image.readUInt16BE(0), 0xffd8)
  }
})

test('the standalone story references its own gift files', () => {
  const gifts = giftsFrom(JSON.parse(readFileSync('dist/story.json')))
  assert.ok(gifts.length)
  for (const gift of gifts) if (gift.type === 'photo') assert.ok(existsSync('dist/' + gift.src))
})

test('the built site includes the shared player and its unmodified assets', () => {
  const page = readFileSync('dist/index.html', 'utf8')
  const layout = playerPage().match(/<main[\s\S]*?<\/main>/)[0]
  assert.ok(page.includes(layout))
  assert.ok(page.includes('src="./snow-letter.mp3"'))
  assert.ok(!page.includes('<!--CONTENT-->'))
  for (const file of readdirSync(assetsDir, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name)
    const dest = join('dist', relative(assetsDir, path))
    assert.ok(readFileSync(path).equals(readFileSync(dest)), file.name)
  }
})
