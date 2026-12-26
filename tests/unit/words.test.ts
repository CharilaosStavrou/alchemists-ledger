import { beforeEach, describe, expect, it } from 'vitest'
import { finishClosing, finishIntro, returnToTitle, startNewGame, useGame, wordsShowing, type GameState } from '../../src/state/game'

describe('words over the whole screen', () => {
  beforeEach(() => startNewGame())

  it('can only ever be one of the two, in every combination of game states', () => {
    for (const phase of ['title', 'intro', 'play'] as const)
      for (const closing of ['no', 'due', 'showing'] as const) {
        const shown = wordsShowing({ ...useGame.getState(), phase, closing } as GameState)
        if (phase === 'intro') expect(shown).toBe('intro')
        else expect(shown).toBe(phase === 'play' && closing === 'showing' ? 'closing' : null)
      }
  })

  it('a new game started right after the closing shows only the intro, and then nothing', () => {
    useGame.setState({ phase: 'play', closing: 'showing' })
    startNewGame()
    expect(wordsShowing(useGame.getState())).toBe('intro')
    expect(useGame.getState().closing).toBe('no')
    finishIntro()
    expect(wordsShowing(useGame.getState())).toBeNull()
  })

  it('going back to the title drops the closing for good', () => {
    useGame.setState({ phase: 'play', closing: 'showing' })
    returnToTitle()
    expect(useGame.getState().closing).toBe('no')
    useGame.setState({ phase: 'play' })
    expect(wordsShowing(useGame.getState())).toBeNull()
  })

  it('the closing ends when the player goes on', () => {
    useGame.setState({ phase: 'play', closing: 'showing' })
    finishClosing()
    expect(wordsShowing(useGame.getState())).toBeNull()
  })
})
