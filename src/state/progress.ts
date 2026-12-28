import { BALANCE, POTION_IDS, type Grade, type PotionId } from '../data/balance'
import { gradeOf, type BrewReport } from '../sim/scoring'

export interface Progress {
  /** `sent` is the best quality that was delivered. Saves from before it was kept do not have it. */
  requests: Record<PotionId, { read: boolean; fulfilled: boolean; sent?: number }>
  notes: Record<PotionId, { best: number; brewed: number }>
}

export interface Reply {
  potion: PotionId
  grade: Grade
  quality: number
  /** Good enough to fulfil the request. */
  accepted: boolean
  /** Sent after the request was already fulfilled. */
  extra: boolean
  /** The silver that came with it, and what the bottle has taught him. */
  pennies?: number
  points?: number
  /** He gave it to Bram himself. */
  inPerson?: boolean
}

const forEachPotion = <T>(make: () => T): Record<PotionId, T> =>
  Object.fromEntries(POTION_IDS.map((id) => [id, make()])) as Record<PotionId, T>

export const newProgress = (): Progress => ({
  requests: forEachPotion(() => ({ read: false, fulfilled: false })),
  notes: forEachPotion(() => ({ best: 0, brewed: 0 })),
})

export const allFulfilled = (p: Progress): boolean => POTION_IDS.every((id) => p.requests[id].fulfilled)
export const nextOpenRequest = (p: Progress): PotionId | null => POTION_IDS.find((id) => !p.requests[id].fulfilled) ?? null
export const requestsRead = (p: Progress): boolean => POTION_IDS.every((id) => p.requests[id].read)

export function readRequests(p: Progress): Progress {
  const requests = { ...p.requests }
  for (const id of POTION_IDS) requests[id] = { ...requests[id], read: true }
  return { ...p, requests }
}

/** How good the best potion was that a villager received, or null when none has come. Older saves only know the best that was brewed. */
export function received(p: Progress, id: PotionId): Grade | null {
  const { sent, fulfilled } = p.requests[id]
  if (sent !== undefined) return gradeOf(sent)
  return fulfilled ? gradeOf(Math.max(BALANCE.acceptFrom, p.notes[id].best)) : null
}

/** Writes a bottled potion into the Ledger's notes. */
export function noteBrew(p: Progress, r: BrewReport): Progress {
  const old = p.notes[r.potion]
  return { ...p, notes: { ...p.notes, [r.potion]: { best: Math.max(old.best, r.quality), brewed: old.brewed + 1 } } }
}

export function deliver(p: Progress, r: BrewReport): { progress: Progress; reply: Reply; closing: boolean } {
  const request = p.requests[r.potion]
  const accepted = r.quality >= BALANCE.acceptFrom
  const kept = { read: accepted || request.read, fulfilled: accepted || request.fulfilled, sent: Math.max(request.sent ?? 0, r.quality) }
  const progress: Progress = { ...p, requests: { ...p.requests, [r.potion]: kept } }
  return {
    progress,
    reply: { potion: r.potion, grade: gradeOf(r.quality), quality: r.quality, accepted, extra: request.fulfilled },
    closing: allFulfilled(progress) && !allFulfilled(p),
  }
}
