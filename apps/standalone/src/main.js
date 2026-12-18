import '@snow-letter/player/fonts'
import '@fontsource/klee-one/400.css'
import '@fontsource/nanum-pen-script/400.css'
import '@fontsource/allura/400.css'
import { startPlayer } from '@snow-letter/player'
import { detect } from '@snow-letter/player/dictionary'
import { artwork } from '@snow-letter/player/typography'
import { localizedStory, headings, presets } from '../../../examples/locales.js'
import { vision } from './site-vision.js'

async function loadStory() {
  const response = await fetch('./story.json')
  if (!response.ok) throw Error('Cannot load story.json')
  const source = await response.json()
  // Only the bundled demo follows the browser. A custom letter keeps its author's language.
  const locale = detect(new URLSearchParams(location.search).get('lang') || navigator.language)
  const story = __SNOW_SAMPLE__ ? localizedStory(source, locale) : source
  story.language = detect(story.language || 'zh-CN')
  story.heading ??= headings[story.language]
  story.inscription ??= presets[story.language][0]
  story.photos = story.photos.map(([id, ...text]) => ['./photos/' + id + '.jpg', ...text])
  story.art = await artwork(story)
  return story
}
startPlayer({ loadStory, modelUrl: './santa.webp?sleigh', vision })
