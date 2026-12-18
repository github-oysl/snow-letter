import { guide } from '../src/templates.js'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync, strFromU8 } from 'fflate'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'letter-check-'))
console.log(dir)
const chrome = spawn(
  process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--remote-debugging-pipe',
    '--use-fake-device-for-media-stream=device-count=2',
    '--use-fake-ui-for-media-stream',
    '--enable-unsafe-swiftshader',
    '--user-data-dir=' + dir + '/profile',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] },
)
let sessionId,
  id = 0,
  buf = '',
  pending = new Map()
const errors = [],
  requests = []
chrome.stderr.on('data', (s) => {
  if (/fatal/i.test(s)) console.log(String(s).slice(0, 240))
})
chrome.stdio[4].setEncoding('utf8').on('data', (raw) => {
  const entries = (buf + raw).split('\0')
  buf = entries.pop()
  for (const entry of entries) {
    const m = JSON.parse(entry),
      p = m.params
    if (m.id) {
      pending.get(m.id)(m.result ?? m.error)
      pending.delete(m.id)
    }
    if (m.method === 'Network.requestWillBeSent' && /^https?:/.test(p.request.url))
      requests.push(p.request.url.slice(0, 120))
    if (
      m.method === 'Runtime.exceptionThrown' ||
      (m.method === 'Log.entryAdded' && p.entry.level === 'error') ||
      (m.method === 'Runtime.consoleAPICalled' && p.type === 'error')
    ) {
      // This MediaPipe build routes this one native info line through stderr.
      if ((p.args?.[0]?.value ?? p.entry?.text) === 'INFO: Created TensorFlow Lite XNNPACK delegate for CPU.') continue
      const info = (
        p.exceptionDetails?.exception?.description ||
        p.entry?.text ||
        p.args?.[0]?.description ||
        JSON.stringify(p)
      ).slice(0, 420)
      console.error(info)
      errors.push(info)
    }
  }
})
const send = (method, params = {}) =>
  new Promise((done) => {
    pending.set(++id, done)
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
const run = async (expression) => {
  const r = await send('Runtime.evaluate', {
    expression,
    userGesture: true,
    returnByValue: true,
    awaitPromise: true,
  })
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description)
  return r.result?.value
}
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const until = async (expr) => {
  for (let i = 0; i < 120; i++) {
    if (await run(expr)) return
    await pause(125)
  }
  throw Error('timed out ' + expr)
}
const shot = async (name) => {
  await pause(400)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(dir + '/' + name + '.png', Buffer.from(data, 'base64'))
  console.log(name)
}
const size = (width, height) =>
  send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 500,
  })
const page = pathToFileURL(resolve('dist/index.html')).href
const ready = '!!document.querySelector("iframe")?.contentWindow?.updatePreview'
const input = (id, value) =>
  run(
    `(()=>{let el=document.getElementById("${id}");el.value=${JSON.stringify(value)};el.dispatchEvent(new Event("input"))})()`,
  )
const click = (selector) => run(`document.querySelector('${selector}').click()`)
const setFiles = async (files) => {
  const { root } = await send('DOM.getDocument')
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#files' })
  await send('DOM.setFileInputFiles', { files: files.map((x) => resolve(x)), nodeId })
  await until('!document.querySelector("#editor").inert')
}
const timer = setTimeout(() => {
  chrome.kill()
  process.exit(1)
}, 220000)
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
  for (const api of ['Runtime', 'Page', 'Network', 'Log', 'DOM']) await send(api + '.enable')
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir })
  const change = (id, value) =>
    run(
      `(()=>{const el=document.getElementById("${id}");el.value="${value}";el.dispatchEvent(new Event("change",{bubbles:true}))})()`,
    )
  await send('Network.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0',
    acceptLanguage: 'zh-CN,zh',
  })
  await size(1440, 900)
  await send('Page.navigate', { url: page })
  await pause(1200)
  console.log(await run('document.body?.innerText.slice(0,400)'))
  await until(ready)
  const inner = 'document.querySelector("iframe").contentDocument'
  await until(inner + '.querySelector("main").dataset.scene==="0"')
  const previewTrack = inner + '.getElementById("soundtrack")'
  assert.ok(await run(previewTrack + '.paused'))
  await click('#sound')
  await until(previewTrack + '.currentTime > 0.1')
  await click('#sound')
  await until(previewTrack + '.paused')
  await shot('desktop')
  await click('#intro')
  await until('document.querySelectorAll("#content img").length===8 && [...document.querySelectorAll("#content img")].every(i=>i.naturalWidth)')
  await shot('guide')
  await click('#close')
  for (const [editor, lang] of [
    ['en', 'ja'],
    ['ja', 'en'],
    ['ko', 'zh-TW'],
    ['zh-TW', 'ko'],
    ['zh-CN', 'zh-CN'],
  ]) {
    await change('uiLang', editor)
    await change('giftLang', lang)
    await until(inner + '.documentElement.lang==="' + lang + '"')
    assert.equal(await run('document.documentElement.lang'), editor)
    console.log(
      editor,
      lang,
      await run(
        `[document.querySelector("h1").textContent,${inner}.getElementById("act").textContent,document.querySelector("#inscription").value,document.querySelector("#headingFont").options[0].textContent]`,
      ),
    )
    if (lang !== 'zh-CN') await shot('preview-' + lang)
    await size(375, 812)
    await pause(220)
    const widths = await run(
      '[document.documentElement.scrollWidth,document.querySelector(".bar").scrollWidth,document.querySelector(".switcher").offsetWidth]',
    )
    assert.ok(
      widths.every((w) => w <= 375),
      'Mobile overflow ' + editor + ' ' + widths,
    )
    if (lang === 'ja' || lang === 'en') await shot('mobile-' + lang)
    await size(1440, 900)
  }
  await input('inscription', 'For 小满')
  await change('inscriptionFont', 'wen')
  await change('headingFont', 'allura')
  await input('heading', 'Merry Christmas')
  await pause(500)
  await shot('mixed')
  await change('giftLang', 'en')
  assert.equal(await run('document.querySelector("#inscription").value'), 'For 小满')
  await change('giftLang', 'zh-CN')
  await change('inscriptionFont', 'auto')
  await change('headingFont', 'auto')
  await size(390, 844)
  await shot('mobile')
  await size(1280, 760)
  const scene = (s) =>
    until(
      `document.querySelector("iframe").contentDocument.querySelector("main").dataset.scene==="${s}"`,
    )
  await input('inscription', 'Only You')
  await input('body', '第一行\n雪落时见你\n</script><b>原样显示</b>')
  await scene(1)
  await shot('letter')
  await click('[data-scene="2"]')
  await scene(2)
  await shot('tree')
  await click('[data-tab="1"]')
  await click('#add')
  await setFiles(['../../examples/winter/photos/summit.jpg', '../../examples/winter/photos/bloom.jpg'])
  await until('document.querySelectorAll("#list button").length===2')
  await input('title', '山野之间')
  await input('text', '温暖的冬日')
  await click('#right')
  await scene(3)
  await shot('album')
  await click('[data-tab="2"]')
  await click('#replace')
  await setFiles(['../../examples/winter/photos/lane.jpg'])
  await input('title', '看星星')
  await input('text', '再一起去看流星')
  await scene(6)
  await shot('gift')
  await click('#list button:nth-child(2)')
  await input('title', '你的礼物')
  await input('text', '夜里落了一场雪\n明天一起去看看吧')
  await pause(700)
  await shot('message')
  await until('document.querySelector("#save").innerText.includes("已保存")')
  await send('Page.reload')
  await pause(800)
  await until(ready)
  assert.equal(await run('document.querySelector("#inscription").value'), 'Only You')
  await click('#coffee')
  await shot('coffee')
  await click('#close')
  await click('#github')
  await click('#close')
  await change('giftLang', 'en')
  await click('#export')
  await click('#confirm')
  const small = join(dir, 'Snow Letter.zip')
  for (let i = 0; i < 160 && !existsSync(small); i++) await pause(125)
  const bytes = readFileSync(small),
    lightweight = unzipSync(bytes)
  const mini = strFromU8(lightweight['index.html'])
  console.log('compact ZIP', bytes.length)
  assert(!mini.includes('id="vision-pack"'))
  assert(!mini.includes('data:font/woff2'))
  assert(mini.includes('lang="en"'))
  assert(strFromU8(lightweight['README.txt']).includes('Unzip'))
  writeFileSync(join(dir, 'en.html'), mini)
  await change('giftLang', 'zh-CN')
  await click('#export')
  await click('#includeVision')
  await click('#confirm')
  const zip = join(dir, '雪落成信.zip')
  for (let i = 0; i < 160 && !existsSync(zip); i++) await pause(125)
  const files = unzipSync(readFileSync(zip))
  const html = strFromU8(files['index.html'])
  assert.ok(strFromU8(files['README.txt']).includes('摄像头设置'))
  assert.ok(html.includes('pose.task'))
  const story = JSON.parse(html.match(/id="story">([\s\S]*?)<\/script>/)[1])
  assert.equal(story.photos.length, 2)
  assert.equal(story.photos[1][1], '山野之间')
  assert.ok(story.letter.join('').includes('</script>'))
  assert.equal(story.gifts[1].title, '你的礼物')
  assert.equal(story.gifts[0].text, '再一起去看流星')
  assert(!html.includes('请我喝咖啡'))
  assert(!html.includes('你说，冬天要是下雪就好了。'))
  console.log('ZIP', Object.keys(files), html.length)
  writeFileSync(join(dir, 'index.html'), html)
  await click('#reset')
  await click('#content button')
  await until('document.querySelector("#inscription").value==="致最爱的你"')
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  await send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  await send('Page.navigate', { url: pathToFileURL(join(dir, 'index.html')).href })
  await until('document.querySelector("main")?.dataset.scene==="0"')
  await shot('result')
  // Hiding controls must not advance the story or require fullscreen.
  await click('#hints')
  await until('getComputedStyle(act).visibility==="hidden"')
  assert.equal(await run('hints.title'), '显示提示')
  assert.equal(await run('stage.dataset.scene'), '0')
  assert.equal(await run('document.fullscreenElement'), null)
  await click('#hints')
  await until('getComputedStyle(act).visibility==="visible"')
  await click('#act')
  await until('document.querySelector("main")?.dataset.scene==="1"')
  await until('soundtrack.currentTime > 0.1')
  assert.ok(await run('soundtrack.loop && soundtrack.duration > 145 && soundtrack.duration < 146'))
  await shot('result-letter')
  console.log('WebGL', await run('!document.documentElement.classList.contains("simple-mode")'))
  await click('#more')
  await click('#camera')
  await pause(4000)
  console.log(
    'camera',
    await run(
      '[document.querySelector("#camera").getAttribute("aria-pressed"),document.querySelector("#notice").textContent]',
    ),
  )
  assert.equal(await run('document.querySelector("#camera").getAttribute("aria-pressed")'), 'true')
  const activeCamera =
    'document.querySelector("#camPanel").dataset.state==="ready" && !!document.querySelector("#video").srcObject'
  await until(activeCamera)
  await until('!touchRing.hidden && !stardust.hidden')
  const targetY = await run('touchRing.style.top')
  await click('#hints')
  assert.equal(await run('getComputedStyle(touchRing, "::before").content'), 'none')
  assert.equal(await run('getComputedStyle(gestureCue).visibility'), 'hidden')
  assert.equal(await run('notice.textContent'), '')
  await pause(300)
  assert.equal(await run('touchRing.style.top'), targetY)
  assert.equal(await run('stardust.hidden'), false)
  await click('#hints')
  assert.ok(await run('notice.textContent.includes("雪花")'))
  await click('#more')
  await click('#camSettings')
  await until('document.querySelector("#camDevice").options.length>=3')
  const track = 'document.querySelector("#video").srcObject.getVideoTracks()[0]'
  const id2 = await run('document.querySelector("#camDevice").options[2].value')
  await run('window.oldCamera=' + track + ';void 0')
  await change('camDevice', id2)
  await until(activeCamera)
  assert.equal(await run('oldCamera.readyState'), 'ended')
  assert.equal(await run(track + '.getSettings().deviceId'), id2)
  await change('camResolution', '1080')
  await until(activeCamera)
  await until('document.querySelector("#camActual").textContent.includes("×")')
  console.log('HD', await run('document.querySelector("#camActual").textContent'))
  await click('#camFar')
  await until(activeCamera)
  await until('document.querySelector("#camState").textContent.includes("肩膀")')
  assert.equal(await run('document.querySelector("#camPanel").dataset.inference'), 'worker')
  assert.ok(await run('camGuide.innerText.includes("展开") && !camGuide.innerText.includes("星光")'))
  await shot('cam-distance')
  await size(375, 667)
  await shot('cam-mobile')
  assert.equal(
    await run(
      'document.querySelector("#camPanel").scrollWidth<=document.querySelector("#camPanel").clientWidth',
    ),
    true,
  )
  await click('#camMirror')
  assert.equal(await run('document.querySelector("#video").style.transform'), 'none')
  assert.equal(await run('document.querySelector("#video").videoHeight'), 1080)
  await click('#camDone')
  await size(1440, 900)
  assert.equal(await run('document.querySelector("main").dataset.scene'), '1')
  await until('touchRing.hidden && handLights.childElementCount === 0 && stage.classList.contains("distance")')
  await run('window.preSleep=' + track + ';void 0')
  await click('#more')
  await click('#standby')
  await until('sleepScreen.open && !video.srcObject')
  assert.equal(await run('soundtrack.paused'), true)
  const pausedAt = await run('soundtrack.currentTime')
  assert.equal(await run('preSleep.readyState'), 'ended')
  await click('#wake')
  await until(activeCamera)
  await until('!sleepScreen.open && stage.dataset.scene==="1"')
  await until('!soundtrack.paused && soundtrack.currentTime > ' + pausedAt)
  // Use the live gesture input for both passes. A manual stop must not
  // stop that input. An interrupted take must leave earlier videos intact.
  await click('#more')
  await click('#recMenu')
  await click('#recInset')
  await click('#recStart')
  await until('!document.querySelector("#recStop").hidden')
  await click('#hints')
  assert.equal(await run('getComputedStyle(recStop).visibility'), 'visible')
  await pause(2200)
  assert.equal(await run('document.querySelector("#camSettings").disabled'), true)
  assert.equal(await run('document.querySelector("#standby").disabled'), true)
  assert.equal(await run(track + '.readyState'), 'live')
  await click('#recStop')
  await until('document.querySelectorAll("#recFiles a").length===2')
  assert.equal(await run(track + '.readyState'), 'live')
  await shot('recordings')
  for (const kind of ['camera', 'animation']) {
    const a = 'document.querySelector("#recFiles a[data-kind=' + kind + ']")'
    const filename = await run(a + '.download')
    await run(a + '.click()')
    for (let n = 0; n < 80 && !existsSync(join(dir, filename)); n++) await pause(125)
    assert.ok(readFileSync(join(dir, filename)).length > 1024)
    const size = await run(`new Promise((resolve,reject)=>{
      const el=document.createElement('video')
      el.muted=true
      el.onloadeddata=()=>resolve([el.videoWidth,el.videoHeight])
      el.onerror=()=>reject(new Error('Cannot decode '+el.error.message))
      el.src=${a}.href
    })`)
    assert.deepEqual(size, kind === 'camera' ? [1920, 1080] : [1440, 900])
    console.log('decoded', filename, size)
  }
  await click('#recInset')
  await click('#recStart')
  await until('!document.querySelector("#recStop").hidden')
  await pause(1700)
  await run(track + '.dispatchEvent(new Event("ended"))')
  await until('document.querySelectorAll("#recFiles a").length===4')
  assert.equal(await run('document.querySelector("#video").srcObject'), null)
  assert.ok(await run('document.querySelector("#recStop").hidden'))
  await run(
    'document.querySelectorAll("#recFiles a").forEach(a=>a.removeAttribute("data-unsaved"))',
  )
  await click('#recClose')
  await click('#more')
  await click('#camSettings')
  await click('#camPower')
  await until(activeCamera)
  await run(track + '.dispatchEvent(new Event("ended"))')
  assert.ok(await run('document.querySelector("#camState").textContent.includes("断开")'))
  assert.equal(await run('document.querySelector("#video").srcObject'), null)
  await click('#camDone')
  assert.ok(await run('notice.textContent.includes("断开")'))
  await click('#hints')
  const waitScene = (n) => until('document.querySelector("main").dataset.scene==="' + n + '"')
  await click('#act')
  await waitScene(2)
  await click('#act')
  await waitScene(3)
  await until('document.querySelector("#caption strong").textContent==="山野之间"')
  await waitScene('santa')
  await waitScene(5)
  await click('#act')
  await waitScene(6)
  assert.equal(await run('document.querySelector("#caption span").textContent'), '再一起去看流星')
  await shot('result-gift')
  await click('#act')
  await until(
    'document.querySelector("#message").textContent.includes("明天一起去看看吧") && !document.querySelector("#act").disabled',
  )
  await shot('result-message')
  await click('#act')
  await waitScene(0)
  await send('Page.navigate', { url: pathToFileURL(join(dir, 'en.html')).href })
  await until('document.querySelector("#act")?.textContent==="Tap the seal"')
  assert.equal(await run('hints.title'), 'Hide hints')
  await click('#hints')
  assert.equal(await run('hints.title'), 'Show hints')
  await click('#hints')
  await click('#more')
  await shot('result-en')
  assert.equal(await run('document.querySelector("#camera").hidden'), true)
  assert.equal(await run('document.querySelector("#camSettings").hidden'), true)
  assert.equal(await run('document.querySelector("#recMenu").hidden'), true)
  // Exercise the second distribution independently, with network access disabled.
  await size(1280, 840)
  await send('Page.navigate', { url: pathToFileURL(resolve('dist/index-lite.html')).href })
  await pause(900)
  await until(ready)
  await change('uiLang', 'ko')
  await input('inscription', 'To 小满')
  await change('inscriptionFont', 'wen')
  await change('giftLang', 'ja')
  await until(`${inner}.documentElement.lang==='ja'`)
  await pause(650)
  await send('Page.reload')
  await pause(900)
  await until(ready)
  assert.deepEqual(
    await run(
      '[document.documentElement.lang,document.getElementById("giftLang").value,document.getElementById("inscriptionFont").value,document.getElementById("inscription").value]',
    ),
    ['ko', 'ja', 'wen', 'To 小满'],
  )
  await click('#reset')
  await click('#content button')
  await until('document.getElementById("inscription").value==="大切なあなたへ"')
  const gifts = {
    'zh-CN': ['雪落成信', '轻触火漆'],
    'zh-TW': ['雪落成信', '輕觸火漆'],
    en: ['Snow Letter', 'Tap the seal'],
    ja: ['雪の手紙', '封蝋をタップ'],
    ko: ['눈꽃 편지', '봉인을 눌러 열기'],
  }
  for (const [lang, [basename]] of Object.entries(gifts)) {
    await change('giftLang', lang)
    await until(`${inner}.documentElement.lang==='${lang}'`)
    await click('#export')
    assert.equal(await run('document.getElementById("includeVision").parentElement.hidden'), true)
    const folder = mkdtempSync(join(dir, lang + '-'))
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folder })
    await click('#confirm')
    const path = join(folder, basename + '.zip')
    for (let i = 0; i < 160 && !existsSync(path); i++) await pause(125)
    const bytes = readFileSync(path),
      z = unzipSync(bytes)
    const html = strFromU8(z['index.html'])
    assert.equal(strFromU8(z['README.txt']), guide[lang])
    assert(!html.includes('data:font/woff2'))
    assert.ok(bytes.length < 5 * 1024 * 1024)
    const data = JSON.parse(html.match(/id="story">([\s\S]*?)<\/script>/)[1])
    assert.equal(data.language, lang)
    console.log(lang, 'default ZIP', bytes.length, 'art bytes', JSON.stringify(data.art).length)
    writeFileSync(join(dir, lang + '.html'), html)
  }
  for (const [lang, [, action]] of Object.entries(gifts)) {
    await send('Page.navigate', { url: pathToFileURL(join(dir, lang + '.html')).href })
    await until('document.getElementById("act")?.textContent==="' + action + '"')
    assert.equal(await run('document.documentElement.lang'), lang)
    await shot('offline-' + lang)
    await click('#act')
    await waitScene(1)
    await shot('letter-' + lang)
  }
  console.log('HTTP requests', requests, 'errors', errors.length)
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
} finally {
  clearTimeout(timer)
  chrome.stdio[3].end(JSON.stringify({ id: ++id, method: 'Browser.close' }) + '\0')
  chrome.stdio[4].destroy()
  chrome.stderr.destroy()
  chrome.unref()
}
