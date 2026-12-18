// Only fetch the build's immutable public resources. Never send the draft.
export async function resource({ url, integrity }) {
  const response = await fetch(url, { integrity, mode: 'same-origin', credentials: 'omit' })
  if (!response.ok) throw Error('Missing Studio resource')
  return response
}

async function base64(asset) {
  const response = await resource(asset)
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(blob)
  })
}

export async function offlineResources(assets, includeVision) {
  const { music, vision } = assets.online
  const entries = includeVision ? Object.entries(vision) : []
  const [song, ...models] = await Promise.all([base64(music), ...entries.map(([, a]) => base64(a))])
  const viewer = assets.viewer.replace(music.url, 'data:audio/mpeg;base64,' + song)
  const pack = Object.fromEntries(entries.map(([key], i) => [key, models[i]]))
  return { viewer, vision: includeVision ? JSON.stringify(pack) : '' }
}
