import { readdirSync, readFileSync, statSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import files from '../../src/world/art/files.json'
import { opened } from '../../src/world/art/opened'

const bytesOf = (b: Buffer): ArrayBuffer => new Uint8Array(b).buffer

describe('packed models', () => {
  const model = Buffer.from('glTF and everything after it. '.repeat(400))
  it('come out as they went in', async () => {
    expect(Buffer.from(await opened(bytesOf(gzipSync(model)))).equals(model)).toBe(true)
  })
  it('are left alone when the server has already unpacked them', async () => {
    const plain = bytesOf(model)
    expect(await opened(plain)).toBe(plain)
  })
  it('open in an older browser as well', async () => {
    vi.stubGlobal('DecompressionStream', undefined)
    expect(Buffer.from(await opened(bytesOf(gzipSync(model)))).equals(model)).toBe(true)
    vi.unstubAllGlobals()
  })
})

describe('the first load', () => {
  it('lists every file with its true size', () => {
    for (const list of [files.first, files.later, files.village]) for (const [name, size] of Object.entries(list)) expect(statSync(`public/art/${name}`).size, name).toBe(size)
  })
  it('leaves room for more villagers: well under 22 MB', () => {
    const sum = (list: Record<string, number>) => Object.values(list).reduce((a, b) => a + b, 0)
    const basis = readdirSync('public/basis').reduce((n, f) => n + statSync(`public/basis/${f}`).size, 0)
    expect((sum(files.first) + basis) / 1e6).toBeLessThan(20.5)
  })
  it('ships no model unpacked', () => {
    const all = (readdirSync('public/art', { recursive: true }) as string[]).filter((f) => /\.glb/.test(f))
    expect(all.filter((f) => !f.endsWith('.gz'))).toEqual([])
    for (const f of all) expect(gunzipSync(readFileSync(`public/art/${f}`)).subarray(0, 4).toString()).toBe('glTF')
  })
})
