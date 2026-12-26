import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { useLevel } from '../world/quality'

export const wantsFrameRate = new URLSearchParams(location.search).has('fps')

const frames = window as unknown as { ledgerFrames?: number }

function gpuName(gl: THREE.WebGLRenderer): string {
  const context = gl.getContext()
  const info = context.getExtension('WEBGL_debug_renderer_info')
  return String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER))
}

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
      gpuName(gl),
    ].join('\n')
    times.current = []
  })
  return null
}
