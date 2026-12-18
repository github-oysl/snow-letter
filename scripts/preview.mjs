import { preview } from 'vite'

for (const [name, port] of [['standalone', 4173], ['studio', 4174]]) {
  const server = await preview({
    root: 'apps/' + name,
    configFile: false,
    preview: { host: '127.0.0.1', port, strictPort: true },
  })
  console.log(name)
  server.printUrls()
}
