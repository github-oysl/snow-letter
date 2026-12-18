import { detectorFor } from './detector.js'
import { operatorControls } from './operator.js'
import { interpreter } from './hands.js'
import { armGestures } from './distance.js'

const sizes = { 480: 640, 720: 1280, 1080: 1920, 1440: 2560, 2160: 3840 }
const key = 'snow-letter.camera.v1'
export function preferences(saved) {
  return {
    device: typeof saved?.device === 'string' ? saved.device : '',
    resolution: Object.hasOwn(sizes, saved?.resolution) ? String(saved.resolution) : 'auto',
    far: saved?.far === true,
    mirror: saved?.mirror !== false,
  }
}
export function constraints({ device, resolution, far }) {
  const height = resolution === 'auto' ? (far ? 1080 : 720) : Number(resolution)
  return {
    audio: false,
    video: {
      ...(device ? { deviceId: { exact: device } } : { facingMode: { ideal: 'user' } }),
      width: { ideal: sizes[height] },
      height: { ideal: height },
      frameRate: { ideal: 30 },
    },
  }
}

export function camera(
  video,
  emit,
  status,
  canSwipe,
  { t = (s) => s, vision, debug, settings, paused, unlock, page },
) {
  const $ = (id) => document.getElementById(id)
  const panel = $('camPanel'),
    open = $('camSettings'),
    source = $('camDevice')
  const media = navigator.mediaDevices
  let saved
  try {
    saved = JSON.parse(localStorage.getItem(key))
  } catch {}
  const prefs = preferences(saved)
  let classic = saved?.classic === true
  let session,
    revision = 0,
    devices = [],
    lastState = ''
  const farHelp = (album) => {
    if (album === false) return t('单手举过肩停留约一秒，放下再继续')
    if (album) return t('左挥下一张，右挥上一张。举单手切换放大，举双手返回树。')
    return t('举单手停留确认，横挥翻页，举双手返回树。每次放下手再继续。')
  }
  function help(mode) {
    const album = mode === 3 || mode === 4
    if (classic) return farHelp(mode == null ? undefined : album)
    if (album) return t('左手斜举上一张，右手斜举下一张。双手下划返回树。')
    if (prefs.far && mode != null) return t('双手在胸前稍停，向两侧展开')
    if (mode === 0) return t('让星光停在火漆上')
    if (mode === 2) return t('用星光点亮树顶')
    if (mode === 5) return t('让星光停在蝴蝶结上')
    if (mode == null) return t('多人可参与，先完成的动作生效')
    return t('让星光停在雪花上')
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ ...prefs, classic }))
    } catch {}
  }
  function report(on, message) {
    $('camPower').textContent = t(on ? '关闭摄像头' : '开启摄像头')
    $('camState').textContent =
      message === 'ready' ? t('等待识别') : message || t('开启后可预览并选择设备')
    panel.dataset.state = message === 'ready' ? 'ready' : on ? 'loading' : 'off'
    lastState = ''
    status(on, message)
    video.dispatchEvent(new Event('camera-state'))
  }
  function list() {
    source.replaceChildren(new Option(t('系统默认'), ''))
    for (const [i, device] of devices.entries()) {
      source.add(new Option(device.label || t('摄像头') + ' ' + (i + 1), device.deviceId))
    }
    if (prefs.device && !devices.some((d) => d.deviceId === prefs.device))
      source.add(new Option(t('上次选择的摄像头'), prefs.device))
    source.value = prefs.device
  }
  async function refresh() {
    const id = ++revision
    try {
      const rows = await media?.enumerateDevices?.()
      if (id !== revision) return
      devices = (rows || []).filter((d) => d.kind === 'videoinput' && d.deviceId)
      list()
    } catch {
      /* Some browsers return devices only after permission. */
    }
  }
  function reflect() {
    $('camResolution').value = prefs.resolution
    $('camFar').checked = prefs.far
    $('camMirror').checked = prefs.mirror
    video.style.transform = prefs.mirror ? 'scaleX(-1)' : 'none'
    $('camClassic').checked = classic
    $('camGuide').textContent = !classic
      ? [
          help(),
          t('肩膀和手腕都要入镜。'),
          prefs.far ? help(0) : t('用手引导星光，在目标上停留约一秒'),
          help(3),
          t('双手在胸前靠近停稳，再拉开切换缩放'),
        ].join(' · ')
      : prefs.far
        ? t('肩膀和手腕都要入镜。') + ' ' + farHelp()
        : t('近距离请让手掌朝向镜头。画面仅在本机处理。')
    if (debug) debug.setMode(!classic || prefs.far, prefs.mirror)
  }
  function stop(message = '') {
    const old = session
    session = null
    if (old) {
      old.controls?.clear()
      cancelAnimationFrame(old.frame)
      old.stream?.getTracks().forEach((track) => track.stop())
      video.srcObject = null
      old.controller.abort()
      delete panel.dataset.inference
      emit('lost')
    }
    $('camActual').textContent = ''
    report(false, typeof message === 'string' ? message : '')
  }
  function actual() {
    const track = session?.stream?.getVideoTracks()[0]
    if (!track || !video.videoWidth) return
    const data = track.getSettings?.() || {}
    const fps = data.frameRate ? ' · ' + Math.round(data.frameRate) + ' fps' : ''
    $('camActual').textContent = [track.label, video.videoWidth + ' × ' + video.videoHeight + fps]
      .filter(Boolean)
      .join(' · ')
  }
  function run(s) {
    if (!classic) s.controls = operatorControls(video, t, emit, prefs, debug)
    let last = -Infinity,
      previous = -1,
      update,
      arms,
      blocked
    async function frame(time) {
      if (session !== s) return
      if (
        video.readyState >= 2 &&
        time - last >= (s.task.background ? (!classic || prefs.far ? 48 : 31) : 82) &&
        video.currentTime !== previous
      ) {
        previous = video.currentTime
        last = time
        try {
          const before = !classic && !paused() ? page() : null
          // No command can land during a transition. Keep the live track
          // for recording, but skip pose inference until the page settles.
          if (!classic && !before && !panel.open && !debug?.visible) {
            if (!s.suspended) s.controls.clear()
            s.suspended = true
            s.frame = requestAnimationFrame(frame)
            return
          }
          s.suspended = false
          const result = await s.task.detect(video, time)
          if (session !== s) return
          if (!result) {
            panel.dataset.inference = 'local'
            s.controls?.clear()
            s.frame = requestAnimationFrame(frame)
            return
          }
          const { landmarks } = result
          // Both interpreters consume camera coordinates and mirror X internally.
          if (classic && !prefs.mirror)
            for (const group of landmarks) for (const pt of group) pt.x = 1 - pt.x
          const aspect = video.videoWidth / video.videoHeight || 1
          const inactive = paused()
          if (classic && (!update || blocked !== inactive || s.reset)) {
            blocked = inactive
            s.reset = false
            const send = inactive ? () => {} : emit
            update = interpreter(send, settings)
            arms = armGestures(send)
          }
          let hint
          if (!classic) {
            const current = inactive ? null : page()
            const valid = before && before.key === current?.key && performance.now() - time < 320
            hint = s.controls.frame(landmarks, time, aspect, valid ? current : null)
          } else if (prefs.far) {
            const state = arms(landmarks[0], time, aspect, canSwipe())
            hint = {
              missing: '请让肩膀和手腕入镜',
              ready: '已识别上身',
              holding: '请保持举手',
              lower: '请放下双手',
            }[state]
            if (debug?.visible) debug.body(landmarks[0], hint)
          } else {
            const trace = debug?.visible ? {} : null
            update(landmarks, time, aspect, canSwipe(), trace)
            if (trace) debug.frame(landmarks, trace, time)
            hint = landmarks.length ? '已识别手掌' : '等待识别'
          }
          if (lastState !== hint) {
            lastState = hint
            $('camState').textContent = t(hint)
          }
        } catch {
          if (session === s) stop(t('手势识别已暂停，仍可点击和滑动'))
          return
        }
      }
      s.frame = requestAnimationFrame(frame)
    }
    s.frame = requestAnimationFrame(frame)
  }
  async function start() {
    if (session) stop()
    if (!media?.getUserMedia || !isSecureContext) {
      report(false, t('请用 HTTPS 或本机 localhost 开启手势'))
      return
    }
    const s = (session = { controller: new AbortController() })
    report(true, t('请允许摄像头访问，画面仅在本机处理'))
    try {
      const stream = await media.getUserMedia(constraints(prefs))
      if (session !== s) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      s.stream = stream
      const track = stream.getVideoTracks()[0]
      track.onended = () => {
        if (session !== s) return
        stop(t('摄像头已断开，请重新选择'))
        refresh()
      }
      video.srcObject = stream
      refresh()
      await video.play()
      if (session !== s) return
      actual()
      report(true, t('正在唤醒手势魔法…'))
      const { FilesetResolver, HandLandmarker, PoseLandmarker } = await import(
        '@mediapipe/tasks-vision'
      )
      if (session !== s) return
      const body = !classic || prefs.far
      const assets = await vision(FilesetResolver, body)
      if (session !== s) return
      s.task = await detectorFor(
        assets,
        body ? PoseLandmarker : HandLandmarker,
        body ? { numPoses: classic ? 1 : 4 } : { numHands: 2 },
        s.controller.signal,
      )
      if (session !== s) return
      panel.dataset.inference = s.task.background ? 'worker' : 'local'
      save()
      report(true, 'ready')
      run(s)
    } catch (error) {
      if (session !== s) return
      const missing = prefs.device && ['NotFoundError', 'OverconstrainedError'].includes(error.name)
      if (missing) {
        prefs.device = ''
        save()
        list()
      }
      stop(
        t(
          missing
            ? '摄像头已断开，请重新选择'
            : error.name === 'NotAllowedError'
              ? '未授权摄像头，仍可点击或滑动'
              : '无法启动手势，请检查摄像头或稍后重试',
        ),
      )
      refresh()
    }
  }
  const toggle = () => (session ? stop() : start())
  if (!$('camera').hidden) {
    reflect()
    list()
    video.onresize = actual
    media?.addEventListener?.('devicechange', refresh)
    open.onclick = () => {
      reflect()
      list()
      refresh()
      panel.showModal()
    }
    $('camDone').onclick = () => panel.close()
    panel.onclose = () => {
      if (session?.task) status(true, 'ready')
      $('more').focus({ preventScroll: true })
    }
    $('camPower').onclick = () => {
      unlock()
      toggle()
    }
    for (const type of ['keydown', 'pointerdown', 'pointerup', 'pointermove', 'wheel'])
      panel.addEventListener(type, (e) => e.stopPropagation())
    panel.onchange = () => {
      const restart =
        prefs.device !== source.value ||
        prefs.resolution !== $('camResolution').value ||
        prefs.far !== $('camFar').checked ||
        classic !== $('camClassic').checked
      classic = $('camClassic').checked
      Object.assign(prefs, {
        device: source.value,
        resolution: $('camResolution').value,
        far: $('camFar').checked,
        mirror: $('camMirror').checked,
      })
      reflect()
      save()
      if (session && restart) start()
      else if (session) session.reset = true
    }
  } else open.hidden = true
  return {
    toggle,
    stop,
    help,
    get spread() {
      return session?.controls?.spread ?? 0
    },
    paint(time, hideHints, reduced, unfold, origin) {
      session?.controls?.paint(time, hideHints, reduced, unfold, origin)
    },
    get precise() {
      return !classic
    },
    get far() {
      return prefs.far
    },
    get active() {
      return !!session
    },
  }
}
