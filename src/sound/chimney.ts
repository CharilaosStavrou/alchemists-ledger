/** Wind in the chimney: noise through two narrow pipes whose tone climbs with every gust. Made in code, because no recording follows the weather. */
import type { Desk } from './mixer'

export class Chimney {
  private readonly gain: GainNode
  private readonly pipes: BiquadFilterNode[]
  private readonly source: AudioBufferSourceNode
  private readonly desk: Desk

  constructor(desk: Desk, at: readonly [number, number, number]) {
    this.desk = desk
    const { ctx } = desk
    const seconds = 4
    const buffer = new AudioBuffer({ length: ctx.sampleRate * seconds, sampleRate: ctx.sampleRate })
    const data = buffer.getChannelData(0)
    let slow = 0
    for (let i = 0; i < data.length; i++) data[i] = (slow = slow * 0.6 + (Math.random() * 2 - 1) * 0.4)
    this.source = new AudioBufferSourceNode(ctx, { buffer, loop: true })
    this.gain = new GainNode(ctx, { gain: 0 })
    this.pipes = [new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 300, Q: 9 }), new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 470, Q: 14 })]
    const out = new PannerNode(ctx, { panningModel: 'equalpower', refDistance: 1.6, positionX: at[0], positionY: at[1], positionZ: at[2] })
    for (const p of this.pipes) this.source.connect(p).connect(this.gain)
    this.gain.connect(out).connect(desk.walls.in.weather.filter)
    this.source.start()
  }

  /** `gust` from 0 to 1. Below a stiff breeze a chimney says nothing. */
  set(gust: number): void {
    const t = this.desk.ctx.currentTime
    const k = Math.max(0, gust - 0.22) / 0.78
    this.gain.gain.setTargetAtTime(k * k * 1.5, t, 0.5)
    this.pipes[0]!.frequency.setTargetAtTime(230 + gust * 210, t, 0.6)
    this.pipes[1]!.frequency.setTargetAtTime(390 + gust * 330, t, 0.8)
  }
}
