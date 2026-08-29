// Corpus-driven precision/recall tests. Every .eml fixture carries an expected
// outcome in expected.json. The build fails if precision drops below 99% or
// recall below 90% (docs/PROJECT_PLAN and ARCHITECTURE testing strategy).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { simpleParser } from 'mailparser'
import { describe, expect, it } from 'vitest'
import { deliverable, extract, type Message, type Payload } from '../src/index.js'

const FIXTURES = join(import.meta.dirname, 'fixtures')
// All fixtures are dated around this moment (one is deliberately hours older).
const NOW = new Date('2026-08-28T19:05:00-07:00')

const expected: Record<string, Payload | null> = JSON.parse(
  readFileSync(join(FIXTURES, 'expected.json'), 'utf8'),
)

async function loadMessage(file: string): Promise<Message> {
  const parsed = await simpleParser(readFileSync(join(FIXTURES, file)))
  return {
    id: file,
    from: {
      name: parsed.from?.value[0]?.name ?? '',
      address: parsed.from?.value[0]?.address ?? '',
    },
    subject: parsed.subject ?? '',
    receivedAt: parsed.date ?? new Date(0),
    text: parsed.text ?? '',
    html: typeof parsed.html === 'string' ? parsed.html : undefined,
  }
}

function samePayload(a: Payload, b: Payload): boolean {
  if (a.kind === 'code' && b.kind === 'code') return a.value === b.value
  if (a.kind === 'magic-link' && b.kind === 'magic-link') return a.url === b.url
  return false
}

describe('extraction corpus', () => {
  it('meets the precision and recall bars', async () => {
    const files = readdirSync(FIXTURES).filter((f) => f.endsWith('.eml'))
    expect(files.length).toBe(Object.keys(expected).length)

    let truePositives = 0
    let falsePositives = 0
    let misses = 0
    const failures: string[] = []

    for (const file of files) {
      const want = expected[file] ?? null
      const message = await loadMessage(file)
      const result = extract(message, undefined, NOW)
      const got = deliverable(result)

      if (want && got && samePayload(want, got)) {
        truePositives++
      } else if (got) {
        falsePositives++
        failures.push(
          `MISFIRE ${file}: delivered ${JSON.stringify(got)}, expected ${JSON.stringify(want)}\n` +
            candidateDump(result),
        )
      } else if (want) {
        misses++
        failures.push(
          `MISS    ${file}: expected ${JSON.stringify(want)}\n` + candidateDump(result),
        )
      }
    }

    const fired = truePositives + falsePositives
    const wanted = Object.values(expected).filter(Boolean).length
    const precision = fired === 0 ? 1 : truePositives / fired
    const recall = truePositives / wanted

    console.log(
      `corpus: ${files.length} emails, ${wanted} payloads | ` +
        `precision ${(precision * 100).toFixed(1)}% recall ${(recall * 100).toFixed(1)}% | ` +
        `${truePositives} hit, ${falsePositives} misfired, ${misses} missed`,
    )
    if (failures.length) console.log(failures.join('\n'))

    expect(precision, 'precision must stay at or above 99%').toBeGreaterThanOrEqual(0.99)
    expect(recall, 'recall must stay at or above 90%').toBeGreaterThanOrEqual(0.9)
  })
})

function candidateDump(result: { candidates: { payload: Payload; confidence: number; evidence: string[] }[] }): string {
  if (!result.candidates.length) return '  (no candidates)'
  return result.candidates
    .slice(0, 4)
    .map(
      (c) =>
        `  ${c.confidence.toFixed(2)} ${JSON.stringify(c.payload)} [${c.evidence.join('; ')}]`,
    )
    .join('\n')
}
