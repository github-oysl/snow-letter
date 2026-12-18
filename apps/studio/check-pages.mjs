import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strFromU8, unzipSync } from 'fflate'

function assets(html) {
  const start = html.indexOf('window.assets=') + 'window.assets='.length
  return JSON.parse(html.slice(start, html.indexOf(';\n', start)))
}

const archive = unzipSync(readFileSync('../../releases/snow-letter-pages.zip'))
const page = strFromU8(archive['index.html'])
const offline = readFileSync('dist/index.html', 'utf8')
const local = assets(offline)
const web = assets(page)
const embedded = JSON.parse(offline.split('id="vision">')[1].split('</script>')[0])
const read = ({ url, integrity }) => {
  const bytes = Buffer.from(archive[url])
  assert.equal(integrity, 'sha256-' + createHash('sha256').update(bytes).digest('base64'))
  return bytes
}

assert.ok(!page.includes('data:font/woff2') && !web.viewer.includes('data:audio/mpeg'))
assert.ok(page.length < 5 * 1024 ** 2)
assert.ok(page.includes("connect-src 'self'"))
assert.ok(offline.includes("connect-src 'none'"))
assert.deepEqual(Object.keys(web.online.vision), Object.keys(embedded))
for (const [key, asset] of Object.entries(web.online.vision))
  assert.ok(read(asset).equals(Buffer.from(embedded[key], 'base64')), key)
for (const [, url] of page.matchAll(/url\((static\/[^)]+\.woff2)\)/g)) assert.ok(archive[url], url)
assert.ok(read(web.online.heif).length > 100000)
const song = 'data:audio/mpeg;base64,' + read(web.online.music).toString('base64')
assert.ok(web.viewer.replace(web.online.music.url, song) === local.viewer)
assert.ok(web.player === local.player && web.worker === local.worker)
assert.ok(Object.values(web.gestures).every((url) => archive[url]))
assert.ok(archive['licenses.txt'] && archive['_headers'])
console.log('Pages release verified against the full offline build')
