export function music(button, soundtrack, enabled = true) {
  const persist = enabled
  const key = 'snow-letter.music.v1'
  let sleeping = false,
    mediaPlaying = false,
    started = false,
    ctx,
    mix,
    chimes
  if (persist) {
    try {
      const saved = localStorage.getItem(key)
      if (saved != null) {
        enabled = saved === 'true'
        button.setAttribute('aria-pressed', String(enabled))
      }
    } catch {}
  }

  // Stream the song. Only the short interaction chimes go through the echo.
  function unlock() {
    if (sleeping || !enabled || !window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      mix = ctx.createGain()
      mix.gain.value = 0.62
      mix.connect(ctx.destination)
      ctx.createMediaElementSource(soundtrack).connect(mix)
      chimes = ctx.createGain()
      chimes.connect(mix)
      const echo = ctx.createDelay()
      const wet = ctx.createGain()
      echo.delayTime.value = 0.441
      wet.gain.value = 0.19
      chimes.connect(echo).connect(wet).connect(mix)
    }
    ctx.resume().catch(() => {})
  }

  function sync() {
    const active = enabled && !sleeping && !document.hidden
    if (!active || mediaPlaying || !started) soundtrack.pause()
    if (!active) {
      ctx?.suspend().catch(() => {})
      return
    }
    if (!started && !ctx) return
    unlock()
    if (mix) mix.gain.setTargetAtTime(mediaPlaying ? 0 : 0.62, ctx.currentTime, 0.05)
    if (started && !mediaPlaying && soundtrack.paused) {
      soundtrack.play().catch((error) => {
        // A blocked autoplay can be retried directly with the music button.
        if (error.name !== 'AbortError') button.setAttribute('aria-pressed', 'false')
      })
    }
  }

  function note(midi, t, vol, decay = 1.7) {
    if (!midi || !enabled || !ctx || sleeping || mediaPlaying) return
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
      o.connect(g).connect(chimes)
      o.start(t)
      o.stop(t + decay * life + 0.03)
    }
  }

  function chime(notes) {
    if (!ctx || !enabled) return
    notes.forEach((n, i) => note(n, ctx.currentTime + 0.09 * i, 0.065, 1.85))
  }
  function start() {
    started = true
    button.setAttribute('aria-pressed', String(enabled))
    sync()
  }
  button.onclick = () => {
    enabled = button.getAttribute('aria-pressed') !== 'true'
    start()
    if (persist) {
      try {
        localStorage.setItem(key, String(enabled))
      } catch {}
    }
  }
  document.addEventListener('visibilitychange', sync)
  return {
    start,
    unlock,
    sleep() {
      sleeping = true
      sync()
    },
    wake() {
      sleeping = false
      if (button.getAttribute('aria-pressed') === 'true') started = true
      sync()
    },
    media(active) {
      mediaPlaying = active
      sync()
    },
    record() {
      unlock()
      if (!ctx?.createMediaStreamDestination || !enabled) return null
      const destination = ctx.createMediaStreamDestination()
      mix.connect(destination)
      const track = destination.stream.getAudioTracks()[0]
      return {
        track,
        dispose() {
          mix.disconnect(destination)
          track.stop()
        },
      }
    },
    chime,
  }
}
