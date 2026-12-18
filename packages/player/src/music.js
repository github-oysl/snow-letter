// A celesta with short, slightly inharmonic overtones, over broken chords in 6/8.
const score = [
  [50, 57, 66, 78, 81, 85, 0, 83, 81],
  [47, 54, 62, 78, 0, 76, 74, 0, 0],
  [43, 50, 59, 71, 74, 78, 81, 0, 78],
  [45, 52, 61, 76, 0, 0, 0, 73, 74],
  [54, 57, 62, 76, 78, 81, 85, 0, 88],
  [47, 54, 62, 86, 0, 85, 83, 0, 78],
  [43, 50, 59, 79, 81, 83, 0, 81, 76],
  [45, 52, 61, 78, 0, 76, 74, 0, 0],
  [43, 50, 59, 86, 0, 85, 81, 79, 0],
  [50, 57, 66, 78, 0, 74, 69, 0, 0],
  [40, 47, 55, 71, 76, 79, 83, 0, 81],
  [45, 52, 61, 85, 0, 81, 76, 0, 0],
  [47, 54, 62, 78, 81, 86, 90, 0, 88],
  [43, 50, 59, 86, 0, 83, 81, 79, 0],
  [45, 52, 61, 78, 76, 73, 69, 0, 73],
  [50, 57, 66, 74, 0, 0, 0, 0, 0],
]
export function music(button, enabled = true) {
  const persist = enabled
  const key = 'snow-letter.music.v1'
  let sleeping = false,
    timer,
    mediaPlaying = false
  if (persist) {
    try {
      const saved = localStorage.getItem(key)
      if (saved != null) {
        enabled = saved === 'true'
        button.setAttribute('aria-pressed', String(enabled))
      }
    } catch {}
  }
  let ctx,
    out,
    wet,
    index = 0,
    next = 0,
    started = false,
    scene = 0
  const tick = 0.294
  function note(midi, t, vol, decay = 1.7) {
    if (!midi || !enabled || !ctx) return
    for (const [mul, level, life] of [
      [1, 1, 1],
      [2.003, 0.25, 0.66],
      [4.08, 0.11, 0.28],
      [6.77, 0.037, 0.17],
    ]) {
      const o = ctx.createOscillator(),
        g = ctx.createGain()
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12) * mul
      g.gain.setValueAtTime(0.00001, t)
      g.gain.exponentialRampToValueAtTime(vol * level, t + 0.012)
      g.gain.exponentialRampToValueAtTime(0.00001, t + decay * life)
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + decay * life + 0.03)
    }
  }
  function play() {
    if (!ctx || !enabled || !started || document.hidden || sleeping || mediaPlaying) return
    if (next < ctx.currentTime) next = ctx.currentTime + 0.012
    while (next < ctx.currentTime + 0.18) {
      const i = index % 6,
        line = score[Math.floor(index / 6) % score.length]
      note(line[3 + i], next, 0.093, 2.4)
      if (i % 2 === 0 || scene >= 2) note(line[[0, 1, 2, 1, 2, 1][i]], next + 0.023, 0.054, 2.5)
      if (scene >= 2 && i === 0) note(line[0] - 12, next, 0.052, 3.2)
      next += tick
      index++
    }
  }
  function unlock() {
    if (sleeping || !enabled || !window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 0.62
      const echo = ctx.createDelay()
      wet = ctx.createGain()
      echo.delayTime.value = 0.441
      wet.gain.value = 0.19
      out.connect(echo).connect(wet).connect(ctx.destination)
      out.connect(ctx.destination)
    }
    timer ??= setInterval(play, 80)
    ctx.resume().catch(() => {})
  }
  function chime(notes) {
    if (!ctx || !enabled) return
    notes.forEach((n, i) => note(n, ctx.currentTime + 0.09 * i, 0.065, 1.85))
  }
  function start() {
    unlock()
    started = true
    button.setAttribute('aria-pressed', String(enabled))
    play()
  }
  button.onclick = () => {
    if (button.getAttribute('aria-pressed') !== 'true') {
      enabled = true
      start()
      if (out && !mediaPlaying) out.gain.setTargetAtTime(0.62, ctx.currentTime, 0.05)
    } else {
      enabled = false
      button.setAttribute('aria-pressed', 'false')
      if (out) out.gain.setTargetAtTime(0, ctx.currentTime, 0.055)
    }
    if (persist) {
      try {
        localStorage.setItem(key, String(enabled))
      } catch {}
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ctx?.suspend()
    else if (enabled && !sleeping) ctx?.resume()
  })
  return {
    start,
    unlock,
    sleep() {
      sleeping = true
      clearInterval(timer)
      timer = null
      ctx?.suspend().catch(() => {})
    },
    wake() {
      sleeping = false
      const wanted = button.getAttribute('aria-pressed') === 'true'
      if (ctx || wanted) unlock()
      if (wanted && enabled) started = true
    },
    media(active) {
      mediaPlaying = active
      if (out) out.gain.setTargetAtTime(active || !enabled ? 0 : 0.62, ctx.currentTime, 0.08)
    },
    record() {
      unlock()
      if (!ctx?.createMediaStreamDestination || !enabled) return null
      const mix = ctx.createMediaStreamDestination()
      out.connect(mix)
      wet.connect(mix)
      const track = mix.stream.getAudioTracks()[0]
      return {
        track,
        dispose() {
          out.disconnect(mix)
          wet.disconnect(mix)
          track.stop()
        },
      }
    },
    chime,
    stage(n) {
      scene = n
    },
  }
}
