import { resource } from './online.js'
import { t } from './i18n.js'
// Persist the text separately so typing does not re-write every JPEG.
export async function openStore() {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('snow-letter-studio-v1', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('draft')
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = () => reject(request.error)
  })
  const writer = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  function transaction(mode, write) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('draft', mode)
      const store = tx.objectStore('draft')
      const read = write(store)
      tx.oncomplete = () => resolve(read?.())
      tx.onabort = () => reject(tx.error)
    })
  }
  return {
    async read() {
      const [text, photos, gifts] = await transaction('readonly', (store) => {
        const requests = ['text', 'photos', 'gifts'].map((k) => store.get(k))
        return () => requests.map((r) => r.result)
      })
      if (!text) return null
      for (const [k, images] of [
        ['photos', photos],
        ['gifts', gifts],
      ]) {
        text[k].forEach((p, i) => {
          const stored = images[i]
          if (typeof stored === 'object' && stored) Object.assign(p, stored)
          else p.src = stored
        })
      }
      return text
    },
    save(draft, images) {
      return transaction('readwrite', (store) => {
        const meta = { ...draft },
          src = {}
        // A second tab may have replaced the images since our last save.
        // Never pair another tab's photos with this tab's captions.
        const last = store.get('writer')
        last.onsuccess = () => {
          if (images || last.result !== writer) {
            for (const k of ['photos', 'gifts']) store.put(src[k], k)
            store.put(writer, 'writer')
          }
        }
        for (const k of ['photos', 'gifts']) {
          meta[k] = draft[k].map(({ type, title, text, template, defaults }) => ({
            type,
            title,
            text,
            template,
            defaults,
          }))
          src[k] = draft[k].map(({ src, poster }) => (poster ? { src, poster } : src))
        }
        store.put(meta, 'text')
      })
    },
    clear: () =>
      transaction('readwrite', (store) => {
        store.clear()
      }),
  }
}
async function decodeHeif(file) {
  const heif = window.assets?.online?.heif
  const code = heif
    ? await (await resource(heif)).text()
    : document.getElementById('heifWorker').textContent
  if (!code) throw Error()
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  let worker, timer
  try {
    worker = new Worker(url)
    const bytes = await file.arrayBuffer()
    const pixels = await new Promise((resolve, reject) => {
      timer = setTimeout(reject, 25000)
      worker.onerror = reject
      worker.onmessage = ({ data }) => (data ? resolve(data) : reject())
      worker.postMessage(bytes, [bytes])
    })
    return await createImageBitmap(pixels)
  } finally {
    clearTimeout(timer)
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}
export async function jpeg(file) {
  const heif = /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]$/.test(file.type)
  if (
    !heif &&
    !/^image\/(jpeg|png|gif|webp|avif|bmp|apng)$/.test(file.type) &&
    !/\.(avif|gif|bmp|png|webp|jpe?g)$/i.test(file.name)
  )
    throw Error(t('请选择 JPG、PNG 或 WebP 图片。'))
  if (file.size > 32 * 1024 ** 2) throw Error(t('单张图片不能超过 32 MB。'))
  const url = URL.createObjectURL(file)
  try {
    let image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch (e) {
      if (!heif) throw e
      image = await decodeHeif(file)
    }
    const width = image.naturalWidth || image.width,
      height = image.naturalHeight || image.height
    const scale = Math.min(1, 1800 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close?.()
    const src = canvas.toDataURL('image/jpeg', 0.88)
    canvas.width = 0
    if (!src.startsWith('data:image/jpeg')) throw Error()
    return { src, title: '', text: '' }
  } catch {
    throw Error(t('有图片无法解码，请换成可打开的 JPG、PNG 或 WebP。'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
