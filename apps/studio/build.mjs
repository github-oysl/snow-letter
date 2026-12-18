import { fileURLToPath } from 'node:url'
import { assetsDir, fontDirectory, playerPage, visionWorker } from '@snow-letter/player/build'
import { build } from 'esbuild'
import { readFileSync as read, mkdirSync, writeFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import config from './src/config.js'

const file = (p) => read(p, 'utf8')
const data = (p, t) => 'data:' + t + ';base64,' + read(p).toString('base64')
const json = (x) => JSON.stringify(x).replaceAll('<', '\\u003c')
const bundle = async (entry) =>
  (
    await build({
      entryPoints: [entry],
      write: false,
      format: 'iife',
      bundle: true,
      minify: true,
      target: ['es2020'],
      legalComments: 'none',
    })
  ).outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const fontPackages = ['lxgw-wenkai-tc', 'klee-one', 'nanum-pen-script', 'allura']
const packagePath = (name) =>
  ['lxgw-wenkai-tc', 'great-vibes'].includes(name)
    ? fontDirectory(name)
    : fileURLToPath(new URL('.', import.meta.resolve('@fontsource/' + name + '/package.json')))
const webfonts = fontPackages
  .map((name) => {
    const dir = packagePath(name)
    return file(dir + '400.css').replace(
      /src:.*?url\(([^)]+\.woff2)\).*?;/g,
      (_, path) => 'src:url(' + data(dir + path, 'font/woff2') + ') format("woff2");',
    )
  })
  .join('\n')
if (webfonts.includes('url(./')) throw Error('A webfont URL was not inlined')
const font =
  webfonts +
  `@font-face{font-family:"Great Vibes";src:url(${data(packagePath('great-vibes') + 'files/great-vibes-latin-400-normal.woff2', 'font/woff2')}) format("woff2")}`
// Use the editor's sample content only. The standalone app may contain private photos.
const viewer = playerPage({
  policy: file('src/offline-policy.html'),
  soundtrack: data(assetsDir + 'snow-letter.mp3', 'audio/mpeg'),
})
if (!viewer.includes('Content-Security-Policy')) throw Error('Missing offline policy')
const visionDir = assetsDir + 'vision/'
const binary = { 'detect.js': gzipSync(await visionWorker()).toString('base64') }
for (const name of readdirSync(visionDir).filter((n) => /\.(wasm|js|task)$/.test(n))) {
  binary[name] = gzipSync(read(visionDir + name), { level: 6 }).toString('base64')
}
const example = '../../examples/winter/'
const sample = JSON.parse(file(example + 'story.json'))
sample.letter = sample.letter.join('\n')
sample.photos = sample.photos.map(([id, title, text]) => ({
  src: data(example + 'photos/' + id + '.jpg', 'image/jpeg'),
  title,
  text,
}))
sample.gifts = sample.gifts.map((g) => ({
  ...g,
  src: g.src ? data(example + g.src, 'image/jpeg') : '',
}))
if (config.ifdian && !/^https:\/\/ifdian\.net\/a\/[\w-]+\/?$/.test(config.ifdian))
  throw new Error('请填写爱发电公开主页地址，例如 https://ifdian.net/a/username')
const studioGuide =
  file('使用说明.txt').trimEnd() +
  '\n' +
  (config.ifdian
    ? '\n爱发电 · 支持作者 / Support the creator on Afdian\n' + config.ifdian + '\n'
    : '')
for (const k of ['wechat', 'alipay']) {
  if (!config[k]) continue
  const ext = config[k].split('.').pop().toLowerCase()
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) throw new Error('请提供本地二维码图片')
  config[k] = data(config[k], 'image/' + (ext === 'jpg' ? 'jpeg' : ext))
}
for (const p of config.projects)
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(p.url))
    throw new Error('请检查 GitHub 项目地址')
const licenses = [
  '../../NOTICE',
  '../../LICENSE',
  'assets/credits.txt',
  assetsDir + 'three-license.txt',
  assetsDir + 'font-license.txt',
  ...fontPackages.map((n) => packagePath(n) + 'LICENSE'),
  visionDir + 'Apache-2.0.txt',
  new URL('../LICENSE', import.meta.resolve('fflate')),
]
  .map(file)
  .join('\n\n')
const heifDir = new URL('./libheif-wasm/', import.meta.resolve('libheif-js'))
const heifWorker = file(new URL('libheif-bundle.js', heifDir)) + '\n' + file('src/heif-worker.js')
const resources = {
  gestures: Object.fromEntries(
    ['open', 'turn', 'touch', 'down', 'seal', 'gift', 'album', 'tree'].map((name) => [
      name,
      data('../../docs/gestures/' + name + '.webp', 'image/webp'),
    ]),
  ),
  viewer,
  player: await bundle('src/player-entry.js'),
  santa: data(assetsDir + 'santa.webp', 'image/webp'),
  licenses,
  config,
  sample,
  worker: await bundle('src/pack.js'),
}
const app = await bundle('src/app.js')
const template = (css, assets) =>
  file('src/index.html')
    .replace('/*CSS*/', () => css + file('src/style.css'))
    .replace('<!--STAMP-->', () => file('src/stamp.svg'))
    .replace(
      '<!--APP-->',
      () =>
        `<script type="application/json" id="vision"><!--MODEL--></script><script>window.assets=${json(assets)};\n${app}</script>`,
    )
mkdirSync('dist', { recursive: true })
const studioLicenses =
  licenses +
  '\n\nlibheif-js 1.23.7, LGPL-3.0, https://github.com/catdad-experiments/libheif-js and https://github.com/strukturag/libheif\n' +
  file(new URL('LICENSE', heifDir))
writeFileSync('dist/licenses.txt', studioLicenses)
if (process.argv.includes('--pages')) {
  const { buildPages } = await import('./pages.mjs')
  buildPages({ resources, font, binary, heifWorker, template, licenses: studioLicenses })
}
const offline = template(font, resources)
writeFileSync('dist/README.txt', studioGuide)
for (const lite of [true, false]) {
  const html = offline
    .replace('<!--MODEL-->', () => (lite ? '' : json(binary)))
    .replace('<!--HEIF-->', () => (lite ? '' : heifWorker.replace(/<\/script/gi, '<\\/script')))
  const suffix = lite ? '-lite' : ''
  writeFileSync('dist/index' + suffix + '.html', html)
}
