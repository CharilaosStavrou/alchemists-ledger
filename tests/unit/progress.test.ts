import { describe, expect, it } from 'vitest'
import { BALANCE, FIRST_POTIONS } from '../../src/data/balance'
import { scoreBrew } from '../../src/sim/scoring'
import { allFulfilled, deliver, newProgress, noteBrew, readRequests } from '../../src/state/progress'
import { carefulFever, carefulRust, carefulTonic } from './helpers'

/** Every one of the first three brings a letter back. */
const sent = (...what: Parameters<typeof deliver>) => deliver(...what)!

const good = { feverDraught: scoreBrew(carefulFever()), fieldTonic: scoreBrew(carefulTonic()), rustRemover: scoreBrew(carefulRust()) }
const bad = { ...good.feverDraught, quality: BALANCE.acceptFrom - 1 }

describe('progress', () => {
  it('starts with three open, unread requests', () => {
    const p = newProgress()
    expect(FIRST_POTIONS.map((id) => p.requests[id])).toEqual(Array(3).fill({ read: false, fulfilled: false }))
  })

  it('remembers that the requests were read', () => {
    expect(readRequests(newProgress()).requests.fieldTonic.read).toBe(true)
  })

  it('keeps the best quality and counts brews', () => {
    let p = noteBrew(newProgress(), good.feverDraught)
    p = noteBrew(p, bad)
    expect(p.notes.feverDraught).toEqual({ best: good.feverDraught.quality, brewed: 2 })
  })

  it('fulfils a request with a potion that is good enough', () => {
    const { progress, reply } = sent(newProgress(), good.feverDraught)
    expect(progress.requests.feverDraught.fulfilled).toBe(true)
    expect(reply).toMatchObject({ potion: 'feverDraught', accepted: true, extra: false })
  })

  it('answers a bad potion but leaves the request open, so it can be brewed again', () => {
    const first = sent(newProgress(), bad)
    expect(first.reply).toMatchObject({ accepted: false, grade: 'poor' })
    expect(first.progress.requests.feverDraught.fulfilled).toBe(false)
    expect(sent(first.progress, good.feverDraught).progress.requests.feverDraught.fulfilled).toBe(true)
  })

  it('reaches the closing moment once, on the third fulfilled request', () => {
    let p = newProgress()
    const closings: boolean[] = []
    for (const id of FIRST_POTIONS) {
      const r = sent(p, good[id])
      closings.push(r.closing)
      p = r.progress
    }
    expect(closings).toEqual([false, false, true])
    expect(allFulfilled(p)).toBe(true)
    const again = sent(p, good.feverDraught)
    expect(again.closing).toBe(false)
    expect(again.reply.extra).toBe(true)
  })

  it('does not reach the closing moment by sending one potion three times', () => {
    let p = newProgress()
    for (let i = 0; i < 3; i++) p = sent(p, good.fieldTonic).progress
    expect(allFulfilled(p)).toBe(false)
  })
})
