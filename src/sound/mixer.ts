/**
 * The mixing desk: one chain for music, one for the workshop and the village, one for the weather, and a limiter behind them all.
 * A browser allows sound only after the player has clicked or pressed a key, so nothing exists before that.
 */
import type { Settings } from '../save/save'
import { useSettings } from '../state/settings'
import files from './files.json'

export type SoundName = keyof typeof files
export type Bus = 'music' | 'effects' | 'weather'
/** On which side of the front door a sound is made. The other side hears it through the wall. */
export type Side = 'in' | 'out'
interface File {
  bytes: number
  seconds: number
  loop?: number[]
}
const FILES = files as Record<SoundName, File>

export interface Desk {
  ctx: BaseAudioContext
  buses: Record<Bus, GainNode>
  master: GainNode
  walls: Record<Side, Record<'effects' | 'weather', { filter: BiquadFilterNode; gain: GainNode }>>
}

/** What the wall and a closed door leave of a sound: how much of its strength, and nothing above so many hertz. */
export const THROUGH: Record<Side, { gain: number; dull: number }> = { in: { gain: 0.34, dull: 620 }, out: { gain: 0.5, dull: 1500 } }
const OPEN = 20000

/** Works with a real context and, for measuring, with one that only calculates. */
export function makeDesk(ctx: BaseAudioContext): Desk {
  const master = new GainNode(ctx, { gain: 0 })
  // A soft limiter: a storm at full volume next to a boiling pot must not crackle.
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 14, attack: 0.004, release: 0.22 })
  // Measured with scripts/listen.mjs: a quiet evening is easy to hear, and the loudest storm keeps a last bit of room.
  const last = new GainNode(ctx, { gain: 0.8 })
  const drive = new GainNode(ctx, { gain: 2 })
  master.connect(drive).connect(limiter).connect(last).connect(ctx.destination)
  const bus = () => {
    const g = new GainNode(ctx, { gain: 1 })
    g.connect(master)
    return g
  }
  const buses = { music: bus(), effects: bus(), weather: bus() }
  const wall = (side: Side, to: 'effects' | 'weather') => {
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: side === 'in' ? OPEN : THROUGH.out.dull, Q: 0.3 })
    const gain = new GainNode(ctx, { gain: side === 'in' ? 1 : THROUGH.out.gain })
    filter.connect(gain).connect(buses[to])
    return { filter, gain }
  }
  const side = (s: Side) => ({ effects: wall(s, 'effects'), weather: wall(s, 'weather') })
  return { ctx, master, buses, walls: { in: side('in'), out: side('out') } }
}

/** Where the ears are: 0 in the workshop, 1 in the square, and between the two while the door stands open. */
export function setOutside({ ctx, walls }: Desk, outside: number, now = false): void {
  for (const side of ['in', 'out'] as const) {
    const here = side === 'out' ? outside : 1 - outside
    const { gain, dull } = THROUGH[side]
    const [g, f] = [gain + (1 - gain) * here, dull * (OPEN / dull) ** here]
    for (const w of Object.values(walls[side])) {
      if (now) [w.gain.gain.value, w.filter.frequency.value] = [g, f]
      else {
        w.gain.gain.setTargetAtTime(g, ctx.currentTime, 0.05)
        w.filter.frequency.setTargetAtTime(f, ctx.currentTime, 0.05)
      }
    }
  }
}
/** Where a sound goes into the desk. Music has no side, and neither has what is meant to be heard the same everywhere. */
const entry = (d: Desk, bus: Bus, side?: Side): AudioNode => (side && bus !== 'music' ? d.walls[side][bus].filter : d.buses[bus])

/** What an ear hears as half is much less than half. */
const heard = (v: number): number => v * v

export function setVolumes({ buses, master, ctx }: Desk, s: Pick<Settings, 'muted' | 'volume' | 'music' | 'effects' | 'weather'>, now = false): void {
  const to = (g: GainNode, v: number) => (now ? (g.gain.value = v) : g.gain.setTargetAtTime(v, ctx.currentTime, 0.08))
  to(master, s.muted ? 0 : heard(s.volume))
  to(buses.music, heard(s.music))
  to(buses.effects, heard(s.effects))
  to(buses.weather, heard(s.weather))
}

let desk: Desk | null = null
export const deskNow = (): Desk | null => desk
const started = new Set<(d: Desk) => void>()
/** Runs as soon as there is sound, or at once when there already is. */
export function whenSound(f: (d: Desk) => void): () => void {
  if (desk) f(desk)
  else started.add(f)
  return () => void started.delete(f)
}

/** Waits for the first click, tap or key. Then opens the desk, and closes it for as long as the page is hidden. */
export function listenForStart(): () => void {
  if (typeof AudioContext === 'undefined') return () => {}
  const open = () => {
    if (!desk) {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      desk = makeDesk(ctx)
      setVolumes(desk, useSettings.getState())
      for (const f of started) f(desk)
      started.clear()
    }
    const ctx = desk.ctx as AudioContext
    if (ctx.state !== 'running' && document.visibilityState === 'visible') void ctx.resume()
  }
  const seen = () => {
    const ctx = desk?.ctx as AudioContext | undefined
    if (ctx) void (document.visibilityState === 'hidden' ? ctx.suspend() : ctx.resume())
  }
  const stop = useSettings.subscribe((s) => desk && setVolumes(desk, s))
  const gestures = ['pointerdown', 'keydown', 'touchend'] as const
  for (const g of gestures) window.addEventListener(g, open, { capture: true })
  document.addEventListener('visibilitychange', seen)
  return () => {
    stop()
    for (const g of gestures) window.removeEventListener(g, open, { capture: true })
    document.removeEventListener('visibilitychange', seen)
  }
}

const loaded = new Map<SoundName, Promise<AudioBuffer | null>>()
const ready = new Map<SoundName, AudioBuffer>()

/** Fetches a sound once. One that cannot be had stays silent, and the game goes on. */
export function load(name: SoundName, ctx: BaseAudioContext): Promise<AudioBuffer | null> {
  let p = loaded.get(name)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}sound/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ctx.decodeAudioData(b))
      .then((b) => (ready.set(name, b), b))
      .catch(() => null)
    loaded.set(name, p)
  }
  return p
}
/** Music is long. It is forgotten again after it has played. */
export function forget(name: SoundName): void {
  loaded.delete(name)
  ready.delete(name)
}

type Place = readonly [number, number, number]

const panner = (ctx: BaseAudioContext, [x, y, z]: Place, near: number): PannerNode =>
  new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: 1, positionX: x, positionY: y, positionZ: z })

export interface PlayOptions {
  bus?: Bus
  side?: Side
  /** Where in the room it comes from. Without a place it is simply there. */
  at?: Place | null
  gain?: number
  rate?: number
  /** Up to this distance it is as loud as it gets. */
  near?: number
  /** Everything above this many hertz is swallowed by a wall or by distance. */
  dull?: number
  delay?: number
}

/** Plays a sound once. */
export function shot(name: SoundName, { bus = 'effects', side, at = null, gain = 1, rate = 1, near = 1.4, dull, delay = 0 }: PlayOptions = {}, d = desk): AudioBufferSourceNode | null {
  if (!d) return null
  const buffer = ready.get(name)
  if (!buffer) return void load(name, d.ctx), null
  const { ctx } = d
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate })
  let end: AudioNode = source.connect(new GainNode(ctx, { gain }))
  if (dull) end = end.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: dull, Q: 0.3 }))
  if (at) end = end.connect(panner(ctx, at, near))
  end.connect(entry(d, bus, side))
  source.start(ctx.currentTime + delay)
  return source
}

/** A sound that goes on for as long as it is asked for. Silent ones are taken off the desk, so they cost nothing. */
export class Loop {
  private source: AudioBufferSourceNode | null = null
  private gain: GainNode | null = null
  private filter: BiquadFilterNode | null = null
  private place: PannerNode | null = null
  private quiet = 0

  private readonly name: SoundName
  private readonly options: PlayOptions

  constructor(name: SoundName, options: PlayOptions = {}) {
    this.name = name
    this.options = options
  }

  /** Called every frame with how loud it should be now. */
  set(d: Desk, wanted: number, dt: number, { rate, dull, at }: { rate?: number; dull?: number; at?: Place } = {}): void {
    const { ctx } = d
    const level = wanted * (this.options.gain ?? 1)
    if (!this.source) {
      if (level < 0.002) return
      const buffer = ready.get(this.name)
      if (!buffer) return void load(this.name, ctx)
      const [loopStart, loopEnd] = FILES[this.name].loop as [number, number]
      this.source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart, loopEnd, playbackRate: rate ?? 1 })
      this.gain = new GainNode(ctx, { gain: 0 })
      this.filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: dull ?? this.options.dull ?? 20000, Q: 0.3 })
      let end: AudioNode = this.source.connect(this.gain).connect(this.filter)
      const spot = at ?? this.options.at
      if (spot) end = end.connect((this.place = panner(ctx, spot, this.options.near ?? 1.4)))
      end.connect(entry(d, this.options.bus ?? 'effects', this.options.side))
      // Not all from the first sample, or two that belong together would walk in step.
      this.source.start(0, loopStart + Math.random() * (loopEnd - loopStart))
    }
    this.gain!.gain.setTargetAtTime(level, ctx.currentTime, 0.12)
    if (rate !== undefined) this.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.15)
    if (dull !== undefined) this.filter!.frequency.setTargetAtTime(dull, ctx.currentTime, 0.2)
    if (at && this.place) {
      this.place.positionX.setTargetAtTime(at[0], ctx.currentTime, 0.05)
      this.place.positionY.setTargetAtTime(at[1], ctx.currentTime, 0.05)
      this.place.positionZ.setTargetAtTime(at[2], ctx.currentTime, 0.05)
    }
    this.quiet = level < 0.002 ? this.quiet + dt : 0
    if (this.quiet > 1.5) this.stop()
  }

  stop(): void {
    this.source?.stop()
    this.source?.disconnect()
    this.source = this.gain = this.filter = this.place = null
    this.quiet = 0
  }
}

/** Puts the ears where the camera is. */
export function listenFrom({ ctx }: Desk, p: { x: number; y: number; z: number }, f: { x: number; y: number; z: number }): void {
  const l = ctx.listener
  // Firefox has only the older way.
  if (!l.positionX) {
    l.setPosition(p.x, p.y, p.z)
    l.setOrientation(f.x, f.y, f.z, 0, 1, 0)
    return
  }
  const t = ctx.currentTime
  for (const [param, v] of [[l.positionX, p.x], [l.positionY, p.y], [l.positionZ, p.z], [l.forwardX, f.x], [l.forwardY, f.y], [l.forwardZ, f.z]] as const) param.setTargetAtTime(v, t, 0.04)
}
