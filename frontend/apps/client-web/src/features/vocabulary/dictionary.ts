let readings: Promise<Map<string, string>> | undefined
let parts: Promise<Map<string, string>> | undefined

async function loadDictionary(file: string) {
  const response = await fetch('/vocabulary/dictionary/' + file)
  if (!response.ok || !response.body) throw new Error('Chưa tải được từ điển.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  // Static hosts may already serve the .gz file with Content-Encoding: gzip.
  const text = bytes[0] === 0x1f && bytes[1] === 0x8b
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : new TextDecoder().decode(bytes)
  const entries = new Map<string, string>()
  for (const line of text.trimEnd().split(/\r?\n/)) {
    const tab = line.indexOf('\t')
    if (tab > 0) entries.set(line.slice(0, tab), line.slice(tab + 1))
  }
  return entries
}

function normalize(term: string) {
  return term.trim().toLowerCase().replaceAll('’', "'")
}

export async function lookupReadings(terms: string[]) {
  readings ??= loadDictionary('en_US.txt.gz').catch(error => { readings = undefined; throw error })
  const dictionary = await readings
  return Object.fromEntries(terms.map(term => {
    const key = normalize(term)
    const exact = dictionary.get(key)
    if (exact) return [term, exact]
    const sounds = key.split(/[\s‐‑-]+/).map(part => dictionary.get(part)?.split('/')[1])
    return [term, sounds.every(Boolean) ? '/' + sounds.join(' ') + '/' : '']
  }))
}

export async function lookupParts() {
  parts ??= loadDictionary('wordnet-pos.tsv.gz').catch(error => { parts = undefined; throw error })
  return parts
}
