import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { WebGLRenderTarget } from 'three'
import { art, DOWNLOAD_BYTES, LATER_BYTES, VILLAGE_BYTES } from '../world/art/load'
import { useLoading } from '../world/art/progress'
import { picture } from '../world/Picture'
import { SOUND_BYTES } from '../sound/Sounds'
import { DETAIL, useLevel } from '../world/quality'
import { mirrorBytes } from '../world/square/air'
import { sunBytes } from '../world/square/sun'

export const wantsFrameRate = new URLSearchParams(location.search).has('fps')

/** For scripts/measure.mjs, scripts/cost.mjs and scripts/heaviest.mjs. */
const frames = window as unknown as { ledgerFrames?: number; ledgerScene?: THREE.Scene; ledgerInfo?: () => { calls: number; triangles: number }; ledgerGl?: THREE.WebGLRenderer; ledgerEye?: THREE.Camera }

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

/**
 * Asks the graphics card itself how long it worked on a frame. Chrome can tell on most computers, Firefox and phones mostly not.
 * The answer comes a few frames later, so questions wait in a row.
 */
function useCardTime(gl: THREE.WebGLRenderer): { before: () => void; after: () => void; times: number[] } {
  return useMemo(() => {
    const c = gl.getContext() as WebGL2RenderingContext
    const timer = c.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
    const asked: WebGLQuery[] = []
    const times: number[] = []
    let open = false
    return {
      times,
      before: () => {
        if (!timer) return
        while (asked[0] && c.getQueryParameter(asked[0], c.QUERY_RESULT_AVAILABLE)) {
          const q = asked.shift()!
          if (!c.getParameter(timer.GPU_DISJOINT_EXT)) times.push(Number(c.getQueryParameter(q, c.QUERY_RESULT)) / 1e6)
          c.deleteQuery(q)
        }
        if (asked.length > 6) return
        const q = c.createQuery()!
        c.beginQuery(timer.TIME_ELAPSED_EXT, q)
        asked.push(q)
        open = true
      },
      after: () => {
        if (open) c.endQuery(timer!.TIME_ELAPSED_EXT)
        open = false
      },
    }
  }, [gl])
}

/** A plain read-out for measuring on a real machine. Only with ?fps in the address. */
export function FrameRate() {
  const { gl, size, scene, camera } = useThree()
  const level = useLevel()
  const box = useRef<HTMLPreElement | null>(null)
  const times = useRef<number[]>([])
  const last = useRef(performance.now())
  const card = useCardTime(gl)

  useEffect(() => {
    const pre = document.createElement('pre')
    pre.id = 'fps'
    pre.style.cssText = 'position:fixed;left:8px;bottom:8px;margin:0;padding:6px 10px;z-index:30;background:#000c;color:#fff;font:13px/1.45 monospace;pointer-events:none;white-space:pre-wrap;max-width:46rem'
    document.body.append(pre)
    frames.ledgerScene = scene
    Object.assign(frames, { ledgerGl: gl, ledgerEye: camera, ledgerTarget: WebGLRenderTarget })
    frames.ledgerInfo = () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles })
    box.current = pre
    return () => pre.remove()
  }, [scene, gl, camera])

  // Round everything that is drawn: before the first pass, and after the last one in Picture.tsx.
  // On Low the page draws by itself, and something that runs after it would stop that. There the time is not taken.
  const { picture: whole } = DETAIL[level]
  useFrame(() => whole && card.before(), -10)
  useFrame(card.after, whole ? 10 : 0)
  useFrame(() => {
    const now = performance.now()
    times.current.push(now - last.current)
    last.current = now
    frames.ledgerFrames = (frames.ledgerFrames ?? 0) + 1
    const total = times.current.reduce((a, b) => a + b, 0)
    if (total < 2000 || !box.current) return
    const sorted = [...times.current].sort((a, b) => a - b)
    const slowest = sorted[Math.floor(sorted.length * 0.99)]!
    const work = card.times.splice(0).sort((a, b) => a - b)
    box.current.textContent = [
      `${((1000 * sorted.length) / total).toFixed(1)} fps, middle frame ${sorted[Math.floor(sorted.length / 2)]!.toFixed(1)} ms, slowest 1% ${slowest.toFixed(1)} ms${work.length ? `, graphics card ${work[Math.floor(work.length / 2)]!.toFixed(2)} ms` : ''}`,
      `${gl.info.render.calls} draw calls, ${Math.round(gl.info.render.triangles / 1000)}k triangles per frame, detail ${level}, ${Math.round(size.width * gl.getPixelRatio())} x ${Math.round(size.height * gl.getPixelRatio())} px`,
      `textures ${MB(textureBytes(gl))} on the card, screen buffers ${MB(picture.bytes)}, shadows and reflections outside ${MB(sunBytes() + mirrorBytes())}`,
      `download ${MB(downloaded())}: art before the start ${MB(DOWNLOAD_BYTES)}, the square ${MB(useLoading.getState().outside * VILLAGE_BYTES)} of ${MB(VILLAGE_BYTES)}, finer pictures ${MB(useLoading.getState().later)} of ${MB(LATER_BYTES)}, sounds ${MB(SOUND_BYTES)}`,
      gpuName(gl),
    ].join('\n')
    times.current = []
  })
  return null
}
