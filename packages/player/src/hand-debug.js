import { t } from './i18n.js'
import { WAVE } from './hands.js'
import { ranges, defaults, saveSettings } from './gesture-settings.js'

const chains = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
]
function skeleton(ctx, hand, color) {
  const { width, height } = ctx.canvas
  const points = hand.map((p) => [(1 - p.x) * width, p.y * height])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const [first, ...rest] of chains) {
    ctx.moveTo(...points[first])
    for (const i of rest) ctx.lineTo(...points[i])
  }
  ctx.strokeStyle = '#021426cc'
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.stroke()
  points.forEach(([x, y], i) => {
    const key = i === 4 || i === 8
    ctx.beginPath()
    ctx.arc(x, y, key ? 9 : 5, 0, Math.PI * 2)
    ctx.fillStyle = key ? '#ffd073' : '#fff'
    ctx.fill()
    ctx.strokeStyle = '#072038'
    ctx.lineWidth = 2
    ctx.stroke()
  })
}

const reasons = {
  start: '向左看下一张，向右看上一张',
  boundary: '已是第一张，可以直接向左挥',
  missing: '请将一只手完整放入镜头',
  multiple: '双手不能翻页，请只留一只手',
  closed: '手掌张开度不足，试着伸展四指',
  lowered: '已忽略放下手的动作，抬手张掌继续',
  release: '已忽略收尾动作，张掌停稳后继续',
  pinching: '正在确认捏合，暂不翻页',
  pinch: '捏合中，松开拇指和食指后再挥',
  distance: '横移距离不足，再挥远一点',
  speed: '横移速度不足，试着加快一点',
  vertical: '上下移动过多，尽量水平挥动',
  swipe: '已识别挥手，收手后可继续',
}

export function handDebug(video, settings, blocked) {
  document.getElementById('options').insertAdjacentHTML(
    'beforeend',
    `<button id="debugToggle" aria-controls="handDebug" aria-pressed="false">
              <svg><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="4"/></svg>
              手势调试
            </button>`,
  )
  document.getElementById('stage').insertAdjacentHTML(
    'beforeend',
    `<aside id="handDebug" aria-label="手势调试" hidden>
        <div class="debugBar">
          <strong>手势调试</strong>
          <span id="debugCount">相机未开启</span>
          <button id="debugClose" aria-label="关闭手势调试"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M6 18L18 6"/></svg></button>
        </div>
        <div class="debugView">
          <canvas id="debugImage" width="640" height="480" aria-label="镜像画面与手部骨骼"></canvas>
          <button id="debugStart">开启摄像头</button>
        </div>
        <div class="debugBody">
          <div class="debugRow">
            <strong id="debugAction">等待开启</strong>
            <span id="debugScale">实测 / 门槛</span>
          </div>
          <div id="debugReason">画面仅在本机处理</div>
          <div class="debugMeters">
            <div>横移距离<b id="debugDistance">—</b></div>
            <div>横移速度<b id="debugSpeed">—</b></div>
            <div>手掌张开度<b id="debugOpen">—</b></div>
          </div>
          <div id="debugLast">尚未触发动作</div>
          <details class="waveControls" open>
            <summary>挥手参数</summary>
            <label>横移距离<input type="range" id="waveDistance" data-field="distance" /><output for="waveDistance"></output></label>
            <label>横移速度<input type="range" id="waveSpeed" data-field="speed" /><output for="waveSpeed"></output></label>
            <label>回手保护<input type="range" id="waveGuard" data-field="guard" /><output for="waveGuard"></output></label>
            <div class="waveButtons">
              <button id="waveReset">恢复默认</button>
              <button id="waveSave">保存参数</button>
            </div>
            <div id="waveStatus" role="status">拖动立即生效，保存到当前浏览器</div>
          </details>
        </div>
      </aside>`,
  )
  const $ = (id) => document.getElementById(id)
  const panel = $('handDebug'),
    toggle = $('debugToggle'),
    start = $('debugStart')
  const canvas = $('debugImage'),
    ctx = canvas.getContext('2d')
  let ownsCamera = false,
    camera,
    lastHit,
    missingAt
  function meter(id, value, target, pass) {
    const node = $(id)
    node.textContent = value == null ? '—' : value + ' / ' + target
    node.dataset.pass = String(value != null && pass)
  }
  function updateMeters({ pose, motion, threshold }) {
    const amount = motion ? Math.abs(motion.dx) : 0
    const speed = motion ? amount / motion.ms : 0
    meter(
      'debugDistance',
      threshold ? (amount * 100).toFixed(1) : null,
      (threshold * 100).toFixed(1) + '%',
      amount >= threshold,
    )
    meter(
      'debugSpeed',
      threshold ? Math.round(speed * 100000) : null,
      settings.speed + '%/s',
      speed >= settings.speed / 100000,
    )
    meter(
      'debugOpen',
      pose ? Math.round(pose.open * 100) : null,
      WAVE.open * 100 + '%',
      pose?.open > WAVE.open,
    )
  }
  function status(on, message) {
    if (panel.hidden) return
    start.hidden = on
    $('debugCount').textContent = on ? t('初始化中') : t('相机未开启')
    $('debugAction').textContent = on ? t('等待识别') : t('等待开启')
    $('debugReason').textContent =
      message === 'ready' ? t('请将手掌朝向镜头') : message || t('画面仅在本机处理')
    if (!on) {
      ownsCamera = false
      clear()
    }
  }
  function clear() {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    lastHit = missingAt = null
    $('debugScale').textContent = t('实测 / 门槛')
    updateMeters({})
    $('debugLast').textContent = t('尚未触发动作')
  }
  function open() {
    panel.hidden = false
    toggle.setAttribute('aria-pressed', 'true')
    status(camera.active, camera.active ? 'ready' : '')
  }
  function close() {
    panel.hidden = true
    toggle.setAttribute('aria-pressed', 'false')
    clear()
    if (ownsCamera) camera.stop()
    ownsCamera = false
  }
  function connect(cam) {
    camera = cam
    const fields = panel.querySelectorAll('input[data-field]')
    const format = {
      distance: (n) => n.toFixed(1) + '%',
      speed: (n) => n + '%/s',
      guard: (n) => n.toFixed(1) + ' s',
    }
    function reflect() {
      lastHit = null
      fields.forEach((input) => {
        const field = input.dataset.field
        input.value = settings[field]
        const value = format[field](settings[field])
        input.nextElementSibling.value = value
        input.setAttribute('aria-valuetext', value)
      })
    }
    fields.forEach((input) => {
      const field = input.dataset.field
      const [min, max, step] = ranges[field]
      Object.assign(input, { min, max, step })
      input.oninput = () => {
        settings[field] = input.valueAsNumber
        reflect()
        saveWave()
      }
    })
    reflect()
    $('waveReset').onclick = () => {
      Object.assign(settings, defaults)
      reflect()
      saveWave()
    }
    $('waveSave').onclick = saveWave
    function saveWave() {
      $('waveStatus').textContent = saveSettings(settings)
        ? t('已保存，当前浏览器下次自动使用')
        : t('浏览器未允许保存，仅本次生效')
    }
    toggle.onclick = () => (panel.hidden ? open() : close())
    $('debugClose').onclick = close
    start.onclick = () => {
      if (camera.active) return
      ownsCamera = true
      camera.toggle()
    }
    if (new URLSearchParams(location.search).get('debug') === '1') open()
  }
  function record(text) {
    if (panel.hidden) return
    $('debugLast').textContent = t('上次动作 · {0}', t(text))
  }
  let mirror = true
  function setMode(far, mirrored) {
    mirror = mirrored
    for (const el of panel.querySelectorAll('.debugMeters,.waveControls,#debugScale'))
      el.hidden = far
    if (!panel.hidden) clear()
  }
  function body(points, hint) {
    drawFrame()
    $('debugCount').textContent = camera.precise ? t('多人手势') : t('远距离')
    $('debugAction').textContent = t(hint)
    $('debugReason').textContent = camera.help()
    if (!points) return
    ctx.lineWidth = 4
    ctx.strokeStyle = '#59edd1'
    ctx.beginPath()
    for (const [a, b] of [
      [11, 12],
      [11, 13],
      [13, 15],
      [12, 14],
      [14, 16],
    ]) {
      const p = points[a],
        q = points[b]
      if (Math.min(p.visibility, q.visibility) < 0.55) continue
      const screenX = (x) => (mirror || !camera.precise ? 1 - x : x) * canvas.width
      ctx.moveTo(screenX(p.x), p.y * canvas.height)
      ctx.lineTo(screenX(q.x), q.y * canvas.height)
    }
    ctx.stroke()
  }
  function drawFrame() {
    // Draw the actual inference frame and its landmarks in one coordinate system.
    const ratio = video.videoWidth / video.videoHeight
    const height = Math.round(640 / ratio)
    if (canvas.height !== height) canvas.height = height
    ctx.save()
    if (mirror) {
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, 0, 0, canvas.width, height)
    ctx.restore()
  }
  function frame(hands, trace, time) {
    drawFrame()
    hands.forEach((h, i) => skeleton(ctx, h, i ? '#a5bbff' : '#59edd1'))
    if (!hands.length) missingAt = time
    const restored = hands.length && missingAt !== null && time - missingAt < 900
    $('debugCount').textContent =
      t('手数 {0}', hands.length) +
      (restored ? ' · ' + t('跟踪恢复') : mirror ? ' · ' + t('镜像') : '')
    const { pose, reason, motion } = trace
    const moving = motion && Math.abs(motion.dx) >= WAVE.noise
    const left = motion?.dx < 0
    $('debugAction').textContent = t(
      {
        missing: '未检测到手',
        multiple: '双手',
        pinching: '指尖靠近',
        pinch: '捏合',
        swipe: left ? '向左挥手' : '向右挥手',
        start: '就绪 · 可挥手',
        boundary: '右挥 · 已到开头',
        return: '挥手已识别',
        rest: '收手中',
        release: '等待重新张掌',
        lowered: '已放下手掌',
      }[reason] ||
        (pose?.open < 0.09
          ? '握拳'
          : moving
            ? left
              ? '向左移动'
              : '向右移动'
            : pose?.open > 0.91
              ? '张掌'
              : '单手跟踪'),
    )
    // Only retain a successful stroke. Idle readings must never replay a
    // previous miss or tell the user to keep moving a stationary hand.
    if (reason === 'swipe') lastHit = { time, trace }
    else if (!['rest', 'return'].includes(reason)) lastHit = null
    const retained = lastHit && time - lastHit.time < 1200
    let message = reasons[reason]
    if (reason === 'return') {
      const seconds = (Math.ceil(trace.wait / 100) / 10).toFixed(1)
      message = t('轻收手即可继续，或停稳 {0} 秒', seconds)
    } else if (reason === 'rest') {
      message = '可同向再挥，停稳片刻可反向'
    }
    $('debugReason').textContent = t(blocked() || message || '当前场景不支持翻页')
    $('debugScale').textContent = retained ? t('上次实测 / 门槛') : t('实测 / 门槛')
    updateMeters(retained ? lastHit.trace : trace)
  }
  return {
    get visible() {
      return !panel.hidden
    },
    connect,
    setMode,
    body,
    status,
    frame,
    record,
  }
}
