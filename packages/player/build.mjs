// Build-time interface shared by the Vite page and the offline editor.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const assetsDir = fileURLToPath(new URL('./assets/', import.meta.url))
export const templatePath = fileURLToPath(new URL('./index.html', import.meta.url))
export const fontDirectory = (name) =>
  fileURLToPath(new URL('.', import.meta.resolve('@fontsource/' + name + '/package.json')))

export function playerPage({
  policy = '',
  entry = '<!--CONTENT-->',
  soundtrack = './snow-letter.mp3',
} = {}) {
  const html = readFileSync(templatePath, 'utf8')
    .replace('<!--OFFLINE_POLICY-->', () => policy)
    .replace(
      /<link rel="stylesheet" href="\/(src\/[\w-]+\.css)"\s*\/?>/g,
      (_, src) => '<style>' + readFileSync(new URL(src, import.meta.url), 'utf8') + '</style>',
    )
  if (html.includes('/src/') || !html.includes('<style>') || !html.includes('<!--CONTENT-->'))
    throw Error('Incomplete shared player template')
  const audio = `<audio id="soundtrack" preload="none" loop src="${soundtrack}"></audio>`
  return html.replace('<!--CONTENT-->', () => audio + entry)
}

// Both distribution formats ship the same classic worker.
export async function visionWorker() {
  const { build } = await import('esbuild')
  const result = await build({
    entryPoints: [fileURLToPath(new URL('src/vision-worker.js', import.meta.url))],
    format: 'iife',
    bundle: true,
    write: false,
    minify: true,
    target: 'es2020',
    legalComments: 'none',
  })
  return result.outputFiles[0].contents
}
