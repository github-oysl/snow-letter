import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { zipSync } from 'fflate'

mkdirSync('releases', { recursive: true })
function pack(name, files) {
  const bytes = zipSync(files, { level: 3 })
  const path = 'releases/' + name + '.zip'
  writeFileSync(path, bytes)
  console.log(path, bytes.length)
}

const site = 'apps/standalone/dist'
const files = {}
for (const entry of readdirSync(site, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  files[relative(site, path).split(sep).join('/')] = readFileSync(path)
}
pack('snow-letter-dist', files)

const studio = (name) => readFileSync('apps/studio/dist/' + name)
for (const suffix of ['', '-lite']) {
  pack('snow-letter-studio' + suffix, {
    'index.html': studio('index' + suffix + '.html'),
    'licenses.txt': studio('licenses.txt'),
    'README.txt': studio('README.txt'),
  })
}
