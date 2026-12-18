import { t } from './i18n.js'
const hintKey = 'snow-letter.hide-hints'

export function controls(stage, replacePhoto, onHints) {
  const $ = (id) => document.getElementById(id)
  const menu = $('options'),
    more = $('more'),
    button = $('immersive'),
    hints = $('hints')
  let native = false,
    active = false,
    hidden = false,
    hide
  function showMenu(show) {
    menu.hidden = !show
    more.setAttribute('aria-expanded', show)
    if (!show) wake()
  }
  more.onclick = () => showMenu(menu.hidden)
  menu.addEventListener('click', (e) => {
    if (e.target.closest('button')) showMenu(false)
  })
  function wake() {
    clearTimeout(hide)
    stage.classList.remove('quiet')
    if (!active && !hidden) return
    hide = setTimeout(() => {
      if (menu.hidden) stage.classList.add('quiet')
    }, 2350)
  }
  function displayHints(hideHints) {
    hidden = hideHints
    stage.classList.toggle('no-hints', hidden)
    hints.title = t(hidden ? '显示提示' : '隐藏提示')
    hints.setAttribute('aria-label', hints.title)
    wake()
  }
  hints.onclick = () => {
    showMenu(false)
    displayHints(!hidden)
    try {
      localStorage.setItem(hintKey, String(hidden))
    } catch {}
    onHints(!hidden)
  }
  function state(on) {
    active = on
    stage.classList.toggle('immersed', on)
    button.setAttribute('aria-pressed', on)
    button.title = on ? t('退出沉浸') : t('沉浸模式')
    button.setAttribute('aria-label', button.title)
    showMenu(false)
  }
  async function exit() {
    state(false)
    if (document.fullscreenElement === stage) await document.exitFullscreen().catch(() => {})
    native = false
  }
  button.onclick = async () => {
    if (active) return exit()
    state(true)
    if (!stage.requestFullscreen) return
    try {
      await stage.requestFullscreen()
      native = true
    } catch {
      native = false
    }
  }
  document.addEventListener('fullscreenchange', () => {
    if (native && !document.fullscreenElement) exit()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (!menu.hidden || active)) {
      e.stopImmediatePropagation()
      if (!menu.hidden) showMenu(false)
      else exit()
    } else wake()
  })
  stage.addEventListener('pointermove', wake)
  stage.addEventListener('focusin', wake)
  stage.addEventListener('pointerdown', (e) => {
    const closing = !menu.hidden && !e.target.closest('nav')
    const quiet = stage.classList.contains('quiet')
    if (closing) showMenu(false)
    wake()
    if (closing || (quiet && e.clientY < 90)) e.stopImmediatePropagation()
  })
  $('pick').onclick = () => $('upload').click()
  $('upload').onchange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) await replacePhoto(file)
  }
  return {
    restoreHints() {
      let saved = false
      try {
        saved = localStorage.getItem(hintKey) === 'true'
      } catch {}
      displayHints(saved)
    },
    get hintsVisible() {
      return !hidden
    },
    get paused() {
      return $('sleepScreen').open || !menu.hidden || $('camPanel').open || $('recPanel').open
    },
  }
}
