// Keep native playback controls available if the browser blocks autoplay.
export function giftMedia(container, music, t) {
  let item, node, wasPlaying, still
  function clear() {
    if (node?.pause) {
      node.onloadedmetadata = node.onplay = node.onpause = node.onvolumechange = node.onerror = null
      node.pause()
      node.removeAttribute('src')
      node.load()
    }
    music.media(false)
    container.replaceChildren()
    container.hidden = true
    node = item = still = null
    wasPlaying = false
  }
  function prepare(gift) {
    if (item && item.src === gift.src && item.type === gift.type && item.poster === gift.poster)
      return
    clear()
    if (!['video', 'audio', 'animated', 'live'].includes(gift.type)) return
    item = gift
    const animated = gift.type === 'animated'
    node = document.createElement(animated ? 'img' : gift.type === 'audio' ? 'audio' : 'video')
    container.hidden = false
    if (!animated) {
      node.playsInline = true
      node.controls = true
      node.preload = 'metadata'
      node.onloadedmetadata = () => {
        if (node.videoHeight) node.style.setProperty('--ratio', node.videoWidth / node.videoHeight)
      }
      node.onplay = () => music.media(!node.muted)
      node.onpause = () => music.media(false)
      node.onvolumechange = () => music.media(!node.paused && !node.muted)
      if (gift.type === 'live') {
        node.poster = gift.poster
        node.muted = true
      }
    }
    node.onerror = () => {
      if (item !== gift || !node.hasAttribute('src')) return
      music.media(false)
      if (gift.poster) {
        const photo = new Image()
        photo.src = gift.poster
        container.replaceChildren(photo)
      } else container.textContent = t('此浏览器无法播放该媒体')
    }
    node.src = gift.src
    container.replaceChildren(node)
  }
  function play() {
    if (node?.play) node.play().catch(() => {})
  }
  function pause() {
    node?.pause?.()
  }
  function sleep() {
    wasPlaying = node?.paused === false
    node?.pause?.()
    if (item?.type === 'animated') {
      still = node.src
      node.removeAttribute('src')
    }
  }
  function wake() {
    if (still) node.src = still
    if (wasPlaying) play()
    wasPlaying = false
    still = null
  }
  for (const event of ['pointerdown', 'pointerup', 'pointermove', 'keydown', 'wheel'])
    container.addEventListener(event, (e) => e.stopPropagation())
  return { prepare, clear, play, pause, sleep, wake }
}
