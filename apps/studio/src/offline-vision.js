import { gunzipSync } from 'fflate'
let cached, files, workerUrl
export async function vision(resolver, far) {
  const useSIMD = await resolver.isSimdSupported()
  files ??= JSON.parse(document.getElementById('vision-pack').textContent)
  const extract = (key) => gunzipSync(Uint8Array.from(atob(files[key]), (c) => c.charCodeAt(0)))
  const blob = (key, type) => new Blob([extract(key)], { type })
  const name = useSIMD ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal'
  cached ??= {
    wasmLoaderPath: blob(name + '.js', 'text/javascript'),
    wasmBinaryPath: blob(name + '.wasm', 'application/wasm'),
  }
  return {
    workerUrl: (workerUrl ??= URL.createObjectURL(blob('detect.js', 'text/javascript'))),
    wasm: cached,
    baseOptions: { modelAssetBuffer: extract(far ? 'pose.task' : 'hand.task') },
  }
}
