import { safeLink } from './teacherWorkflow'

const SAFE_COLOR_RE =
  /^(?:#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}%?(?:\s*,\s*|\s+)\d{1,3}%?(?:\s*,\s*|\s+)\d{1,3}%?(?:\s*(?:,|\/)\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)|hsla?\(\s*\d{1,3}(?:deg|rad|turn)?(?:\s*,\s*|\s+)\d{1,3}%(?:\s*,\s*|\s+)\d{1,3}%(?:\s*(?:,|\/)\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)|[a-z]{3,20})$/i

const IGNORED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'img',
  'meta',
  'link',
  'title',
  'colgroup',
  'col',
  'head',
])

const STRUCTURAL_WHITESPACE_PARENTS = new Set([
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'ul',
  'ol',
  'google-sheets-html-origin',
])

const PRESERVED_BLOCK_OR_INLINE_TAGS = new Set([
  'p',
  'div',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'ul',
  'ol',
  'li',
])

type StyleRecord = {
  color?: string
  backgroundColor?: string
  fontWeight?: string
  fontStyle?: string
  textDecoration?: string
}

type SheetsStyleRun = {
  start: number
  style: StyleRecord | null
  linkUrl?: string
}

type SheetsLinkRun = {
  start: number
  url: string
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function safeColor(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().replace(/\s*!important$/i, '')
  if (!value || !SAFE_COLOR_RE.test(value)) return ''
  const lower = value.toLowerCase()
  if (
    lower === 'transparent' ||
    lower === 'inherit' ||
    lower === 'initial' ||
    lower === 'unset' ||
    lower === 'currentcolor' ||
    lower === 'windowtext' ||
    lower === 'canvastext'
  )
    return ''
  return value
}

function isDefaultBlack(color: string): boolean {
  const compact = color.toLowerCase().replaceAll(/\s+/g, '')
  return (
    compact === '#000' ||
    compact === '#000000' ||
    compact === '#000000ff' ||
    compact === 'black' ||
    compact === 'rgb(0,0,0)' ||
    compact === 'rgba(0,0,0,1)' ||
    compact === 'rgb(000)'
  )
}

function safeHighlight(raw: string | null | undefined): string {
  const color = safeColor(raw)
  if (!color) return ''
  const compact = color.toLowerCase().replaceAll(/\s+/g, '')
  if (
    compact === '#fff' ||
    compact === '#ffffff' ||
    compact === '#ffffffff' ||
    compact === 'white' ||
    compact === 'rgb(255,255,255)' ||
    compact === 'rgba(255,255,255,1)' ||
    compact === 'rgba(0,0,0,0)'
  )
    return ''
  return color
}

export function normalizeSafeHref(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  const withScheme = /^www\./i.test(trimmed) ? 'https://' + trimmed : trimmed
  const valid = safeLink(withScheme)
  if (!valid) return ''
  try {
    const parsed = new URL(valid)
    if (
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url')
      if (target) {
        const unwrapped = safeLink(target.trim())
        if (unwrapped) return unwrapped
      }
    }
  } catch {
    return valid
  }
  return valid
}

function parseStyleDeclarations(rawCss: string): StyleRecord {
  const out: StyleRecord = {}
  for (const part of rawCss.split(';')) {
    const idx = part.indexOf(':')
    if (idx <= 0) continue
    const prop = part.slice(0, idx).trim().toLowerCase()
    const val = part.slice(idx + 1).trim().replace(/\s*!important$/i, '')
    if (!val) continue
    if (prop === 'color') out.color = val
    else if (prop === 'background-color' || prop === 'background') out.backgroundColor = val
    else if (prop === 'font-weight') out.fontWeight = val
    else if (prop === 'font-style') out.fontStyle = val
    else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      out.textDecoration = out.textDecoration ? out.textDecoration + ' ' + val : val
    }
  }
  return out
}

function extractCssClassStyles(doc: Document): Map<string, StyleRecord> {
  const map = new Map<string, StyleRecord>()
  const styleEls = Array.from(doc.querySelectorAll('style'))
  for (const styleEl of styleEls) {
    const css = (styleEl.textContent ?? '')
      .replaceAll('<!--', ' ')
      .replaceAll('-->', ' ')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
    const ruleRe = /([^{}]+)\{([^{}]+)\}/g
    let match: RegExpExecArray | null
    while ((match = ruleRe.exec(css)) !== null) {
      const selectors = match[1].split(',')
      const decls = parseStyleDeclarations(match[2])
      if (Object.keys(decls).length === 0) continue
      for (const rawSel of selectors) {
        const sel = rawSel.trim()
        const clsMatch = sel.match(/^(?:[a-z0-9_-]+)?\.([a-z0-9_-]+)$/i)
        if (!clsMatch) continue
        const clsName = clsMatch[1]
        const prev = map.get(clsName) ?? {}
        map.set(clsName, { ...prev, ...decls })
      }
    }
  }
  return map
}

function styleRecordToCss(record: StyleRecord, options?: { skipBlack?: boolean; skipBg?: boolean }): string {
  const styles: string[] = []
  const color = safeColor(record.color)
  if (color && !(options?.skipBlack && isDefaultBlack(color))) {
    styles.push('color:' + color)
  }

  if (!options?.skipBg) {
    const bg = safeHighlight(record.backgroundColor)
    if (bg) styles.push('background-color:' + bg)
  }

  const fw = (record.fontWeight ?? '').trim().toLowerCase()
  if (fw === 'bold' || fw === 'bolder' || (Number(fw) >= 600 && Number(fw) <= 900)) {
    styles.push('font-weight:700')
  }

  if ((record.fontStyle ?? '').trim().toLowerCase() === 'italic') {
    styles.push('font-style:italic')
  }

  const td = (record.textDecoration ?? '').toLowerCase()
  const decs: string[] = []
  if (td.includes('underline')) decs.push('underline')
  if (td.includes('line-through')) decs.push('line-through')
  if (decs.length > 0) styles.push('text-decoration:' + decs.join(' '))

  return styles.join(';')
}

function readElementStyleRecord(el: Element, classStyles: Map<string, StyleRecord>): StyleRecord {
  const merged: StyleRecord = {}
  const classAttr = el.getAttribute('class') ?? ''
  for (const cls of classAttr.split(/\s+/)) {
    if (!cls) continue
    const rule = classStyles.get(cls)
    if (rule) Object.assign(merged, rule)
  }

  const inlineAttr = el.getAttribute('style')
  if (inlineAttr) {
    Object.assign(merged, parseStyleDeclarations(inlineAttr))
  }

  const htmlEl = el as HTMLElement
  if (htmlEl.style) {
    if (htmlEl.style.color) merged.color = htmlEl.style.color
    if (htmlEl.style.backgroundColor) merged.backgroundColor = htmlEl.style.backgroundColor
    if (htmlEl.style.fontWeight) merged.fontWeight = htmlEl.style.fontWeight
    if (htmlEl.style.fontStyle) merged.fontStyle = htmlEl.style.fontStyle
    const td = htmlEl.style.textDecoration || htmlEl.style.textDecorationLine
    if (td) merged.textDecoration = td
  }

  const legacyColor = el.getAttribute('color')
  if (legacyColor && !merged.color) {
    merged.color = legacyColor
  }

  return merged
}

function isExplicitlyNormalWeight(record: StyleRecord): boolean {
  const fw = (record.fontWeight ?? '').trim().toLowerCase()
  if (!fw) return false
  if (fw === 'normal' || fw === 'lighter') return true
  const num = Number(fw)
  return Number.isFinite(num) && num > 0 && num < 500
}

function parseJsonObjects(raw: string): Record<string, unknown>[] {
  const trimmed = raw.trim()
  if (!trimmed) return []

  const unwrap = (val: unknown): Record<string, unknown>[] => {
    if (Array.isArray(val)) {
      return val.filter(
        (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
      )
    }
    if (val && typeof val === 'object') {
      const rec = val as Record<string, unknown>
      if (Array.isArray(rec['1'])) {
        return rec['1'].filter(
          (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
        )
      }
      return [rec]
    }
    return []
  }

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) return unwrap(parsed)
    } catch {
      // Fall through to chunk parser
    }
  }

  const results: Record<string, unknown>[] = []
  const chunks = trimmed.split('\uee10')
  for (const chunk of chunks) {
    const part = chunk.trim()
    if (!part) continue
    try {
      const parsed = JSON.parse(part)
      const items = unwrap(parsed)
      if (items.length > 0) {
        results.push(...items)
        continue
      }
    } catch {
      // Fallback: scan balanced JSON objects inside chunk
    }
    let depth = 0
    let start = -1
    let inString = false
    let escaped = false
    for (let i = 0; i < part.length; i += 1) {
      const ch = part[i]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') {
        inString = true
      } else if (ch === '{') {
        if (depth === 0) start = i
        depth += 1
      } else if (ch === '}') {
        depth -= 1
        if (depth === 0 && start >= 0) {
          try {
            const parsed = JSON.parse(part.slice(start, i + 1))
            results.push(...unwrap(parsed))
          } catch {
            // Ignore malformed fragment
          }
          start = -1
        }
      }
    }
  }
  return results
}

function decodeSheetsColor(raw: unknown): string {
  if (typeof raw === 'string') return safeColor(raw)
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const hex = '#' + ((raw >>> 0) & 0xffffff).toString(16).padStart(6, '0')
    return hex
  }
  if (!raw || typeof raw !== 'object') return ''
  const obj = raw as Record<string, unknown>

  // Standard Google Sheets proto: {"1": 2, "2": 13369344} (RGB int) or {"1": 3, "2": themeIdx}
  if (obj['1'] === 2 && (typeof obj['2'] === 'number' || typeof obj['2'] === 'string')) {
    return decodeSheetsColor(obj['2'])
  }
  if (obj['1'] === 3 && typeof obj['2'] === 'number') {
    const themeMap: Record<number, string> = {
      2: '#4285f4',
      3: '#ea4335',
      4: '#fbbc04',
      5: '#34a853',
      6: '#ff6d01',
      7: '#46bdc6',
      8: '#1155cc',
    }
    return themeMap[obj['2']] ?? ''
  }

  if (obj.rgbColor && typeof obj.rgbColor === 'object') {
    return decodeSheetsColor(obj.rgbColor)
  }

  // Float/byte RGB object: {"red": 0.8, "green": 0, "blue": 0}
  if ('red' in obj || 'green' in obj || 'blue' in obj) {
    const toByte = (v: unknown) => {
      const n = typeof v === 'number' && Number.isFinite(v) ? v : 0
      const scaled = n > 1 ? Math.round(n) : Math.round(n * 255)
      return Math.max(0, Math.min(255, scaled)).toString(16).padStart(2, '0')
    }
    return '#' + toByte(obj.red) + toByte(obj.green) + toByte(obj.blue)
  }

  // Indexed RGB tuple: {"1": r, "2": g, "3": b}
  if (typeof obj['3'] === 'number') {
    const toByte = (v: unknown) => {
      const n = typeof v === 'number' && Number.isFinite(v) ? v : 0
      const scaled = n > 1 ? Math.round(n) : Math.round(n * 255)
      return Math.max(0, Math.min(255, scaled)).toString(16).padStart(2, '0')
    }
    return '#' + toByte(obj['1']) + toByte(obj['2']) + toByte(obj['3'])
  }

  if (obj['2'] && typeof obj['2'] === 'object') {
    return decodeSheetsColor(obj['2'])
  }

  return ''
}

function decodeSheetsUserFormat(raw: string | null): StyleRecord {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: StyleRecord = {}
    const color = decodeSheetsColor(parsed['14'])
    if (color && !isDefaultBlack(color)) out.color = color
    return out
  } catch {
    return {}
  }
}

function parseSheetsTextStyleRuns(raw: string | null): SheetsStyleRun[] {
  if (!raw) return []
  const objects = parseJsonObjects(raw)
  const runs: SheetsStyleRun[] = []
  for (let i = 0; i < objects.length; i += 1) {
    const obj = objects[i]
    const start = typeof obj['1'] === 'number' && Number.isFinite(obj['1']) ? obj['1'] : i === 0 ? 0 : -1
    if (start < 0) continue
    const fmt = obj['2']
    if (!fmt || typeof fmt !== 'object') {
      runs.push({ start, style: null })
      continue
    }
    const f = fmt as Record<string, unknown>
    const style: StyleRecord = {}
    const color = decodeSheetsColor(f['2'])
    if (color && !isDefaultBlack(color)) style.color = color
    if (f['5'] === 1 || f['5'] === true) style.fontWeight = '700'
    if (f['6'] === 1 || f['6'] === true) style.fontStyle = 'italic'
    const decs: string[] = []
    if (f['8'] === 1 || f['8'] === true) decs.push('underline')
    if (f['7'] === 1 || f['7'] === true) decs.push('line-through')
    if (decs.length > 0) style.textDecoration = decs.join(' ')

    let linkUrl = ''
    const linkField = f['9']
    if (typeof linkField === 'string') {
      linkUrl = normalizeSafeHref(linkField)
    } else if (linkField && typeof linkField === 'object') {
      const lf = linkField as Record<string, unknown>
      if (typeof lf['1'] === 'string') linkUrl = normalizeSafeHref(lf['1'])
      else if (typeof lf.uri === 'string') linkUrl = normalizeSafeHref(lf.uri)
    }

    runs.push({
      start,
      style: Object.keys(style).length > 0 ? style : null,
      linkUrl: linkUrl || undefined,
    })
  }
  return runs.sort((a, b) => a.start - b.start)
}

function parseSheetsHyperlinkRuns(raw: string | null): SheetsLinkRun[] {
  if (!raw) return []
  const objects = parseJsonObjects(raw)
  const runs: SheetsLinkRun[] = []
  for (let i = 0; i < objects.length; i += 1) {
    const obj = objects[i]
    const start = typeof obj['1'] === 'number' && Number.isFinite(obj['1']) ? obj['1'] : i === 0 ? 0 : -1
    if (start < 0) continue
    let url = ''
    if (typeof obj['2'] === 'string') {
      url = normalizeSafeHref(obj['2'])
    } else if (obj['2'] && typeof obj['2'] === 'object') {
      const nested = obj['2'] as Record<string, unknown>
      if (typeof nested['1'] === 'string') url = normalizeSafeHref(nested['1'])
      else if (typeof nested.uri === 'string') url = normalizeSafeHref(nested.uri)
    }
    runs.push({ start, url })
  }
  return runs.sort((a, b) => a.start - b.start)
}

function extractNodeTextWithBreaks(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (IGNORED_TAGS.has(tag)) return ''
  if (tag === 'br') return '\n'
  return Array.from(el.childNodes, extractNodeTextWithBreaks).join('')
}

function extractSheetsCellText(el: Element): string {
  const rawValue = el.getAttribute('data-sheets-value')
  if (rawValue) {
    try {
      const parsed = JSON.parse(rawValue) as Record<string, unknown>
      if (typeof parsed['2'] === 'string') return parsed['2']
    } catch {
      // Fall back to DOM text
    }
  }
  return extractNodeTextWithBreaks(el)
}

function renderTextWithBreaks(text: string): string {
  return escapeHtml(text).replaceAll('\r\n', '\n').replaceAll('\r', '\n').replaceAll('\n', '<br>')
}

function extractDomAnchorRuns(el: Element): SheetsLinkRun[] {
  const ranges: Array<{ start: number; end: number; url: string }> = []
  let offset = 0

  const walk = (node: Node, activeHref: string) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const content = node.textContent ?? ''
      if (content.length > 0) {
        if (activeHref) {
          ranges.push({ start: offset, end: offset + content.length, url: activeHref })
        }
        offset += content.length
      }
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const childEl = node as Element
    const tag = childEl.tagName.toLowerCase()
    if (IGNORED_TAGS.has(tag)) return
    if (tag === 'br') {
      offset += 1
      return
    }
    const nextHref =
      tag === 'a' ? normalizeSafeHref(childEl.getAttribute('href')) || activeHref : activeHref
    for (const child of Array.from(childEl.childNodes)) {
      walk(child, nextHref)
    }
  }

  walk(el, '')
  const runs: SheetsLinkRun[] = []
  for (const r of ranges) {
    runs.push({ start: r.start, url: r.url })
    runs.push({ start: r.end, url: '' })
  }
  return runs.sort((a, b) => a.start - b.start)
}

function extractDomStyleRuns(el: Element, classStyles: Map<string, StyleRecord>): SheetsStyleRun[] {
  const runs: SheetsStyleRun[] = []
  let offset = 0

  const walk = (node: Node, inherited: StyleRecord) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const content = node.textContent ?? ''
      if (content.length > 0) {
        const clean: StyleRecord = {}
        if (inherited.color && !isDefaultBlack(inherited.color)) clean.color = inherited.color
        if (inherited.fontWeight) clean.fontWeight = inherited.fontWeight
        if (inherited.fontStyle) clean.fontStyle = inherited.fontStyle
        if (inherited.textDecoration) clean.textDecoration = inherited.textDecoration
        runs.push({
          start: offset,
          style: Object.keys(clean).length > 0 ? clean : null,
        })
        offset += content.length
      }
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const childEl = node as Element
    const tag = childEl.tagName.toLowerCase()
    if (IGNORED_TAGS.has(tag)) return
    if (tag === 'br') {
      offset += 1
      return
    }
    const next: StyleRecord = { ...inherited }
    const rec = readElementStyleRecord(childEl, classStyles)
    if (rec.color) next.color = rec.color
    if (rec.fontWeight) {
      if (isExplicitlyNormalWeight(rec)) delete next.fontWeight
      else next.fontWeight = rec.fontWeight
    }
    if (rec.fontStyle) next.fontStyle = rec.fontStyle
    if (rec.textDecoration) next.textDecoration = rec.textDecoration
    if ((tag === 'b' || tag === 'strong') && !isExplicitlyNormalWeight(rec)) {
      next.fontWeight = '700'
    }
    if (tag === 'i' || tag === 'em') next.fontStyle = 'italic'
    if (tag === 'u') next.textDecoration = 'underline'
    if (tag === 's' || tag === 'strike') next.textDecoration = 'line-through'

    for (const child of Array.from(childEl.childNodes)) {
      walk(child, next)
    }
  }

  for (const child of Array.from(el.childNodes)) {
    walk(child, {})
  }
  return runs.sort((a, b) => a.start - b.start)
}

function renderGoogleSheetsRuns(
  el: Element,
  classStyles: Map<string, StyleRecord>,
): string | null {
  const rawStyleRuns = el.getAttribute('data-sheets-textstyleruns')
  const rawLinkRuns = el.getAttribute('data-sheets-hyperlinkruns')
  if (!rawStyleRuns && !rawLinkRuns) return null

  let styleRuns = parseSheetsTextStyleRuns(rawStyleRuns)
  const linkRuns = parseSheetsHyperlinkRuns(rawLinkRuns)

  // Merge any link URLs embedded inside textstyleruns field 9
  let combinedLinkRuns: SheetsLinkRun[] = [...linkRuns]
  if (combinedLinkRuns.length === 0) {
    for (const sr of styleRuns) {
      if (sr.linkUrl) {
        combinedLinkRuns.push({ start: sr.start, url: sr.linkUrl })
      } else if (combinedLinkRuns.length > 0 && combinedLinkRuns[combinedLinkRuns.length - 1].url) {
        combinedLinkRuns.push({ start: sr.start, url: '' })
      }
    }
    combinedLinkRuns.sort((a, b) => a.start - b.start)
  }

  // Hybrid fallback: if hyperlinkruns is absent but DOM contains <a> elements, extract their exact ranges
  if (!combinedLinkRuns.some((r) => Boolean(r.url)) && el.querySelector('a[href]')) {
    combinedLinkRuns = extractDomAnchorRuns(el)
  }

  // Hybrid fallback: if textstyleruns is absent but DOM contains styled spans/tags, extract their exact ranges
  if (!styleRuns.some((r) => r.style !== null)) {
    const domStyles = extractDomStyleRuns(el, classStyles)
    if (domStyles.some((r) => r.style !== null)) {
      styleRuns = domStyles
    }
  }

  const hasAnyStyle = styleRuns.some((r) => r.style !== null)
  const hasAnyLink = combinedLinkRuns.some((r) => Boolean(r.url))
  if (!hasAnyStyle && !hasAnyLink) return null

  const baseText = extractSheetsCellText(el)
  if (!baseText) return null

  const cellBaseStyle: StyleRecord = {
    ...decodeSheetsUserFormat(el.getAttribute('data-sheets-userformat')),
    ...readElementStyleRecord(el, classStyles),
  }
  delete cellBaseStyle.backgroundColor
  if (cellBaseStyle.color && isDefaultBlack(cellBaseStyle.color)) {
    delete cellBaseStyle.color
  }

  const boundaries = new Set<number>([0, baseText.length])
  for (const r of styleRuns) {
    if (r.start >= 0 && r.start <= baseText.length) boundaries.add(r.start)
  }
  for (const r of combinedLinkRuns) {
    if (r.start >= 0 && r.start <= baseText.length) boundaries.add(r.start)
  }
  const sorted = Array.from(boundaries).sort((a, b) => a - b)

  const getStyleAt = (pos: number): StyleRecord => {
    let active: StyleRecord | null = null
    let matched = false
    for (const r of styleRuns) {
      if (r.start <= pos) {
        active = r.style
        matched = true
      } else {
        break
      }
    }
    if (!matched) return cellBaseStyle
    return active ?? {}
  }

  const getLinkAt = (pos: number): string => {
    let active = ''
    for (const r of combinedLinkRuns) {
      if (r.start <= pos) active = r.url
      else break
    }
    return active
  }

  let html = ''
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i]
    const end = sorted[i + 1]
    if (end <= start) continue
    const slice = baseText.slice(start, end)
    if (!slice) continue

    const style = getStyleAt(start)
    const href = getLinkAt(start)
    const rendered = renderTextWithBreaks(slice)

    if (href) {
      // Avoid forcing Google Sheets' default link color/underline inline if standard, keep custom bold/italic/non-link color
      const linkStyle: StyleRecord = { ...style }
      if (linkStyle.color && linkStyle.color.toLowerCase() === '#1155cc') {
        delete linkStyle.color
      }
      const css = styleRecordToCss(linkStyle, { skipBlack: true, skipBg: true })
      const styleAttr = css ? ' style="' + escapeHtml(css) + '"' : ''
      html +=
        '<a href="' +
        escapeHtml(href) +
        '" target="_blank" rel="noreferrer"' +
        styleAttr +
        '>' +
        rendered +
        '</a>'
    } else {
      const css = styleRecordToCss(style, { skipBlack: true, skipBg: true })
      html += css ? '<span style="' + escapeHtml(css) + '">' + rendered + '</span>' : rendered
    }
  }

  return html
}

function cleanNode(node: Node, classStyles: Map<string, StyleRecord>): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const rawText = node.textContent ?? ''
    const parentTag =
      node.parentNode && node.parentNode.nodeType === Node.ELEMENT_NODE
        ? (node.parentNode as Element).tagName.toLowerCase()
        : ''
    if (STRUCTURAL_WHITESPACE_PARENTS.has(parentTag) && !rawText.trim()) {
      return ''
    }
    return escapeHtml(rawText)
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as Element
  const tag = el.tagName.toLowerCase()

  if (IGNORED_TAGS.has(tag)) return ''
  if (tag === 'br') return '<br>'

  // Handle Google Sheets rich-text + hyperlink runs directly when present
  if (el.hasAttribute('data-sheets-textstyleruns') || el.hasAttribute('data-sheets-hyperlinkruns')) {
    const sheetsHtml = renderGoogleSheetsRuns(el, classStyles)
    if (sheetsHtml !== null) return sheetsHtml
  }

  const record = readElementStyleRecord(el, classStyles)
  if (el.hasAttribute('data-sheets-userformat')) {
    const userFmt = decodeSheetsUserFormat(el.getAttribute('data-sheets-userformat'))
    if (userFmt.color && !record.color) record.color = userFmt.color
  }

  const isTableCell = tag === 'td' || tag === 'th'
  const isTableContainer =
    tag === 'table' || tag === 'thead' || tag === 'tbody' || tag === 'tfoot' || tag === 'tr'

  const styleCss = isTableContainer
    ? ''
    : styleRecordToCss(record, {
        skipBlack: isTableCell || tag === 'div' || tag === 'p',
        skipBg: isTableCell,
      })
  const styleAttr = styleCss ? ' style="' + escapeHtml(styleCss) + '"' : ''

  if (tag === 'tr') {
    const cells = Array.from(el.children).filter((child) => {
      const childTag = child.tagName.toLowerCase()
      return childTag === 'td' || childTag === 'th'
    })
    const rowBody =
      cells.length > 0
        ? cells
            .map((cell) => cleanNode(cell, classStyles))
            .filter(Boolean)
            .join(' ')
        : Array.from(el.childNodes, (child) => cleanNode(child, classStyles)).join('')
    if (!rowBody) return ''
    const tableParent = el.closest('table')
    const totalRows = tableParent ? tableParent.querySelectorAll('tr').length : 2
    return totalRows > 1 ? '<div>' + rowBody + '</div>' : rowBody
  }

  const body = Array.from(el.childNodes, (child) => cleanNode(child, classStyles)).join('')

  if (tag === 'a') {
    const href = normalizeSafeHref(el.getAttribute('href'))
    if (!href) return styleAttr ? '<span' + styleAttr + '>' + body + '</span>' : body
    const linkRecord = { ...record }
    if (linkRecord.color && isDefaultBlack(linkRecord.color)) delete linkRecord.color
    const linkCss = styleRecordToCss(linkRecord, { skipBlack: true })
    const linkStyleAttr = linkCss ? ' style="' + escapeHtml(linkCss) + '"' : ''
    return (
      '<a href="' +
      escapeHtml(href) +
      '" target="_blank" rel="noreferrer"' +
      linkStyleAttr +
      '>' +
      body +
      '</a>'
    )
  }

  // Google Docs / Sheets sometimes wrap copied content in <b style="font-weight:normal">
  if ((tag === 'b' || tag === 'strong') && isExplicitlyNormalWeight(record)) {
    return styleAttr ? '<span' + styleAttr + '>' + body + '</span>' : body
  }

  if (tag === 'font' || tag === 'span' || isTableCell) {
    const content = isTableCell ? body.replace(/^(?:[\r\n]+[ \t]*)+|(?:[ \t]*[\r\n]+)+$/g, '') : body
    return styleAttr ? '<span' + styleAttr + '>' + content + '</span>' : content
  }

  if (PRESERVED_BLOCK_OR_INLINE_TAGS.has(tag)) {
    return '<' + tag + styleAttr + '>' + body + '</' + tag + '>'
  }

  return styleAttr ? '<span' + styleAttr + '>' + body + '</span>' : body
}

export function sanitizeHomeworkHtml(rawHtml: string): string {
  if (!rawHtml.trim() || typeof DOMParser === 'undefined') return ''
  const parsed = new DOMParser().parseFromString(rawHtml, 'text/html')
  const classStyles = extractCssClassStyles(parsed)
  parsed.querySelectorAll('script,style,iframe,object,embed,svg,img').forEach((el) => el.remove())
  return Array.from(parsed.body.childNodes, (node) => cleanNode(node, classStyles))
    .join('')
    .replace(/^(?:[\r\n]+[ \t]*)+|(?:[ \t]*[\r\n]+)+$/g, '')
}

export function cleanHomeworkRoot(root: HTMLElement): string {
  const emptyStyles = new Map<string, StyleRecord>()
  return Array.from(root.childNodes, (node) => cleanNode(node, emptyStyles)).join('')
}

export function plainTextToHomeworkHtml(rawText: string): string {
  const normalized = rawText.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
  const urlRe = /(https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/gi
  let result = ''
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = urlRe.exec(normalized)) !== null) {
    const start = match.index
    if (start > lastIndex) {
      result += renderTextWithBreaks(normalized.slice(lastIndex, start))
    }
    const rawUrl = match[0]
    const href = normalizeSafeHref(rawUrl)
    if (href) {
      result +=
        '<a href="' +
        escapeHtml(href) +
        '" target="_blank" rel="noreferrer">' +
        escapeHtml(rawUrl) +
        '</a>'
    } else {
      result += escapeHtml(rawUrl)
    }
    lastIndex = start + rawUrl.length
  }
  if (lastIndex < normalized.length) {
    result += renderTextWithBreaks(normalized.slice(lastIndex))
  }
  return result
}

export function insertHtmlAtEditorSelection(root: HTMLElement, html: string): void {
  root.focus()
  const sel = window.getSelection()
  let range: Range
  if (sel && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
    range = sel.getRangeAt(0)
  } else {
    range = document.createRange()
    range.selectNodeContents(root)
    range.collapse(false)
  }
  range.deleteContents()
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  const fragment = tpl.content
  const lastNode = fragment.lastChild
  range.insertNode(fragment)
  if (lastNode && sel) {
    const after = document.createRange()
    after.setStartAfter(lastNode)
    after.collapse(true)
    sel.removeAllRanges()
    sel.addRange(after)
  }
}
