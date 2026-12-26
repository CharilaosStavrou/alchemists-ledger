/** Paints one sheet of old paper and hands it to the stylesheet as --paper-image. */
import { seeded } from '../world/models/random'

export function makePaper(): void {
  const size = 620
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  const r = seeded(1347)
  c.fillStyle = '#e4cf9f'
  c.fillRect(0, 0, size, size)
  // Blots wrap around the edges, so the sheet can repeat without a seam.
  const blot = (x: number, y: number, w: number, h: number, turn: number, style: string) => {
    c.fillStyle = style
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        c.beginPath()
        c.ellipse(x + dx, y + dy, w, h, turn, 0, Math.PI * 2)
        c.fill()
      }
  }
  c.filter = 'blur(14px)'
  for (let i = 0; i < 46; i++) blot(r() * size, r() * size, 20 + r() * 90, 14 + r() * 60, r() * 3, r() > 0.45 ? `rgba(150,102,44,${0.03 + r() * 0.06})` : `rgba(255,243,210,${0.05 + r() * 0.12})`)
  c.filter = 'none'
  // Fibres.
  for (let i = 0; i < 1500; i++) {
    const [x, y, a] = [r() * size, r() * size, r() * 6.3]
    const length = 3 + r() * 12
    c.strokeStyle = r() > 0.5 ? `rgba(110,70,28,${0.03 + r() * 0.07})` : `rgba(255,248,224,${0.05 + r() * 0.12})`
    c.lineWidth = 0.4 + r() * 0.8
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + Math.cos(a) * length * 0.5 + r() * 3, y + Math.sin(a) * length * 0.5 + r() * 3, x + Math.cos(a) * length, y + Math.sin(a) * length)
    c.stroke()
  }
  // Small brown spots of age.
  for (let i = 0; i < 60; i++) blot(r() * size, r() * size, 0.6 + r() * 2.2, 0.6 + r() * 1.8, r() * 3, `rgba(116,68,26,${0.08 + r() * 0.2})`)
  canvas.toBlob((blob) => {
    if (blob) document.documentElement.style.setProperty('--paper-image', `url(${URL.createObjectURL(blob)})`)
  })
}
