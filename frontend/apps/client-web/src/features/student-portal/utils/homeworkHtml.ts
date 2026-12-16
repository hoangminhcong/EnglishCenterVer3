import { toSafeHttpUrl } from '@english-center/utils'

const SAFE_COLOR_RE =
  /^(?:#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}%?(?:\s*,\s*|\s+)\d{1,3}%?(?:\s*,\s*|\s+)\d{1,3}%?(?:\s*(?:,|\/)\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)|hsla?\(\s*\d{1,3}(?:deg|rad|turn)?(?:\s*,\s*|\s+)\d{1,3}%(?:\s*,\s*|\s+)\d{1,3}%(?:\s*(?:,|\/)\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)|[a-z]{3,20})$/i

const IGNORED_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'img', 'meta', 'link', 'title', 'head',
])

const ALLOWED_TAGS = new Set([
  'p', 'div', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'ul', 'ol', 'li', 'span', 'h3', 'h4',
])

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function safeColor(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().replace(/\s*!important$/i, '')
  if (!value || !SAFE_COLOR_RE.test(value)) return ''
  const lower = value.toLowerCase()
  if (['transparent', 'inherit', 'initial', 'unset', 'currentcolor', 'windowtext', 'canvastext'].includes(lower)) {
    return ''
  }
  return value
}

function sanitizeInlineStyle(rawCss: string | null): string {
  if (!rawCss) return ''
  const kept: string[] = []
  for (const part of rawCss.split(';')) {
    const idx = part.indexOf(':')
    if (idx <= 0) continue
    const prop = part.slice(0, idx).trim().toLowerCase()
    const val = part.slice(idx + 1).trim().replace(/\s*!important$/i, '')
    if (!val) continue
    if (prop === 'color' || prop === 'background-color') {
      const color = safeColor(val)
      if (color) kept.push(prop + ':' + color)
    } else if (prop === 'font-weight') {
      const fw = val.toLowerCase()
      if (fw === 'bold' || fw === 'bolder' || (Number(fw) >= 600 && Number(fw) <= 900)) {
        kept.push('font-weight:700')
      }
    } else if (prop === 'font-style' && val.toLowerCase() === 'italic') {
      kept.push('font-style:italic')
    } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      const td = val.toLowerCase()
      const decs: string[] = []
      if (td.includes('underline')) decs.push('underline')
      if (td.includes('line-through')) decs.push('line-through')
      if (decs.length) kept.push('text-decoration:' + decs.join(' '))
    }
  }
  return kept.join(';')
}

function cleanNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.textContent ?? '')
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (IGNORED_TAGS.has(tag)) return ''
  if (tag === 'br') return '<br>'

  const styleCss = sanitizeInlineStyle(el.getAttribute('style'))
  const styleAttr = styleCss ? ' style="' + escapeHtml(styleCss) + '"' : ''
  const body = Array.from(el.childNodes, cleanNode).join('')

  if (tag === 'a') {
    const href = toSafeHttpUrl(el.getAttribute('href'))
    if (!href) return styleAttr ? '<span' + styleAttr + '>' + body + '</span>' : body
    return (
      '<a href="' +
      escapeHtml(href) +
      '" target="_blank" rel="noreferrer"' +
      styleAttr +
      '>' +
      body +
      '</a>'
    )
  }

  if (ALLOWED_TAGS.has(tag)) {
    return '<' + tag + styleAttr + '>' + body + '</' + tag + '>'
  }

  return styleAttr ? '<span' + styleAttr + '>' + body + '</span>' : body
}

export function isRichHomeworkHtml(raw: string): boolean {
  return /<\/?(?:p|div|br|span|b|strong|i|em|u|s|strike|ul|ol|li|a|h3|h4)\b[^>]*>/i.test(raw)
}

export function sanitizeStudentHomeworkHtml(raw: string): string {
  if (!raw.trim()) return ''
  if (typeof DOMParser === 'undefined') return escapeHtml(raw)
  const doc = new DOMParser().parseFromString(raw, 'text/html')
  return Array.from(doc.body.childNodes, cleanNode).join('')
}
