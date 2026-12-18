import { defineConfig } from 'vite'
import { cpSync, existsSync, readdirSync } from 'node:fs'
import { assetsDir, playerPage, visionWorker } from '@snow-letter/player/build'

const custom = existsSync('content/story.json')
export default defineConfig({
  publicDir: custom ? 'content' : '../../examples/winter',
  define: { __SNOW_SAMPLE__: JSON.stringify(!custom) },
  plugins: [
    {
      name: 'snow-letter-player',
      transformIndexHtml: {
        order: 'pre',
        handler: (entry) => playerPage({ entry: entry.trim() }),
      },
      // Keep the same relative URLs for the dev server and deployed subdirectories.
      async generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'vision/detect.js', source: await visionWorker() })
      },
      configureServer(server) {
        server.middlewares.use('/vision/detect.js', async (_, res, next) => {
          try {
            res.setHeader('Content-Type', 'text/javascript')
            res.end(await visionWorker())
          } catch (error) {
            next(error)
          }
        })
        const paths = new Set(
          readdirSync(assetsDir, { recursive: true }).map(
            (name) => '/' + name.replaceAll('\\', '/'),
          ),
        )
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0]
          if (paths.has(path)) req.url = '/@fs/' + assetsDir + req.url.slice(1)
          next()
        })
      },
      writeBundle({ dir }) {
        cpSync(assetsDir, dir, { recursive: true })
        for (const name of ['LICENSE', 'NOTICE']) cpSync('../../' + name, dir + '/' + name)
        for (const font of ['klee-one', 'nanum-pen-script', 'allura']) {
          cpSync(
            new URL(import.meta.resolve('@fontsource/' + font + '/LICENSE')),
            dir + '/' + font + '-license.txt',
          )
        }
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three'
        },
      },
    },
  },
})
