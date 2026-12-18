import { zipSync, strToU8 } from 'fflate'
self.onmessage = ({ data: { html, licenses, guide } }) => {
  const bytes = zipSync(
    { 'index.html': strToU8(html), 'licenses.txt': strToU8(licenses), 'README.txt': strToU8(guide) },
    { level: 1 },
  )
  self.postMessage(bytes, [bytes.buffer])
}
