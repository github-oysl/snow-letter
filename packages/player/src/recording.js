import { movieCanvas } from './movie.js'

const limit = 384 * 1024 * 1024
export function timerLabel(ms) {
  const seconds = Math.floor(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export function recorderOptions(audio, supported, large = false) {
  const formats = [
    'video/mp4;codecs=avc1.' + (large ? '42E033' : '42E02A') + (audio ? ',mp4a.40.2' : ''),
    audio ? 'video/webm;codecs=vp8,opus' : 'video/webm;codecs=vp8',
    'video/mp4',
    'video/webm',
  ]
  const mimeType = formats.find(supported)
  return mimeType ? { mimeType } : {}
}

export function recording(cam, audio, t = (s) => s) {
  const $ = (id) => document.getElementById(id)
  const panel = $('recPanel'),
    menu = $('recMenu'),
    stopButton = $('recStop')
  const action = $('recStart'),
    note = $('recNote'),
    files = $('recFiles')
  const video = $('video'),
    options = $('recOptions')
  const available = !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream)
  let current,
    retained = 0,
    counter = 0
  function show() {
    if (!document.hidden && !panel.open && !$('camPanel').open) panel.showModal()
  }
  function update() {
    const ready = $('camPanel').dataset.state === 'ready' && !!video.srcObject
    action.textContent = t(ready ? '开始录像' : '开启摄像头')
    action.disabled = !available || !!current || (!ready && cam.active) || retained >= limit
    options.hidden = !available || !!current
    if (!available) note.textContent = t('此浏览器不支持双路录像，请使用新版 Chrome 或 Edge。')
    else if (retained >= limit) note.textContent = t('录像缓存已满，请下载并移除录像。')
  }
  function addTake(take) {
    const item = document.createElement('section')
    const label = document.createElement('strong')
    label.textContent =
      take.tag.slice(9, 17).replaceAll('-', ':') + '  ·  ' + timerLabel(take.elapsed)
    item.append(label)
    let bytes = 0
    const urls = []
    for (const part of take.parts) {
      const type = part.chunks[0]?.type || part.recorder.mimeType
      const blob = new Blob(part.chunks, { type })
      if (!blob.size) continue
      const a = document.createElement('a')
      const ext = type.includes('mp4') ? 'mp4' : 'webm'
      a.href = URL.createObjectURL(blob)
      urls.push(a.href)
      a.download = 'SnowLetter-' + take.tag + '-' + part.kind + '.' + ext
      a.textContent =
        '↓ ' +
        t(part.name) +
        ' · ' +
        ext.toUpperCase() +
        ' · ' +
        (blob.size / 1048576).toFixed(1) +
        ' MB'
      a.dataset.kind = part.kind
      a.dataset.unsaved = 'true'
      a.onclick = () => delete a.dataset.unsaved
      item.append(a)
      bytes += blob.size
    }
    if (!bytes) return 0
    retained += bytes
    const remove = document.createElement('button')
    remove.textContent = t('移除')
    remove.onclick = () => {
      if (!confirm(t('移除这次录像？请先下载需要的视频。'))) return
      item.remove()
      urls.forEach((url) => URL.revokeObjectURL(url))
      retained -= bytes
      note.textContent = ''
      update()
    }
    item.append(remove)
    files.prepend(item)
    return urls.length
  }
  function stop(reason = '') {
    const take = current
    if (!take || take.stopping) return
    take.stopping = true
    take.elapsed = performance.now() - take.started
    clearInterval(take.timer)
    stopButton.hidden = true
    menu.disabled = true
    note.textContent = t('正在整理录像…')
    for (const { recorder } of take.parts) if (recorder.state !== 'inactive') recorder.stop()
    Promise.all(take.parts.map((part) => part.done)).then(() => {
      take.output?.getVideoTracks().forEach((track) => track.stop())
      take.sound?.dispose()
      const count = addTake(take)
      current = null
      menu.disabled = false
      menu.querySelector('span').textContent = t('互动录像')
      $('standby').disabled = $('camSettings').disabled = false
      note.textContent =
        count !== 2 || take.failed
          ? t('录像未完整保存，请检查可下载的文件。')
          : reason || t('录像已停止。关闭页面前请分别下载两份视频。')
      update()
      show()
    })
  }
  function begin() {
    if (current || !available || retained >= limit) return
    const track = video.srcObject?.getVideoTracks()[0]
    if (!track || track.readyState !== 'live') return
    const date = new Date()
    const tag = new Date(date - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 19)
      .replaceAll('-', '')
      .replace('T', '-')
      .replaceAll(':', '-')
    const take = (current = {
      parts: [],
      bytes: 0,
      started: performance.now(),
      tag: tag + '-' + ++counter,
    })
    function record(kind, name, stream) {
      const { width, height } = stream.getVideoTracks()[0].getSettings()
      const config = recorderOptions(
        !!stream.getAudioTracks().length,
        (type) => MediaRecorder.isTypeSupported(type),
        width * height > 1920 * 1080,
      )
      const recorder = new MediaRecorder(stream, config)
      const chunks = []
      recorder.ondataavailable = (e) => {
        if (!e.data.size) return
        chunks.push(e.data)
        take.bytes += e.data.size
        if (retained + take.bytes >= limit) stop(t('录像缓存已满，请下载并移除录像。'))
      }
      recorder.onerror = () => {
        take.failed = true
        stop()
      }
      const done = new Promise((resolve) => {
        recorder.onstop = () => {
          resolve()
          if (!take.stopping) stop(t('录制中断，请检查文件。'))
        }
      })
      recorder.start(1000)
      take.parts.push({ recorder, name, kind, chunks, done })
    }
    try {
      take.movie = movieCanvas($('stage'), $('recInset').checked)
      take.output = take.movie.canvas.captureStream(30)
      take.sound = audio.record()
      if (take.sound) take.output.addTrack(take.sound.track)
      // Share the live camera track with MediaPipe. Never stop that track
      // when finishing a recording, even if the second encoder fails.
      record('camera', '摄像头原片', new MediaStream([track]))
      record('animation', $('recInset').checked ? '动画与小窗' : '动画画面', take.output)
      take.started = performance.now()
      const tick = () => ($('recTime').textContent = timerLabel(performance.now() - take.started))
      tick()
      take.timer = setInterval(tick, 500)
      menu.querySelector('span').textContent = t('停止录像')
      $('standby').disabled = $('camSettings').disabled = true
      stopButton.hidden = false
      panel.close()
    } catch {
      take.failed = true
      stop()
    }
  }
  function frame(now) {
    if (!current || current.stopping) return
    try {
      current.movie.draw(now)
    } catch {
      current.failed = true
      stop()
    }
  }
  if ($('camera').hidden) return { frame }
  const insetKey = 'snow-letter.record-inset.v1'
  try {
    const stored = localStorage.getItem(insetKey)
    if (stored != null) $('recInset').checked = stored === 'true'
  } catch {}
  $('recInset').onchange = () => {
    try {
      localStorage.setItem(insetKey, String($('recInset').checked))
    } catch {}
  }
  menu.hidden = false
  menu.onclick = () => {
    if (current) return stop()
    update()
    show()
  }
  action.onclick = async () => {
    if (!cam.active) {
      audio.unlock()
      await cam.toggle()
      note.textContent = cam.active ? '' : $('camState').textContent
      update()
    } else if ($('camPanel').dataset.state === 'ready') begin()
  }
  $('recClose').onclick = () => panel.close()
  stopButton.onclick = () => stop()
  video.addEventListener('camera-state', () => {
    if (!cam.active && current) stop(t('摄像头已关闭，录像已停止。'))
    if (panel.open) update()
  })
  for (const el of [panel, stopButton])
    for (const event of ['pointerdown', 'pointerup', 'pointermove', 'keydown', 'wheel'])
      el.addEventListener(event, (e) => e.stopPropagation())
  window.addEventListener('beforeunload', (e) => {
    if (!current && !files.querySelector('[data-unsaved]')) return
    e.preventDefault()
    e.returnValue = true
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    else if (!current && files.querySelector('[data-unsaved]')) show()
  })
  return { frame }
}
