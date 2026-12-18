export const names = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
}
export function detect(locale = '') {
  if (/^zh/i.test(locale))
    return /hant|tw|hk|mo/i.test(locale) && !/hans/i.test(locale) ? 'zh-TW' : 'zh-CN'
  const lang = locale.toLowerCase().split(/[-_]/)[0]
  return Object.hasOwn(names, lang) ? lang : 'en'
}
export function dictionary(rows) {
  const keys = Object.keys(names)
  const strings = new Map()
  for (const row of rows.trim().split('\n')) {
    const parts = row.split('|')
    if (parts.length !== keys.length || parts.some((s) => !s) || strings.has(parts[0])) throw Error(row)
    strings.set(parts[0], parts)
  }
  let locale = 0
  const t = (key, ...args) =>
    (strings.get(key)?.[locale] ?? key).replace(/\{(\d+)\}/g, (_, i) => args[i])
  // Bind only the original template nodes. Draft content never enters the dictionary.
  let bindings
  function setLanguage(lang) {
    locale = Math.max(0, keys.indexOf(lang))
    if (typeof document === 'undefined') return
    document.documentElement.lang = keys[locale]
    if (!bindings) {
      bindings = []
      for (const el of document.querySelectorAll('title,body *:not(script,style)')) {
        for (const attr of ['title', 'aria-label', 'alt', 'placeholder']) {
          const key = el.getAttribute(attr)
          if (strings.has(key)) bindings.push(() => el.setAttribute(attr, t(key)))
        }
        for (const node of el.childNodes) {
          if (node.nodeType !== 3) continue
          const key = node.nodeValue.trim()
          if (strings.has(key)) bindings.push(() => (node.nodeValue = t(key)))
        }
      }
    }
    bindings.forEach((render) => render())
  }
  return { t, setLanguage, strings }
}
