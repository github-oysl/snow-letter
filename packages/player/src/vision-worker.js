import { createDetector } from './vision-files.js'
import { HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'

// The classic worker can load MediaPipe's local WASM loader via importScripts,
// including when the entire player was opened from an offline ZIP.
let detector
self.onmessage = async ({ data: { wasm, options, image, time } }) => {
  try {
    if (wasm) {
      const task = options.numPoses ? PoseLandmarker : HandLandmarker
      detector = await createDetector(task, wasm, options)
      self.postMessage({ ready: true })
    } else {
      const { landmarks } = detector.detectForVideo(image, time)
      self.postMessage({ landmarks })
    }
  } catch (error) {
    self.postMessage({ error: String(error) })
  } finally {
    image?.close()
  }
}
