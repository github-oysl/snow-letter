// libheif's self-contained WASM bundle is prepended only by the full editor.
self.onmessage = async ({ data }) => {
  try {
    const lib = await libheif()
    const image = new lib.HeifDecoder().decode(new Uint8Array(data))[0]
    const width = image.get_width(),
      height = image.get_height()
    if (!width || !height || width * height > 60000000) throw Error()
    image.display(new ImageData(width, height), (result) => self.postMessage(result || null))
  } catch {
    self.postMessage(null)
  }
}
