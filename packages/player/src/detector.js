import { createDetector } from './vision-files.js'
// One request in flight per camera. Never queue old frames behind slow inference.
function workerDetector(url) {
  const worker = new Worker(url)
  let resolve,
    reject,
    timer,
    closed = false
  function finish(message) {
    clearTimeout(timer)
    if (message.error) reject(new Error(message.error))
    else resolve(message)
  }
  worker.onmessage = ({ data }) => finish(data)
  worker.onerror = (event) => {
    event.preventDefault()
    finish({ error: event.message || 'Worker unavailable' })
  }
  function request(data, transfer = []) {
    return new Promise((ok, fail) => {
      resolve = ok
      reject = fail
      timer = setTimeout(() => fail(new Error('Vision timeout')), data.wasm ? 15000 : 3000)
      worker.postMessage(data, transfer)
    })
  }
  return {
    init: (wasm, options) => request({ wasm, options }),
    async detectForVideo(video, time) {
      const image = await createImageBitmap(video)
      if (closed) {
        image.close()
        return
      }
      return request({ image, time }, [image])
    },
    close() {
      closed = true
      clearTimeout(timer)
      worker.terminate()
      reject?.(new Error('Camera stopped'))
    },
  }
}

export async function detectorFor({ workerUrl, wasm, baseOptions }, task, counts, signal) {
  const options = { baseOptions, runningMode: 'VIDEO', ...counts }
  let detector
  function stop() {
    detector?.close()
    detector = null
  }
  signal.addEventListener('abort', stop, { once: true })
  async function local() {
    stop()
    if (signal.aborted) return
    detector = await createDetector(task, wasm, options)
    if (signal.aborted) stop()
  }
  let background = false
  if (
    workerUrl &&
    globalThis.Worker &&
    globalThis.OffscreenCanvas &&
    globalThis.createImageBitmap
  ) {
    try {
      detector = workerDetector(workerUrl)
      await detector.init(wasm, options)
      background = true
    } catch {
      stop()
    }
  }
  if (!background) await local()
  return {
    get background() {
      return background
    },
    async detect(video, time) {
      try {
        return await detector.detectForVideo(video, time)
      } catch (error) {
        if (!background || signal.aborted) throw error
        // Some browsers expose OffscreenCanvas but cannot run the vision graph there.
        background = false
        await local()
        return null
      }
    },
  }
}
