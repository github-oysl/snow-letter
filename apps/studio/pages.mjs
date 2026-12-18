// Cloudflare Pages receives only these public, prebuilt files. The offline ZIPs
// keep their original content policy and never depend on this deployment.
import { createHash } from 'node:crypto'
import { assetsDir } from '@snow-letter/player/build'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'

export function buildPages({ resources, font, binary, heifWorker, template, licenses }) {
  const files = {}
  function emit(name, input) {
    const bytes = Buffer.from(input)
    const digest = createHash('sha256').update(bytes).digest()
    const url = 'static/' + digest.toString('hex').slice(0, 20) + '-' + name
    files[url] = bytes
    return { url, integrity: 'sha256-' + digest.toString('base64') }
  }
  const decode = (src) => Buffer.from(src.slice(src.indexOf(',') + 1), 'base64')
  // Preserve the font packages' unicode-range rules. Browsers select the
  // subsets needed for the current language and the user's own letter.
  const css = font.replace(
    /data:font\/woff2;base64,[\w+/=]+/g,
    (src) => emit('font.woff2', decode(src)).url,
  )
  const gestures = Object.fromEntries(
    Object.entries(resources.gestures).map(([key, src]) => [
      key,
      emit(key + '.webp', decode(src)).url,
    ]),
  )
  const vision = Object.fromEntries(
    Object.entries(binary).map(([key, base64]) => [
      key,
      emit(key + '.bin', Buffer.from(base64, 'base64')),
    ]),
  )
  const music = emit('snow-letter.mp3', readFileSync(assetsDir + 'snow-letter.mp3'))
  const online = { vision, music, heif: emit('heif.js', heifWorker) }
  const viewer = resources.viewer.replace(/data:audio\/mpeg;base64,[\w+/=]+/, music.url)
  const page = template(css, { ...resources, online, gestures, viewer })
    .replace('font-src data:', "font-src 'self' data:")
    .replace('img-src data:', "img-src 'self' data:")
    .replace('media-src data:', "media-src 'self' data:")
    .replace("connect-src 'none'", "connect-src 'self'")
    .replace('<!--MODEL-->', '')
    .replace('<!--HEIF-->', '')
  files['index.html'] = Buffer.from(page)
  files['licenses.txt'] = Buffer.from(licenses)
  files['404.html'] = Buffer.from('<!doctype html><title>404</title><a href="/">Snow Letter</a>')
  files['_headers'] = Buffer.from(
    '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=()\n/static/*\n  Cache-Control: public, max-age=31536000, immutable\n',
  )
  const size = Object.values(files).map((b) => b.length)
  if (size.length > 1000 || Math.max(...size) > 25 * 1024 ** 2)
    throw Error('Pages Direct Upload limit exceeded')
  const dir = '../../releases'
  mkdirSync(dir, { recursive: true })
  writeFileSync(dir + '/snow-letter-pages.zip', zipSync(files, { level: 3 }))
  console.log(
    'Pages files:',
    size.length,
    'largest:',
    Math.max(...size),
    'HTML:',
    files['index.html'].length,
  )
}
