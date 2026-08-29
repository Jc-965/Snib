// Stage 2: make the body searchable. Pure string work, no DOM, no deps.
import type { Message } from '../model/index.js'

export interface Anchor {
  href: string
  label: string
}

export interface Normalized {
  /** Subject plus all body text, HTML-derived text first. */
  searchText: string
  /** Text that was visually prominent in the HTML (headings, big spans). */
  prominent: string[]
  /** Links found in the HTML body. */
  anchors: Anchor[]
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
}

export function decodeEntities(s: string): string {
  return s.replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ')
}

export function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/[ \t]+/g, ' ')
}

function collectProminent(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)) {
    out.push(stripTags(m[1] ?? '').trim())
  }
  for (const m of html.matchAll(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    out.push(stripTags(m[2] ?? '').trim())
  }
  for (const m of html.matchAll(
    /<(span|div|td|p)\b[^>]*font-size:\s*(\d+)px[^>]*>([\s\S]*?)<\/\1>/gi,
  )) {
    if (Number(m[2]) >= 20) out.push(stripTags(m[3] ?? '').trim())
  }
  return out.filter(Boolean)
}

function collectAnchors(html: string): Anchor[] {
  const out: Anchor[] = []
  for (const m of html.matchAll(
    /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const href = decodeEntities(m[1] ?? '')
    if (/^https?:\/\//i.test(href)) out.push({ href, label: stripTags(m[2] ?? '').trim() })
  }
  return out
}

export function normalize(message: Message): Normalized {
  const htmlText = message.html ? stripTags(message.html) : ''
  return {
    searchText: [message.subject, htmlText, message.text].filter(Boolean).join('\n'),
    prominent: message.html ? collectProminent(message.html) : [],
    anchors: message.html ? collectAnchors(message.html) : [],
  }
}
