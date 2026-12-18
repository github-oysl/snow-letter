// Called in the same animation frame as WebGLRenderer.render, before the
// browser discards its drawing buffer. Only artwork enters this canvas.
export function movieSize(width, height, density) {
  const scale = Math.min(density, 1920 / Math.max(width, height), 1080 / Math.min(width, height))
  return [width, height].map((n) => Math.max(2, 2 * Math.round((n * scale) / 2)))
}

function overlay(ctx, el, paint) {
  const width = el.offsetWidth,
    height = el.offsetHeight
  if (!width || !height) return
  // Tree ornaments and the envelope pivot around their centers. Project
  // their CSS transforms onto the recording plane.
  const m = new DOMMatrix(getComputedStyle(el).transform)
  ctx.save()
  ctx.globalAlpha = Number(el.style.opacity)
  ctx.translate(el.offsetLeft + width / 2, el.offsetTop + height / 2)
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f)
  ctx.translate(-width / 2, -height / 2)
  paint(width, height)
  ctx.restore()
}

function textLayer(ctx, el, opacity) {
  if (!opacity || el.hidden || !el.textContent) return
  const css = getComputedStyle(el)
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.font = css.fontStyle + ' ' + css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily
  ctx.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing
  ctx.fillStyle = css.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = '#010612'
  ctx.shadowBlur = 7
  // Read the browser's actual line breaks, including balanced captions,
  // explicit newlines, CJK punctuation and user-selected letter spacing.
  const node = el.firstChild
  const range = document.createRange()
  let line = '',
    start,
    end,
    offset = 0
  function flush() {
    if (line) ctx.fillText(line, (start.left + end.right) / 2, start.top + start.height / 2)
    line = ''
  }
  for (const ch of node.data) {
    range.setStart(node, offset)
    offset += ch.length
    range.setEnd(node, offset)
    const rect = range.getBoundingClientRect()
    if (line && Math.abs(rect.top - start.top) > 2) flush()
    if (!rect.width || ch === '\n') continue
    if (!line) start = rect
    end = rect
    line += ch
  }
  flush()
  ctx.restore()
}

export function movieCanvas(stage, inset) {
  const $ = (id) => document.getElementById(id)
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = movieSize(
    stage.clientWidth,
    stage.clientHeight,
    devicePixelRatio,
  )
  const ctx = canvas.getContext('2d', { alpha: false })
  const crack = $('crack'),
    path = crack.querySelector('path')
  const tear = new Path2D(path.getAttribute('d')),
    length = path.getTotalLength()
  const sky = $('sky'),
    magic = $('magic'),
    galaxy = $('galaxy'),
    title = $('title')
  const cap = $('caption'),
    stardust = $('stardust'),
    video = $('video')
  let last = -Infinity
  function draw(now) {
    if (now - last < 1000 / 30 - 1) return
    last = now
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (!w || !h) return
    const scale = Math.min(canvas.width / w, canvas.height / h)
    ctx.fillStyle = '#041128'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.translate((canvas.width - w * scale) / 2, (canvas.height - h * scale) / 2)
    ctx.scale(scale, scale)
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()
    ctx.drawImage($('night'), 0, 0, w, h)
    if (+galaxy.style.opacity) {
      ctx.globalAlpha = +galaxy.style.opacity
      ctx.drawImage(galaxy, 0, 0, w, h)
      ctx.globalAlpha = 1
    }
    if (!sky.style.zIndex) ctx.drawImage(sky, 0, 0, w, h)
    ctx.globalCompositeOperation = magic.classList.contains('on-photo') ? 'source-over' : 'screen'
    ctx.drawImage(magic, 0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
    if (+title.style.opacity) {
      if (title instanceof HTMLCanvasElement) {
        const r = title.getBoundingClientRect()
        ctx.globalAlpha = +title.style.opacity
        ctx.drawImage(title, r.x, r.y, r.width, r.height)
        ctx.globalAlpha = 1
      } else textLayer(ctx, title, +title.style.opacity)
    }
    const envelope = $('envelope')
    if (+envelope.style.opacity)
      overlay(ctx, envelope, (width, height) => {
        ctx.drawImage(envelope, 0, 0, width, height)
        if (+crack.style.opacity) {
          ctx.scale(width / 1200, height / 810)
          ctx.globalAlpha = +crack.style.opacity
          ctx.strokeStyle = '#ffffdf'
          ctx.lineWidth = 7
          ctx.setLineDash([length, length])
          ctx.lineDashOffset = length * Number(crack.style.strokeDashoffset)
          ctx.stroke(tear)
        }
      })
    if ($('photos').classList.contains('branches')) {
      const cards = Array.from($('photos').children)
        .filter(
          (el) =>
            el.style.display === 'block' && +el.style.opacity > 0 && el.firstChild.naturalWidth,
        )
        .sort((a, b) => a.style.zIndex - b.style.zIndex)
      for (const el of cards)
        overlay(ctx, el, (width, height) => {
          const img = el.firstChild,
            k = Math.min(width / img.naturalWidth, height / img.naturalHeight)
          const iw = k * img.naturalWidth,
            ih = k * img.naturalHeight
          ctx.drawImage(img, (width - iw) / 2, (height - ih) / 2, iw, ih)
        })
    }
    if (sky.style.zIndex) ctx.drawImage(sky, 0, 0, w, h)
    const media = $('giftMedia').firstElementChild
    const opacity = +$('reveal').style.opacity
    if (opacity && media && (media.videoWidth || media.naturalWidth)) {
      const rect = media.getBoundingClientRect()
      ctx.globalAlpha = opacity
      ctx.drawImage(media, rect.x, rect.y, rect.width, rect.height)
      ctx.globalAlpha = 1
    }
    textLayer(ctx, $('message'), +$('reveal').style.opacity)
    if (!cap.hidden) {
      const opacity = Number(getComputedStyle(cap).opacity)
      textLayer(ctx, cap.firstElementChild, opacity)
      textLayer(ctx, cap.lastElementChild, opacity)
    }
    // Keep the light on the object in the movie, without the instructional ring.
    if (!stardust.hidden) {
      const box = stardust.getBoundingClientRect()
      ctx.globalCompositeOperation = 'screen'
      ctx.drawImage(stardust, box.x, box.y, box.width, box.height)
      ctx.globalCompositeOperation = 'source-over'
    }
    if (inset && video.readyState >= 2 && video.videoWidth) {
      const k = Math.min((w * 0.25) / video.videoWidth, (h * 0.23) / video.videoHeight)
      const iw = k * video.videoWidth,
        ih = k * video.videoHeight,
        gap = Math.min(w, h) * 0.028
      ctx.translate(w - iw - gap, gap)
      ctx.strokeStyle = '#ffe1a4'
      ctx.lineWidth = 2
      ctx.strokeRect(0, 0, iw, ih)
      if ($('camMirror').checked) {
        ctx.translate(iw, 0)
        ctx.scale(-1, 1)
      }
      ctx.drawImage(video, 0, 0, iw, ih)
    }
    ctx.restore()
  }
  return { canvas, draw }
}
