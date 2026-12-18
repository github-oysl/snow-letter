// A file:// page and its worker may have different opaque origins. Create
// URLs for embedded files in the context that will actually load them.
export async function createDetector(task, assets, options) {
  const urls = []
  const wasm = {}
  for (const [key, asset] of Object.entries(assets)) {
    if (asset instanceof Blob) {
      wasm[key] = URL.createObjectURL(asset)
      urls.push(wasm[key])
    } else wasm[key] = asset
  }
  try {
    return await task.createFromOptions(wasm, options)
  } finally {
    for (const url of urls) URL.revokeObjectURL(url)
  }
}
