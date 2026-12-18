import { t } from './i18n.js'
import { jpeg } from './local.js'

const stem = (f) => f.name.replace(/\.[^.]+$/, '').toLowerCase()
const picture = (f) => /\.(jpe?g|heic|heif)$/i.test(f.name)
const video = (f) => /\.(mp4|mov)$/i.test(f.name)

// Files from Photos may arrive in either order. Never associate neighboring
// files based on their selection order alone.
export function giftGroups(files) {
  const used = new Set()
  const result = []
  for (const f of files) {
    if (used.has(f)) continue
    used.add(f)
    const other = files.find(
      (g) =>
        !used.has(g) &&
        stem(g) === stem(f) &&
        ((picture(f) && video(g)) || (picture(g) && video(f))),
    )
    if (other) {
      used.add(other)
      result.push(picture(f) ? [f, other] : [other, f])
    } else result.push([f])
  }
  return result
}

// Motion Photos store an ISO BMFF clip after the JPEG. Require the JPEG
// end marker and a plausible file-type box rather than matching EXIF text.
export function motionStart(bytes) {
  let ended = false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  for (let i = 2; i + 16 <= bytes.length; i++) {
    if (bytes[i - 2] === 255 && bytes[i - 1] === 217) ended = true
    if (!ended || bytes[i + 4] !== 102 || view.getUint32(i + 4) !== 0x66747970) continue
    const size = view.getUint32(i)
    if (size >= 16 && size <= 1024 && i + size < bytes.length) return i
  }
  return -1
}
function dataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(blob)
  })
}
async function playable(file, audio = false) {
  const kind = audio ? 'audio' : 'video'
  const blob = file.slice(0, file.size, audio ? 'audio/mpeg' : 'video/mp4')
  const el = document.createElement(kind)
  const url = URL.createObjectURL(blob)
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => done(false), 15000)
      function done(ok) {
        clearTimeout(timer)
        if (ok) resolve()
        else reject(Error(t('无法播放，请将视频转为 H.264 MP4，音频转为 MP3。')))
      }
      el.onloadeddata = () => done(audio || el.videoWidth > 0)
      el.onerror = () => done(false)
      el.preload = 'auto'
      el.muted = true
      el.src = url
    })
    return await dataUrl(blob)
  } finally {
    el.onloadeddata = el.onerror = null
    el.removeAttribute('src')
    el.load()
    URL.revokeObjectURL(url)
  }
}
export async function giftFile([file, companion]) {
  const base = { title: '', text: '' }
  if (/\.mp3$/i.test(file.name)) return { ...base, type: 'audio', src: await playable(file, true) }
  if (video(file)) return { ...base, type: 'video', src: await playable(file) }
  const ext = file.name.split('.').pop().toLowerCase()
  if (!companion && /^(jpg|jpeg)$/.test(ext)) {
    const offset = motionStart(new Uint8Array(await file.arrayBuffer()))
    if (offset >= 0) {
      companion = file.slice(offset)
      file = file.slice(0, offset, 'image/jpeg')
    }
  }
  if (companion) {
    const cover = await jpeg(file)
    return { ...base, type: 'live', poster: cover.src, src: await playable(companion) }
  }
  if (['gif', 'webp', 'apng', 'png'].includes(ext)) {
    const header = await file.slice(0, 65536).arrayBuffer()
    const signature = new TextDecoder('latin1').decode(header)
    if (ext === 'gif' || signature.includes('acTL') || signature.includes('ANIM')) {
      const mime = ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : 'image/png'
      const src = await dataUrl(file.slice(0, file.size, mime))
      const img = new Image()
      img.src = src
      try {
        await img.decode()
      } catch {
        throw Error(t('有图片无法解码，请换成可打开的 JPG、PNG 或 WebP。'))
      }
      return { ...base, type: 'animated', src }
    }
  }
  return { ...(await jpeg(file)), type: 'photo' }
}
