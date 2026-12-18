import { stardust } from './stardust.js'
import { groupGestures } from './intent.js'

export function operatorControls(video, t, emit, prefs, debug) {
  const $ = (id) => document.getElementById(id)
  const panel = $('camPanel'),
    markers = $('camMarkers'),
    cue = $('gestureCue'),
    dots = $('handLights'),
    ring = $('touchRing')
  const gestures = groupGestures(emit, prefs)
  const light = stardust($('stardust'))
  let idleTimer,
    spread = 0
  const lights = new Map()
  function move(el, x, y) {
    el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)'
  }
  function drawPreview(people, aspect) {
    const w = video.clientWidth,
      h = video.clientHeight
    const width = Math.min(w, h * aspect),
      height = width / aspect
    while (markers.children.length > people.length) markers.lastElementChild.remove()
    people.forEach((person, i) => {
      if (!markers.children[i]) markers.append(document.createElement('i'))
      const el = markers.children[i]
      el.classList.toggle('blocked', person.blocked)
      move(
        el,
        w / 2 + (prefs.mirror ? -1 : 1) * (person.x - 0.5) * width,
        h / 2 + (person.y * aspect - 0.5) * height,
      )
    })
  }
  // Key by the tracked wrist, never by position in the current detection list.
  // Interpolate in the player's render loop at the actual camera cadence.
  function updateLights(points) {
    const now = performance.now()
    for (const p of points) {
      let dot = lights.get(p.id)
      if (!dot) {
        const el = document.createElement('i')
        dots.append(el)
        move(el, p.x, p.y)
        dot = { el, x: p.x, y: p.y, interval: 50, at: now }
        lights.set(p.id, dot)
      }
      dot.el.classList.toggle('near', p.near)
      dot.interval += 0.25 * (Math.min(85, Math.max(30, now - dot.at)) - dot.interval)
      dot.at = now
      dot.fromX = dot.x
      dot.fromY = dot.y
      dot.to = p
    }
    for (const [id, dot] of lights) {
      if (points.some((p) => p.id === id)) continue
      dot.el.remove()
      lights.delete(id)
    }
  }
  function paint(now, hideHints, reduced, unfold, origin) {
    for (const dot of lights.values()) {
      const mix = Math.min(1, Math.max(0, (now - dot.at) / dot.interval))
      const x = dot.fromX + (dot.to.x - dot.fromX) * mix
      const y = dot.fromY + (dot.to.y - dot.fromY) * mix
      if (dot.x === x && dot.y === y) continue
      dot.x = x
      dot.y = y
      move(dot.el, x, y)
    }
    if (prefs.far) light.unfold(now, reduced, unfold, origin)
    else light.paint(now, hideHints, reduced)
  }
  function display({ message, target, dots: points = [], spread: amount = 0 }) {
    spread = amount
    if (prefs.far && message?.spread != null) message = null
    cue.hidden = !message
    if (message) {
      const text = t(message.label)
      if (cue.textContent !== text) cue.textContent = text
      cue.style.setProperty('--completion', String(Math.min(1, message.progress)))
    }
    ring.hidden = !target
    if (!prefs.far) light.update(target, points)
    if (target) {
      ring.style.left = target.cx + 'px'
      ring.style.top = target.cy + 'px'
      ring.style.width = 2 * target.radius + 'px'
      ring.style.setProperty('--fill', Math.max(0, ...points.map((p) => p.progress)) + 'turn')
    }
    updateLights(points)
  }
  function clear() {
    clearTimeout(idleTimer)
    display({})
    light.update(null, [])
    markers.replaceChildren()
    gestures.reset()
  }
  function frame(groups, time, aspect, page) {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(clear, 500)
    const result = gestures.frame(groups, time, aspect, page)
    const { people, message } = result
    if (panel.open) drawPreview(people, aspect)
    const state = !people.length
      ? '请让肩膀和手腕入镜'
      : people.every((p) => p.blocked)
        ? '请拉开人与人之间的距离'
        : '已识别上身'
    display(result)
    if (debug?.visible) debug.body(people.find((p) => !p.blocked)?.body, message?.label || state)
    return state
  }
  return {
    frame,
    clear,
    paint,
    get spread() {
      return spread
    },
  }
}
