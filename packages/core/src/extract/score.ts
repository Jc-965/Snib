// Stage 4: add up weighted signals to a confidence from 0 to 1. A wrong delivery is worse than a
// missed one, so most negative signals weigh more than any positive one.
import type { Candidate } from '../model/index.js'
import type { CodeCandidate, LinkCandidate } from './candidates.js'

// Code-ish keywords. Shared with the prefilter.
export const KEYWORD =
  /code|verif\w*|sign[ -]?in|log[ -]?in|one[- ]time|\botp\b|passcode|password|\bpin\b|security|confirm\w*|authenticat\w*|authoriz\w*|2fa|验证|認證|认证/i

interface Signal {
  name: string
  weight: number
  test: (c: CodeCandidate) => boolean
}

const POSITIVE: Signal[] = [
  { name: 'keyword nearby', weight: 0.35, test: (c) => KEYWORD.test(c.window) },
  { name: 'keyword adjacent', weight: 0.15, test: (c) => KEYWORD.test(c.nearWindow) },
  { name: 'six digits', weight: 0.15, test: (c) => c.digits === 6 },
  { name: 'code-length digits', weight: 0.05, test: (c) => c.digits !== 6 && c.digits >= 4 && c.digits <= 8 },
  {
    name: 'letter-digit code shape',
    weight: 0.1,
    test: (c) => c.digits >= 2 && c.digits < 4 && /[A-Za-z]/.test(c.value) && c.value.length >= 5 && c.value.length <= 8,
  },
]

const NEGATIVE: Signal[] = [
  { name: 'price context', weight: 0.5, test: (c) => /[$€£]|price|total|balance|invoice|amount|due|billed|payment/i.test(c.window) },
  { name: 'order/tracking context', weight: 0.5, test: (c) => /order|tracking|shipment|package|delivery|shipped|arriv/i.test(c.window) },
  { name: 'phone context', weight: 0.5, test: (c) => /call|phone|dial|fax|\(\d{3}\)/i.test(c.window) },
  { name: 'address context', weight: 0.5, test: (c) => /address|street|\bave\b|avenue|blvd|suite|\bzip\b|\b[A-Z]{2} \d{5}\b/.test(c.window) },
  { name: 'promo context', weight: 0.5, test: (c) => /% ?off|discount|coupon|checkout|\bsale\b|promo|\bdeal\b/i.test(c.window) },
  { name: 'meeting context', weight: 0.5, test: (c) => /meeting|\broom\b|agenda|\bjoin\b|dial[- ]?in|invit/i.test(c.window) },
  { name: 'travel context', weight: 0.5, test: (c) => /flight|airline|booking|itinerar|depart|airport|reservation/i.test(c.window) },
  { name: 'case/ticket context', weight: 0.4, test: (c) => /\bcase\b|ticket|reference|\bref\b|issue #/i.test(c.window) },
  { name: 'account-ending context', weight: 0.3, test: (c) => /ending|ends in|last \d/i.test(c.window) },
  { name: 'looks like a year', weight: 0.5, test: (c) => /^(19|20)\d{2}$/.test(c.value) },
  { name: 'looks like a date', weight: 0.5, test: (c) => /^(19|20)\d{2}(0\d|1[0-2])([0-2]\d|3[01])$/.test(c.value) },
]

export function scoreCodes(
  candidates: CodeCandidate[],
  subject: string,
  prominent: string[],
): Candidate[] {
  const subjectHasKeyword = KEYWORD.test(subject)
  const scored = candidates.map((c) => {
    const evidence: string[] = []
    let confidence = 0
    for (const s of POSITIVE) {
      if (s.test(c)) {
        confidence += s.weight
        evidence.push(`+${s.weight} ${s.name}`)
      }
    }
    if (subjectHasKeyword) {
      confidence += 0.15
      evidence.push('+0.15 subject keyword')
    }
    if (prominent.some((p) => p.includes(c.original) || p.includes(c.value))) {
      confidence += 0.25
      evidence.push('+0.25 visually prominent')
    }
    if (candidates.length === 1) {
      confidence += 0.1
      evidence.push('+0.1 only candidate')
    }
    for (const s of NEGATIVE) {
      if (s.test(c)) {
        confidence -= s.weight
        evidence.push(`-${s.weight} ${s.name}`)
      }
    }
    return { payload: { kind: 'code' as const, value: c.value }, confidence, evidence }
  })

  // Real code emails almost always contain exactly one code. Two candidates
  // scoring alike means neither is trustworthy.
  const top = Math.max(...scored.map((c) => c.confidence), 0)
  if (scored.length > 1) {
    for (const c of scored) {
      if (top - c.confidence <= 0.15) {
        c.confidence -= 0.3
        c.evidence.push('-0.3 competing similar candidates')
      }
    }
  }
  for (const c of scored) c.confidence = clamp(c.confidence)
  return scored
}

/** Clamp to 0..1 and round so float drift never straddles the gate. */
function clamp(x: number): number {
  return Math.round(Math.max(0, Math.min(1, x)) * 100) / 100
}

const LINK_LABEL = /sign[ -]?in|log[ -]?in|login|verify|magic|confirm/i
const LINK_URL = /sign[_-]?in|log[_-]?in|verify|auth|magic|token|passwordless|callback|\bssb\b|\bsso\b|otp/i

export function scoreLinks(candidates: LinkCandidate[], subject: string): Candidate[] {
  const subjectHasKeyword = KEYWORD.test(subject) || /magic/i.test(subject)
  const scored = candidates.map((c) => {
    const evidence: string[] = []
    let confidence = 0
    if (LINK_LABEL.test(c.label)) {
      confidence += 0.4
      evidence.push('+0.4 sign-in link text')
    }
    if (LINK_URL.test(c.href)) {
      confidence += 0.3
      evidence.push('+0.3 sign-in URL')
    }
    if (subjectHasKeyword) {
      confidence += 0.15
      evidence.push('+0.15 subject keyword')
    }
    return { payload: { kind: 'magic-link' as const, url: c.href }, confidence, evidence }
  })
  const survivors = scored.filter((c) => c.confidence > 0)
  if (survivors.length === 1 && survivors[0]) {
    survivors[0].confidence += 0.1
    survivors[0].evidence.push('+0.1 only candidate link')
  }
  for (const c of survivors) c.confidence = clamp(c.confidence)
  return survivors
}
