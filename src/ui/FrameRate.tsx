import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { art, DOWNLOAD_BYTES, LATER_BYTES } from '../world/art/load'
import { useLoading } from '../world/art/progress'
import { picture } from '../world/Picture'
import { useLevel } from '../world/quality'

export const wantsFrameRate = new URLSearchParams(location.search).has('fps')

const frames = window as unknown as { ledgerFrames?: number }

function gpuName(gl: THREE.WebGLRenderer): string {
  const context = gl.getContext()
  const info = context.getExtension('WEBGL_debug_renderer_info')
  return String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER))
}

const MB = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

/** Bytes of the pictures that are on the graphics card right now. */
function textureBytes(gl: THREE.WebGLRenderer): number {
  let sum = 0
  for (const t of [...Object.values(art().pictures), art().probe]) {
    if (!(gl.properties.get(t) as { __webglTexture?: unknown }).__webglTexture) continue
    const small = (t.mipmaps ?? []) as { data?: ArrayBufferView }[]
    const image = t.image as { width: number; height: number }
    sum += small[0]?.data ? small.reduce((n, m) => n + m.data!.byteLength, 0) : image.width * image.height * 4 * 1.33
  }
  return sum
}

/** What the browser really fetched for this page, compressed as it travelled. */
const downloaded = () => performance.getEntriesByType('resource').reduce((n, e) => n + (e as PerformanceResourceTiming).encodedBodySize, 0)

/** A plain read-out for measuring on a real machine. Only with ?fps in the address. */
export function FrameRate() {
  const { gl, size } = useThree()
  const level = useLevel()
  const box = useRef<HTMLPreElement | null>(null)
  const times = useRef<number[]>([])
  const last = useRef(performance.now())

  useEffect(() => {
    const pre = document.createElement('pre')
    pre.id = 'fps'
    pre.style.cssText = 'position:fixed;left:8px;bottom:8px;margin:0;padding:6px 10px;z-index:30;background:#000c;color:#fff;font:13px/1.45 monospace;pointer-events:none;white-space:pre-wrap;max-width:46rem'
    document.body.append(pre)
    box.current = pre
    return () => pre.remove()
  }, [])

  useFrame(() => {
    const now = performance.now()
    times.current.push(now - last.current)
    last.current = now
    frames.ledgerFrames = (frames.ledgerFrames ?? 0) + 1
    const total = times.current.reduce((a, b) => a + b, 0)
    if (total < 2000 || !box.current) return
    const sorted = [...times.current].sort((a, b) => a - b)
    const slowest = sorted[Math.floor(sorted.length * 0.99)]!
    box.current.textContent = [
      `${((1000 * sorted.length) / total).toFixed(1)} fps, middle frame ${sorted[Math.floor(sorted.length / 2)]!.toFixed(1)} ms, slowest 1% ${slowest.toFixed(1)} ms`,
      `${gl.info.render.calls} draw calls, ${Math.round(gl.info.render.triangles / 1000)}k triangles per frame, detail ${level}, ${Math.round(size.width * gl.getPixelRatio())} x ${Math.round(size.height * gl.getPixelRatio())} px`,
      `textures ${MB(textureBytes(gl))} on the card, screen buffers ${MB(picture.bytes)}`,
      `download ${MB(downloaded())}: art before the start ${MB(DOWNLOAD_BYTES)}, after it ${MB(useLoading.getState().later)} of ${MB(LATER_BYTES)}`,
      gpuName(gl),
    ].join('\n')
    times.current = []
  })
  return null
}
