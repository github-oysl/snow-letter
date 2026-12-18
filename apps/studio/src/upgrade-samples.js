// A replaced image can still have the original caption and template number.
// Only replace exact matches of the former built-in JPEGs in saved drafts.
const legacy = {
  1: '378c4b362e0f316bb32be448e881ed0db46b667ebd7f1be1ee4a5ececd753e68',
  3: 'dd3681bf50e79d92b471fd05b8ee5343c484041f3a2010df4bacb0f7489250e7',
  4: '482cff499b6e2cc7a8817c3a82608c1362c33558b1f0f99cb512bfddc893888f',
  5: '05543bd996208f8b05c8a3cd16d46db00172a8b6f7cefe0026475961575c2102',
  6: '338a0e01f1a7f6ec46203824029f45e7fb810cac8815b74c4394f1b022e6d609',
  7: '51d0e9183eebbc2d35bcfb32c237249ff39dea25cab5aaea14fb393cb5a8e1c7',
  8: 'f253d21b4824d76a011a225f111c74ac034da311188438fccfafb9f0999036ae',
  9: '4fb90c44dff5fb7b4725dc9cd75f93d3b4967d421d506a2bd3c12dee953f0d1f',
  10: '17fc602bce4532cbe74fc7e15fe100647fadbcea8063653ff7356a37d43bbb02',
  11: '2a985792843798bfdb0b0b903137b6f5a4aad0fb50c39f35f7f7607100a1e50b',
}

export async function upgradeSamples(draft, source) {
  if (!globalThis.crypto?.subtle) return
  const originals = [...source.gifts, ...source.photos]
  for (const entry of [...draft.gifts, ...draft.photos]) {
    const expected = legacy[entry.template]
    const replacement = originals[entry.template - 1]?.src
    if (
      !expected ||
      !replacement ||
      entry.src === replacement ||
      !entry.src?.startsWith('data:image/jpeg;')
    )
      continue
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(entry.src))
    const hex = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    if (hex === expected) entry.src = replacement
  }
}
