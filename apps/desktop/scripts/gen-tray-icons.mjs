// Generates the menu-bar template icons: a latch track with a sliding knob.
// Knob right = watching, centered = reconnecting, left = off, left with a
// raised dot = error. Pure Node, no image deps: shapes are signed-distance
// functions rasterized with supersampling, then hand-encoded as PNG.
// Run: node scripts/gen-tray-icons.mjs   (writes src/renderer/assets/tray/)
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/renderer/assets/tray')
mkdirSync(OUT, { recursive: true })

// --- geometry (unit square) ---
const capsule = (px, py, ax, ay, bx, by, r) => {
  const abx = bx - ax
  const aby = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby)))
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby)) - r
}
const circle = (px, py, cx, cy, r) => Math.hypot(px - cx, py - cy) - r

function alphaAt(x, y, state) {
  const track = Math.abs(capsule(x, y, 0.2, 0.56, 0.8, 0.56, 0.15)) - 0.045
  const knobX = { connected: 0.8, reconnecting: 0.5, off: 0.2, error: 0.2 }[state]
  const knob = circle(x, y, knobX, 0.56, 0.105)
  let d = Math.min(track, knob)
  if (state === 'error') d = Math.min(d, circle(x, y, 0.8, 0.18, 0.085))
  const dim = state === 'reconnecting' || state === 'off' ? 0.55 : 1
  return d < 0 ? dim : 0
}

function raster(size, state) {
  const data = Buffer.alloc(size * size * 4)
  const SS = 4 // supersamples per axis
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let acc = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          acc += alphaAt((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, state)
        }
      }
      const i = (py * size + px) * 4
      data[i + 3] = Math.round((acc / (SS * SS)) * 255) // black + alpha: template image
    }
  }
  return data
}

// --- minimal PNG encoder ---
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, body) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(body.length)
  const typed = Buffer.concat([Buffer.from(type), body])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typed))
  return Buffer.concat([len, typed, crc])
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const state of ['connected', 'reconnecting', 'off', 'error']) {
  const name = `snib-${state}Template`
  writeFileSync(join(OUT, `${name}.png`), png(18, raster(18, state)))
  writeFileSync(join(OUT, `${name}@2x.png`), png(36, raster(36, state)))
  console.log(`wrote ${name}.png (+@2x)`)
}
