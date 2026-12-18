import { startPlayer } from '@snow-letter/player'
import { vision } from './offline-vision.js'

async function loadEmbeddedStory() {
  const story = JSON.parse(document.getElementById('story').textContent)
  await Promise.all(
    Object.entries(story.art).map(async ([key, url]) => {
      const image = new Image()
      image.src = url
      await image.decode()
      story.art[key] = image
    }),
  )
  return story
}

if (window.studioPreview) {
  startPlayer({
    loadStory: async () => (await parent.previewState()).story,
    modelUrl: parent.assets.santa,
    editor: {
      // The narrow editing pane should use the same detail as playback in this window.
      viewportWidth: parent.innerWidth,
      onScene: (mode) => parent.onScene(mode),
      connect(update) {
        window.updatePreview = update
        parent.refreshPreview()
      },
    },
  })
} else {
  startPlayer({
    loadStory: loadEmbeddedStory,
    modelUrl: document.getElementById('santa').textContent,
    vision: document.getElementById('vision-pack') ? vision : null,
  })
}
