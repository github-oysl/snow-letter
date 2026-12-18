import { offlineResources } from './online.js'
import { upgradeSamples } from './upgrade-samples.js'
import { giftGroups, giftFile } from './gift-files.js'
import { t, setLanguage } from './i18n.js'
import { icon } from './icons.js'
import { lines, storyFor, validate, documentFor } from './model.js'
import { openStore, jpeg } from './local.js'
const $ = (id) => document.getElementById(id)
const { assets } = window
const hasVision = Boolean(assets.online?.vision || $('vision').textContent)
import { names, detect } from '@snow-letter/player/dictionary'
import {
  sample as makeSample,
  applyLanguage,
  presets,
  guide,
  cameraGuide,
  headings,
} from './templates.js'
import { fonts, resolveFont, artwork } from '@snow-letter/player/typography'
let editorLang = detect(navigator.language)
try {
  const saved = localStorage.getItem('snow-studio-language')
  if (Object.hasOwn(names, saved)) editorLang = saved
} catch {}
setLanguage(editorLang)
const sample = (lang = editorLang) => makeSample(assets.sample, lang)
let draft = sample(),
  tab = 0,
  scene = 0,
  selected = [0, 0, 0],
  store,
  pending,
  noticeTimer,
  saveTimer
let imageRevision = 1,
  savedRevision = 0,
  revision = 0,
  loading = false,
  packing = false
const items = () => (tab === 1 ? draft.photos : draft.gifts)
const current = () => items()[selected[tab]]
const press = (el, active) => el.setAttribute('aria-pressed', String(active))
function tell(text, delay = 3600) {
  clearTimeout(noticeTimer)
  $('notice').textContent = text
  $('notice').hidden = !text
  if (delay) noticeTimer = setTimeout(() => tell('', 0), delay)
}
function status(text, warning = false) {
  $('save').textContent = text
  $('save').classList.toggle('warn', warning)
}
function save() {
  clearTimeout(saveTimer)
  saveTimer = null
  if (!store) return
  const id = revision,
    images = imageRevision
  store.save(draft, images !== savedRevision).then(
    () => {
      savedRevision = images
      if (id === revision) status(t('已保存到此浏览器'))
    },
    () => {
      if (id === revision) status(t('保存失败，请及时下载成品'), true)
    },
  )
}
function changed(images = false) {
  if (images) imageRevision++
  revision++
  if (store) {
    status(t('正在本地保存…'))
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 250)
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && saveTimer) save()
})
addEventListener('pagehide', () => {
  if (saveTimer) save()
})

window.previewState = async () => {
  const story = storyFor(draft)
  if (!draft.letter.trim()) story.letter = ['…']
  story.gifts.forEach((g) => {
    if (!g.src && !g.text.trim()) g.text = '…'
  })
  story.art = await artwork(story)
  return { story, scene, photo: selected[1], gift: selected[2] }
}
window.onScene = (mode) => {
  scene = mode >= 4.6 ? 6 : mode === 4 ? 3 : mode
  document.querySelectorAll('[data-scene]').forEach((b) => press(b, +b.dataset.scene === scene))
}
window.refreshPreview = () => show(scene)
let previewVersion = 0
function show(mode, delay = 0, snow = false) {
  window.onScene(mode)
  clearTimeout(pending)
  const version = ++previewVersion
  const update = async () => {
    let state
    try {
      state = await window.previewState()
    } catch {
      tell(t('字体加载失败，请重新打开工坊。'))
      return
    }
    if (version !== previewVersion) return
    state.story.runSnow = snow
    $('stage').contentWindow.updatePreview?.(state)
  }
  if (delay) pending = setTimeout(update, delay)
  else update()
}
document.querySelectorAll('[data-scene]').forEach((b) => (b.onclick = () => show(+b.dataset.scene)))
$('restart').onclick = () => show(0)
$('sound').onclick = () => {
  const el = $('stage').contentDocument?.getElementById('sound')
  if (el) el.click()
}
function setSize(on) {
  $('preview').classList.toggle('large', on)
  $('editor').inert = on
  document.querySelector('.bar').inert = on
  press($('expand'), on)
  $('expand').innerHTML = icon(on ? 'close' : 'expand')
  $('expand').title = on ? t('退出放大') : t('放大预览')
  $('expand').setAttribute('aria-label', $('expand').title)
}
$('expand').onclick = () => setSize(!$('preview').classList.contains('large'))
function escape(e) {
  if (e.key === 'Escape' && $('preview').classList.contains('large')) setSize(false)
}
addEventListener('keydown', escape)
$('stage').onload = () => {
  const frame = $('stage').contentWindow
  frame.addEventListener('keydown', escape, true)
  const sound = frame.document.getElementById('sound')
  if (!sound) return
  new MutationObserver(() => {
    const on = sound.getAttribute('aria-pressed') === 'true'
    press($('sound'), on)
    $('sound').innerHTML = icon(on ? 'sound' : 'mute')
  }).observe(sound, { attributes: true, attributeFilter: ['aria-pressed'] })
}
function counts() {
  updateFonts()
  const n = lines(draft.letter).length
  $('insCount').textContent = draft.inscription.length + ' / 20'
  $('letterCount').textContent = t('{0} / 10 行', n)
  $('hint').textContent =
    n > 10
      ? t('排版超过 10 行，请减少换行或精简内容。')
      : t('回车换行，建议写 4 至 7 行，每行约 14 个汉字。')
  $('hint').classList.toggle('warn', n > 10)
}
function range(id, key) {
  const el = $(id)
  el.value = draft[key]
  el.style.setProperty('--p', (100 * (el.value - el.min)) / (el.max - el.min) + '%')
  $(id + 'Value').value = t('{0} 秒', el.value)
}
function render() {
  document.querySelectorAll('[data-tab]').forEach((b) => press(b, +b.dataset.tab === tab))
  document.querySelector('h1').textContent = [t('写一封信'), t('回忆相册'), t('准备礼物')][tab]
  $('letter').hidden = tab !== 0
  $('media').hidden = !tab
  if (!tab) {
    $('heading').placeholder = headings[draft.language]
    $('inscription').placeholder = presets[draft.language][0]
    $('heading').value = draft.heading
    $('presets').replaceChildren(
      ...presets[draft.language].map((text) => {
        const b = document.createElement('button')
        b.textContent = text
        b.onclick = () => {
          $('inscription').value = text
          $('inscription').dispatchEvent(new Event('input'))
        }
        return b
      }),
    )
    $('inscription').value = draft.inscription
    $('body').value = draft.letter
    counts()
    range('snow', 'snowSeconds')
    return
  }
  const album = tab === 1,
    i = selected[tab],
    item = current()
  $('uploader').hidden = $('duration').hidden = !album
  $('giftFormats').hidden = $('giftAdd').hidden = album
  $('replace').textContent = album ? t('换图') : t('替换媒体')
  $('demo').textContent = draft.demo
    ? t('当前为示例相册。首次添加照片会替换全部示例。')
    : t('按排列顺序播放，最多 36 张。')
  $('position').textContent = t(
    album ? '第 {0} / {1} 张' : '第 {0} / {1} 页',
    i + 1,
    items().length,
  )
  $('titleLabel').textContent = album ? t('照片标题') : t('礼物标题')
  $('textLabel').textContent = album ? t('照片描述') : t('礼物寄语')
  $('title').value = item.title
  $('text').value = item.text
  $('text').maxLength = item.src ? 64 : 160
  $('text').placeholder = album
    ? t('写下这张照片的故事（选填）')
    : item.src
      ? t('想对收礼物的人说什么？（选填）')
      : t('写下想送给 TA 的话…')
  $('textHint').textContent = album
    ? ''
    : item.src
      ? ['live', 'video', 'audio'].includes(item.type)
        ? t('媒体和寄语会一起展示。点播放键可试听或试看。')
        : t('图片和寄语会一起展示。添加留言可另起一页。')
      : t('这一页只展示标题和留言。')
  $('left').disabled = i === 0
  $('right').disabled = i === items().length - 1
  $('replace').hidden = !item.src
  $('delete').disabled = items().length === 1
  $('delete').title = items().length === 1 ? t('请至少保留一项，可先添加或换图') : ''
  $('list').replaceChildren(
    ...items().map((p, j) => {
      const b = document.createElement('button')
      b.setAttribute('aria-label', `${album ? t('照片') : t('礼物')} ${j + 1}`)
      press(b, j === i)
      if (p.type === 'video' || p.type === 'audio') {
        b.innerHTML = icon(p.type)
        b.title = t(p.type === 'video' ? '视频' : '音频')
      } else if (p.src) {
        const img = new Image()
        img.src = p.poster || p.src
        if (p.type === 'live' || p.type === 'animated')
          add('b', p.type === 'live' ? 'LIVE' : '▶', b)
        img.alt = ''
        b.append(img)
      } else b.innerHTML = icon('letter')
      const no = document.createElement('span')
      no.textContent = j + 1
      b.append(no)
      b.onclick = () => select(j)
      return b
    }),
  )
  const list = $('list')
  list.scrollLeft = Math.max(
    0,
    (list.children[0].offsetWidth + 10) * (i + 0.5) - list.clientWidth / 2,
  )
  range('seconds', 'secondsPerPhoto')
}
function select(i) {
  selected[tab] = i
  render()
  show(tab === 1 ? 3 : 6)
}
function openTab(id) {
  tab = id
  render()
  document.querySelector('.scroll').scrollTop = 0
  show([1, 3, 6][id])
}
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => openTab(+b.dataset.tab)))
for (const [id, key, mode] of [
  ['heading', 'heading', 0],
  ['inscription', 'inscription', 0],
  ['body', 'letter', 1],
  ['title', 'title'],
  ['text', 'text'],
]) {
  $(id).oninput = (e) => {
    const target = tab ? current() : draft
    target[key] = e.target.value
    if (target.defaults) target.defaults = target.defaults.filter((k) => k !== key)
    if (!tab) counts()
    changed()
    if (!e.isComposing) show(mode ?? (tab === 1 ? 3 : 6), 170)
  }
  $(id).oncompositionend = () => show(mode ?? (tab === 1 ? 3 : 6), 120)
}
for (const [id, key] of [
  ['snow', 'snowSeconds'],
  ['seconds', 'secondsPerPhoto'],
]) {
  $(id).oninput = (e) => {
    draft[key] = +e.target.value
    range(id, key)
    changed()
    show(id === 'snow' ? 1 : 3, 250, id === 'snow')
  }
}
function reorder(d) {
  const a = items(),
    i = selected[tab]
  const [v] = a.splice(i, 1)
  a.splice(i + d, 0, v)
  changed(true)
  select(i + d)
}
$('left').onclick = () => reorder(-1)
$('right').onclick = () => reorder(1)
$('delete').onclick = () => {
  const i = selected[tab]
  items().splice(i, 1)
  if (tab === 1) draft.demo = false
  changed(true)
  select(Math.min(i, items().length - 1))
}
$('addNote').onclick = () => {
  if (items().length >= 12) return tell(t('最多可添加 12 页礼物。'))
  items().push({ src: '', title: '', text: '' })
  changed(true)
  select(items().length - 1)
  $('text').focus()
}
function pick(replace = false) {
  $('files').accept =
    tab === 2
      ? '.jpg,.jpeg,.png,.gif,.webp,.apng,.bmp,.avif,.heic,.heif,.mp4,.mov,.mp3'
      : 'image/jpeg,image/png,image/webp'
  $('files').multiple = tab === 2 || !replace
  $('files').value = ''
  $('files').onchange = (e) => upload([...e.target.files], replace)
  $('files').click()
}
$('add').onclick = $('addPhoto').onclick = () => pick()
$('replace').onclick = () => pick(true)
for (const event of ['dragover', 'drop'])
  document.addEventListener(event, (e) => e.preventDefault())
$('add').ondragover = () => $('add').classList.add('active')
$('add').ondragleave = () => $('add').classList.remove('active')
$('add').ondrop = (e) => {
  $('add').classList.remove('active')
  upload([...e.dataTransfer.files], false)
}
async function upload(files, replace) {
  if (!files.length || loading || !tab) return
  const clear = tab === 1 && draft.demo && !replace
  const max = tab === 1 ? 36 : 12
  const groups = tab === 2 ? giftGroups(files) : files.map((f) => [f])
  if (replace && groups.length !== 1) return tell(t('替换时请选择一份媒体或一组 Live Photo。'))
  if (tab === 2 && files.reduce((sum, f) => sum + f.size, 0) > 96 * 1024 ** 2)
    return tell(t('本次媒体超过 96 MB，请压缩后再添加。'))
  if (!replace && groups.length + (clear ? 0 : items().length) > max)
    return tell(tab === 1 ? t('最多可添加 36 张照片。') : t('最多可添加 12 页礼物。'))
  loading = true
  $('editor').inert = $('export').disabled = $('expand').disabled = true
  try {
    const images = []
    for (const group of groups) {
      tell(t('正在本地处理媒体 {0} / {1}', images.length + 1, groups.length), 0)
      images.push(tab === 2 ? await giftFile(group) : await jpeg(group[0]))
    }
    if (clear) draft.photos = []
    if (tab === 1) draft.demo = false
    if (replace) {
      const { src, type, poster } = images[0]
      Object.assign(current(), { src, type, poster })
    } else {
      selected[tab] = items().length
      items().push(...images)
    }
    changed(true)
    select(selected[tab])
    tell('', 0)
  } catch (e) {
    tell(e.message)
  } finally {
    loading = false
    $('editor').inert = $('expand').disabled = false
    $('export').disabled = packing
  }
}
const content = $('content'),
  modal = $('modal')
function dialog(title) {
  modal.classList.remove('guide')
  $('modalTitle').textContent = title
  content.replaceChildren()
  modal.showModal()
}
function add(tag, text, parent = content) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  parent.append(el)
  return el
}
$('close').onclick = () => modal.close()
modal.onclick = (e) => {
  if (e.target !== modal) return
  const r = modal.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    modal.close()
}
$('intro').onclick = () => {
  dialog(t('玩法介绍'))
  modal.classList.add('guide')
  add('p', t('写一封信，放入照片和礼物，下载后在电脑或投影上播放。'))
  add(
    'p',
    hasVision
      ? t('下载时勾选摄像头手势，打开成品后从右上角开启。投影时在摄像头设置中选择远距离手势。')
      : t('轻量版支持点击和滑动。使用下列手势需要完整版工坊。'),
  ).className = 'guideNote'
  for (const [action, effect, title, text] of [
    [
      'open',
      'gift',
      '远距离 · 双手展开',
      '胸前靠近稍停，向两侧展开可拆信、切换场景、缩放照片或开礼盒。中途收回即可取消。',
    ],
    ['turn', 'album', '相册 · 单手斜举', '像照镜子一样，左手看上一张，右手看下一张。放下再举。'],
    ['down', 'tree', '相册 · 双手下划', '双手先举过肩，再一起向下划，回到圣诞树。'],
    [
      'touch',
      'seal',
      '近距离 · 星光触碰',
      '移动手腕，让星光停在火漆、雪花、树顶星星或蝴蝶结上约一秒。',
    ],
  ]) {
    const row = add('section', '', content)
    add('h3', t(title), row)
    add('p', t(text), row)
    for (const [key, alt] of [
      [action, title],
      [effect, '播放效果'],
    ]) {
      const image = add('img', '', row)
      image.src = assets.gestures[key]
      image.alt = t(alt)
    }
  }
  add('p', t('在成品右上角选黑屏待机。轻点屏幕或按空格，回到原来的画面。')).className = 'guideNote'
  modal.scrollTop = 0
}
$('github').onclick = () => {
  dialog(t('GitHub 项目推荐'))
  if (!assets.config.projects.length) add('p', t('暂时没有推荐项目。'))
  for (const p of assets.config.projects) {
    const a = add('a')
    a.href = p.url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    add('strong', t(p.name) + ' ↗', a)
    add('small', t(p.description), a)
  }
}
$('coffee').onclick = () => {
  dialog(t('请我喝咖啡'))
  add('p', t('如果这封信给你带来一点温暖，欢迎请我喝杯咖啡。'))
  const { ifdian, wechat, alipay } = assets.config
  if (ifdian) {
    const link = add('a', t('在爱发电支持作者'))
    link.id = 'ifdian'
    link.href = ifdian
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    const arrow = add('span', '↗', link)
    arrow.setAttribute('aria-hidden', 'true')
    add('small', t('将在新标签页打开，不会发送你的信件和照片。'))
  }
  if (!wechat && !alipay) {
    if (!ifdian) add('small', t('暂未开放赞赏'))
    return
  }
  const row = add('div')
  row.className = 'qr'
  for (const [src, name] of [
    [wechat, t('微信')],
    [alipay, t('支付宝')],
  ]) {
    if (!src) continue
    const box = add('div', '', row)
    add('strong', name, box)
    const img = add('img', '', box)
    img.alt = t('{0}赞赏码', name)
    img.src = src
  }
}
$('reset').onclick = () => {
  dialog(t('重置内容？'))
  add('p', t('这会清除当前浏览器里的草稿并恢复所有示例。已下载的文件不受影响。'))
  add('button', t('清除草稿并重置')).onclick = async (e) => {
    e.target.disabled = true
    clearTimeout(saveTimer)
    revision++
    try {
      if (store) await store.clear()
      imageRevision++
      draft = sample(draft.language)
      selected = [0, 0, 0]
      openTab(0)
      show(0)
      if (store) status(t('仅保存在此浏览器'))
      modal.close()
    } catch {
      e.target.disabled = false
      add('p', t('浏览器未能清除草稿，请检查存储设置。'))
    }
  }
}
$('export').onclick = () => {
  const issue = validate(draft)
  if (issue) {
    const [section, i, msg] = issue
    selected[section] = i
    openTab(section)
    $(section ? 'text' : 'body').focus()
    tell(msg)
    return
  }
  dialog(t('下载成品 ZIP'))
  add(
    'p',
    t(
      '照片 {0} · 礼物页数 {1}。解压后用浏览器打开 index.html 即可离线观看。',
      draft.photos.length,
      draft.gifts.length,
    ),
  )
  const examples = []
  add('strong', t('成品语言') + ' · ' + names[draft.language])
  if (draft.defaults?.includes('letter') || draft.letter === assets.sample.letter)
    examples.push(t('信件'))
  if (
    draft.photos.some(
      (p) => p.defaults?.length || assets.sample.photos.some((a) => p.src === a.src),
    )
  )
    examples.push(t('相册'))
  if (
    draft.gifts.some((p) =>
      assets.sample.gifts.some(
        (a) =>
          p.defaults?.length ||
          (p.src && p.src === a.src) ||
          p.text === a.text ||
          p.title === a.title,
      ),
    )
  )
    examples.push(t('礼物'))
  if (examples.length)
    add('p', t('以下内容仍有示例，请确认后下载。{0}', examples.join(' · '))).className = 'warn'
  const label = add('label')
  const camera = add('input', '', label)
  camera.type = 'checkbox'
  camera.id = 'includeVision'
  camera.checked = false
  label.hidden = !hasVision
  label.append(t('包含摄像头手势功能（约增加 17 MB）'))
  add('small', t('仅在本机打包，ZIP 未加密。请只与想分享的人传送文件。'))
  const confirm = add('button', t('生成并下载 ZIP'))
  confirm.id = 'confirm'
  confirm.onclick = () => pack(camera.checked)
}
async function pack(vision) {
  modal.close()
  packing = $('export').disabled = true
  tell(t('正在浏览器中打包…'), 0)
  let worker, url
  function finish(message) {
    worker?.terminate()
    if (url) URL.revokeObjectURL(url)
    packing = false
    $('export').disabled = loading
    tell(message, 4600)
  }
  const fail = () => finish(t('打包失败，请尝试关闭手势功能或减少照片数量。'))
  try {
    const story = storyFor(draft)
    const layers = await artwork(story)
    story.art = Object.fromEntries(
      Object.entries(layers).map(([key, canvas]) => [key, canvas.toDataURL()]),
    )
    let viewer = assets.viewer
    let models = vision ? $('vision').textContent : ''
    if (assets.online) {
      try {
        tell(t('正在下载离线素材…'), 0)
        const embedded = await offlineResources(assets, vision)
        viewer = embedded.viewer
        models = embedded.vision
        tell(t('正在浏览器中打包…'), 0)
      } catch {
        return finish(t('素材下载失败，请检查网络后重试。'))
      }
    }
    const html = documentFor({ ...assets, viewer }, story, models)
    url = URL.createObjectURL(new Blob([assets.worker], { type: 'text/javascript' }))
    worker = new Worker(url)
    worker.onerror = fail
    worker.onmessage = ({ data }) => {
      const link = document.createElement('a')
      link.download =
        {
          'zh-CN': '雪落成信',
          'zh-TW': '雪落成信',
          en: 'Snow Letter',
          ja: '雪の手紙',
          ko: '눈꽃 편지',
        }[story.language] + '.zip'
      link.href = URL.createObjectURL(new Blob([data], { type: 'application/zip' }))
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      finish(t('成品已打包，解压后打开 index.html 即可观看。'))
    }
    worker.postMessage({
      html,
      licenses: assets.licenses,
      guide: guide[story.language] + (vision ? '\n\n' + cameraGuide[story.language] : ''),
    })
  } catch {
    fail()
  }
}
async function init() {
  $('export').disabled = $('expand').disabled = $('uiLang').disabled = $('giftLang').disabled = true
  try {
    store = await openStore()
    const previous = await store.read()
    if (previous) {
      draft = {
        language: 'zh-CN',
        heading: 'Merry Christmas',
        headingFont: 'auto',
        bodyFont: 'auto',
        inscriptionFont: 'auto',
        ...previous,
      }
      await upgradeSamples(draft, assets.sample)
      status(t('已保存到此浏览器'))
    }
  } catch {
    store = null
    status(t('无法保存草稿，请及时下载'), true)
  }
  $('giftLang').value = draft.language
  render()
  // Only the online preview needs a same-origin MP3. Exports keep their offline policy.
  const viewer = assets.online
    ? assets.viewer.replace('media-src blob:', "media-src 'self' blob:")
    : assets.viewer
  $('stage').srcdoc = documentFor({ ...assets, viewer })
  $('export').disabled =
    $('expand').disabled =
    $('uiLang').disabled =
    $('giftLang').disabled =
    $('editor').inert =
      false
}

function updateFonts() {
  for (const id of ['heading', 'inscription', 'body']) {
    const el = $(id),
      select = $(id + 'Font'),
      mode = draft[id + 'Font']
    const best = resolveFont('auto', el.value, draft.language, id === 'body')
    const chosen = resolveFont(mode, el.value, draft.language, id === 'body')
    el.lang = draft.language
    el.style.fontFamily = chosen.stack
    el.style.setProperty(
      '--typeSize',
      id === 'body' ? (chosen.script ? '22px' : '17px') : chosen.script ? '26px' : '21px',
    )
    const fallback = chosen.script && ['wen', 'klee', 'nanum'].includes(best.id)
    const hint = $(id + 'Fallback')
    hint.hidden = !fallback
    hint.textContent = fallback ? t('此花体只用于拉丁字母，其他文字自动匹配。') : ''
    select.options[0].textContent = t('智能匹配') + ' · ' + t(fonts[best.id])
    select.value = mode
  }
}
function localize() {
  setLanguage(editorLang)
  document.title = t('雪落成信') + ' · ' + t('制作工坊')
  $('uiLang').value = editorLang
  for (const id of ['heading', 'inscription', 'body']) {
    if (!$(id + 'Fallback')) {
      const hint = document.createElement('small')
      hint.id = id + 'Fallback'
      hint.hidden = true
      $(id).after(hint)
    }
    const select = $(id + 'Font')
    select.replaceChildren(...Object.entries(fonts).map(([k, v]) => new Option(t(v), k)))
    select.onchange = () => {
      draft[id + 'Font'] = select.value
      updateFonts()
      changed()
      show(id === 'body' ? 1 : 0)
    }
  }
}
for (const id of ['uiLang', 'giftLang']) {
  $(id).replaceChildren(...Object.entries(names).map(([k, v]) => new Option(v, k)))
}
$('uiLang').onchange = () => {
  const last = $('save').textContent
  const statusKey = [
    '仅保存在此浏览器',
    '已保存到此浏览器',
    '正在本地保存…',
    '保存失败，请及时下载成品',
    '无法保存草稿，请及时下载',
  ].find((key) => t(key) === last)
  editorLang = $('uiLang').value
  try {
    localStorage.setItem('snow-studio-language', editorLang)
  } catch {}
  localize()
  if (statusKey) $('save').textContent = t(statusKey)
  render()
  if (!revision && store) changed()
}
$('giftLang').onchange = () => {
  applyLanguage(draft, $('giftLang').value, assets.sample)
  changed()
  render()
  show(scene)
}
localize()
init()
