import { expect, type Page } from '@playwright/test'

/** Plays the game the way a person does: real keys, and only what the screen shows. */
export class Player {
  readonly page: Page
  /** What stood on the last bottle. */
  label = ''
  private readonly down = new Set<string>()

  constructor(page: Page) {
    this.page = page
  }

  async open({ save = null as string | null, settings = {} } = {}) {
    await this.page.addInitScript(
      ([saved, chosen]) => {
        if (sessionStorage.getItem('prepared')) return
        sessionStorage.setItem('prepared', 'yes')
        localStorage.setItem('alchemists-ledger/settings', chosen!)
        if (saved) localStorage.setItem('alchemists-ledger/save', saved)
      },
      [save, JSON.stringify({ quality: 'low', sensitivity: 1, textSize: 'normal', reducedMotion: false, ...settings })] as const,
    )
    // ?debug only lets the test read where the player stands, to steer by.
    await this.page.goto('/?debug')
    await expect(this.page.locator('.loading')).toHaveClass(/is-done/, { timeout: 60_000 })
  }

  async newGame() {
    await this.page.getByRole('button', { name: 'New game' }).click()
    await this.page.getByRole('button', { name: 'Turn the page' }).click()
    await this.page.getByRole('button', { name: 'Turn the page' }).click()
    await this.page.getByRole('button', { name: 'Begin' }).click()
    await expect(this.page.locator('.game')).toHaveAttribute('data-phase', 'play')
  }

  private where() {
    return this.page.evaluate(() => {
      const { player, view, useGame } = (window as unknown as { ledger: { player: { x: number; z: number }; view: { yaw: number }; useGame: { getState(): { near: string | null } } } }).ledger
      return { x: player.x, z: player.z, yaw: view.yaw, near: useGame.getState().near }
    })
  }

  private async press(keys: string[]) {
    for (const k of this.down) if (!keys.includes(k)) {
      await this.page.keyboard.up(k)
      this.down.delete(k)
    }
    for (const k of keys) if (!this.down.has(k)) {
      await this.page.keyboard.down(k)
      this.down.add(k)
    }
  }

  /** Holds the keys that point most nearly at the goal, and corrects on the way. */
  private async walk(goal: { x: number; z: number }, near: string | null, close: number) {
    for (let i = 0; i < 700; i++) {
      const p = await this.where()
      const dx = goal.x - p.x
      const dz = goal.z - p.z
      if (Math.hypot(dx, dz) < close || (near && p.near === near && (['bram', 'elsa', 'marta', 'table'].includes(near) || Math.hypot(dx, dz) < 0.75))) {
        await this.press([])
        return
      }
      const forward = -dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw)
      const side = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)
      const reach = Math.hypot(forward, side)
      const keys: string[] = []
      if (forward / reach > 0.38) keys.push('w')
      if (forward / reach < -0.38) keys.push('s')
      if (side / reach > 0.38) keys.push('d')
      if (side / reach < -0.38) keys.push('a')
      await this.press(keys)
      await this.page.waitForTimeout(40)
    }
    throw new Error(`never reached ${JSON.stringify(goal)}`)
  }

  /** Along a few points in the square, where walls would be in the way of a straight line. */
  async along(...points: readonly (readonly [number, number])[]) {
    for (const [x, z] of points) await this.walk({ x, z }, null, 0.4)
  }

  /** Into the smithy and after Bram, until he is within reach. His work takes him from one end to the other. */
  async toBram() {
    const ways = [[[-3.4, 11.3]], [[-4.8, 11.2], [-6.6, 11.2]], [[-4.8, 11.2], [-4.9, 13.2], [-6.2, 13.6]]] as const
    for (let i = 0; i < 12; i++) {
      const at = await this.page.evaluate(() => (window as unknown as { ledger: { bram: { x: number; z: number } } }).ledger.bram)
      const far = (way: (typeof ways)[number]) => Math.hypot(way.at(-1)![0] - at.x, way.at(-1)![1] - at.z)
      const way = ways.reduce<(typeof ways)[number]>((best, w) => (far(w) < far(best) ? w : best), ways[0])
      for (const [x, z] of way) await this.walk({ x, z }, 'bram', 0.4)
      if ((await this.where()).near === 'bram') return
      await this.along([-4.9, 11.6])
    }
    throw new Error('Bram was never near enough')
  }

  /** After Elsa or Marta, until she is within reach. Both walk about all day, so he goes to where she is now, over the open ground. */
  async toWoman(who: 'elsa' | 'marta') {
    const open = who === 'elsa' ? ([9.6, 7.6] as const) : ([8.9, 18.6] as const)
    for (let i = 0; i < 30; i++) {
      await this.along(open)
      for (let k = 0; k < 40; k++) {
        const { near, x, z } = await this.where()
        if (near === who) return
        const at = await this.page.evaluate((id) => (window as unknown as { ledger: { people: Record<string, { x: number; z: number; indoors: boolean }> } }).ledger.people[id]!, who)
        const far = Math.hypot(at.x - x, at.z - z)
        if (at.indoors || far > 6) break
        // A step toward her, and then he looks again.
        await this.step({ x: at.x, z: at.z })
      }
    }
    throw new Error(`${who} was never near enough`)
  }

  /** Before the open shutters of Tobias or Rowan, and there he waits until somebody looks up. */
  async toCounter(who: 'tobias' | 'rowan') {
    await this.walk(who === 'tobias' ? { x: 12.6, z: 9.4 } : { x: 12.5, z: 16 }, null, 0.3)
    await expect.poll(async () => (await this.where()).near, { timeout: 40_000 }).toBe(who)
  }

  /** One short step in that direction. Whatever stands in the way stops him, as it would stop anybody. */
  private async step(goal: { x: number; z: number }) {
    const p = await this.where()
    const [dx, dz] = [goal.x - p.x, goal.z - p.z]
    const [forward, side] = [-dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw), dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)]
    const reach = Math.hypot(forward, side) || 1
    await this.press([...(forward / reach > 0.38 ? ['w'] : forward / reach < -0.38 ? ['s'] : []), ...(side / reach > 0.38 ? ['d'] : side / reach < -0.38 ? ['a'] : [])])
    await this.page.waitForTimeout(120)
    await this.press([])
  }

  /** To Marta's table, and down on the bench. */
  async toTable() {
    const zone = await this.page.evaluate(() => (window as unknown as { ledger: { STATIONS: Record<string, { zone: { x: number; z: number } }> } }).ledger.STATIONS.table!.zone)
    await this.along([8.9, 18.2])
    await this.walk(zone, 'table', 0.3)
    await this.page.keyboard.press('e')
  }

  /** Out of the front door, or in again. */
  async through(way: 'out' | 'in') {
    const out = way === 'out'
    if (out) await this.page.waitForFunction(() => (window as unknown as { ledger: { useGame: { getState(): { squareReady: boolean } } } }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
    await this.walk(out ? { x: -0.55, z: 2.3 } : { x: -0.55, z: 4.3 }, out ? 'door' : 'home', 0.3)
    await expect(this.page.locator('.prompt')).toContainText(out ? 'Go outside' : 'Go in')
    await this.page.keyboard.press('e')
    await this.page.waitForFunction((to) => {
      const s = (window as unknown as { ledger: { useGame: { getState(): { place: string; passing: unknown } } } }).ledger.useGame.getState()
      return s.place === to && !s.passing
    }, out ? 'square' : 'workshop', { timeout: 30_000 })
  }

  async goTo(station: string) {
    const goal = await this.page.evaluate((id) => (window as unknown as { ledger: { STATIONS: Record<string, { zone: { x: number; z: number } }> } }).ledger.STATIONS[id]!.zone, station)
    const from = await this.where()
    if (Math.hypot(goal.x - from.x, goal.z - from.z) > 3.2) await this.walk({ x: 0, z: 0 }, null, 0.6)
    await this.walk(goal, station, 0.3)
    await expect(this.page.locator('.prompt')).toBeVisible()
    await this.page.keyboard.press('e')
  }

  key = (k: string) => this.page.keyboard.press(k)
  stepBack = async () => {
    await this.key('Escape')
    await expect(this.page.locator('.bench')).toHaveCount(0)
  }
  tool = (name: string | RegExp) => this.page.locator('.tools').getByRole('button', { name })
  temperature = async () => Number(await this.page.locator('.reading').getAttribute('aria-valuenow'))

  async readLetters() {
    await this.goTo('desk')
    await expect(this.page.getByRole('dialog', { name: 'The Ledger' })).toContainText('Marta, innkeeper')
    await this.key('Tab')
  }

  /** `measures` for one bottle. For several he takes as many times more. */
  async take(jar: number, measures: number, bottles = 1) {
    await this.goTo('shelf')
    await expect(this.page.locator('.jars')).toBeVisible()
    await this.key(String(jar))
    for (let n = 3; n < measures; n++) await this.key('ArrowRight')
    for (let n = 1; n < bottles; n++) await this.key('b')
    await this.key('e')
    await expect(this.page.locator('.bench .says')).toContainText('Your hands are full')
    await this.stepBack()
  }

  async grindTo(fineness: number) {
    await this.goTo('mortar')
    await this.tool('Tip it in').waitFor()
    await this.key('e')
    const grains = this.page.locator('.grains')
    await expect(grains).toBeVisible()
    await this.page.keyboard.down('Space')
    await expect.poll(async () => Number(await grains.getAttribute('data-fineness')), { intervals: [50], timeout: 60_000 }).toBeGreaterThan(fineness)
    await this.page.keyboard.up('Space')
    await this.key('e')
    await this.stepBack()
  }

  /** Big fire first, then just enough wood to stay between the two marks. */
  async simmer(water: number, low: number, high: number) {
    await this.goTo('cauldron')
    await this.tool('Tip in').waitFor()
    await this.key('2')
    for (let i = 0; i < water; i++) await this.key('1')
    const ready = this.page.locator('.tools .board.main', { hasText: 'Ladle out' })
    const wood = this.page.getByRole('meter', { name: 'Wood on the fire' })
    const holding = high > 95 ? 3.2 : 2
    for (let i = 0; i < 240 && !(await ready.count()); i++) {
      const temp = await this.temperature()
      const logs = Number(await wood.getAttribute('aria-valuenow'))
      const wanted = temp < low - 14 ? 5 : temp < low ? holding + 0.8 : temp > high ? holding - 1 : holding
      if (logs < wanted - 0.5) await this.key('3')
      else if (logs > wanted + 0.5) await this.key('4')
      else await this.page.waitForTimeout(300)
    }
    await expect(ready).toHaveCount(1)
    await this.key('e')
    await this.stepBack()
  }

  /** One look at the fire: a log more or a log less, so that it stays between the two marks. */
  private async tend(low: number, high: number, holding: number, most = 5) {
    const temp = await this.temperature()
    const logs = Number(await this.page.getByRole('meter', { name: 'Wood on the fire' }).getAttribute('aria-valuenow'))
    const wanted = temp < low - 14 ? most : temp < low ? holding + 0.8 : temp > high ? holding - 1.2 : holding
    if (logs < wanted - 0.5) await this.key('3')
    else if (logs > wanted + 0.5) await this.key('4')
    else await this.page.waitForTimeout(250)
  }

  /**
   * A recipe of Elsa, made for the first time: he does what the line at the edge of the screen tells him, and nothing else.
   * `steps` says what each hint asks for, by its first words.
   */
  async follow(ladles: number, fire: readonly [low: number, high: number, holding: number, most?: number], steps: Readonly<Record<string, () => Promise<unknown>>>) {
    await this.goTo('cauldron')
    await this.tool('Tip in').waitFor()
    await this.key('2')
    for (let i = 0; i < ladles; i++) await this.key('1')
    const said: string[] = []
    const ready = this.page.locator('.tools .board.main', { hasText: 'Ladle out' })
    for (let i = 0; i < 900 && !(await ready.count()); i++) {
      const hint = (await this.page.locator('.hint').allTextContents()).join(' ')
      const step = Object.keys(steps).find((words) => hint.includes(words))
      if (step && said.at(-1) !== step) said.push(step)
      if (step) await steps[step]!()
      else await this.tend(...fire)
    }
    await this.page.keyboard.up('Space')
    await expect(ready).toHaveCount(1)
    await this.key('e')
    await this.stepBack()
    return said
  }
  /** Lets the fire burn down to one small log. */
  coolDown = async () => {
    const logs = Number(await this.page.getByRole('meter', { name: 'Wood on the fire' }).getAttribute('aria-valuenow'))
    if (logs > 1.1) await this.key('4')
    else await this.page.waitForTimeout(250)
  }
  stir = async () => {
    await this.page.keyboard.down('Space')
    await this.page.waitForTimeout(400)
  }

  /** Through the settling jar: in, wait until it is clear, tilt, and stop in time. */
  async settle() {
    await this.goTo('bottling')
    await this.tool('settling jar').click()
    const jar = this.page.locator('.glass')
    await expect.poll(async () => Number(await jar.getAttribute('data-settled')), { timeout: 90_000 }).toBeGreaterThan(0.95)
    // He watches how far the jar leans: well over at first, and less and less as it gets empty.
    for (let i = 0; i < 900; i++) {
      const [poured, leans] = await jar.evaluate((glass) => [Number(glass.getAttribute('data-poured')), Number(/rotate\(([\d.]+)/.exec(glass.querySelector('g')!.getAttribute('transform')!)![1])] as const)
      if (poured > 0.865) break
      const wanted = poured < 0.45 ? 14 : 14 - ((poured - 0.45) / 0.45) * 8
      if (leans < wanted) await this.page.keyboard.down('Space')
      else await this.page.keyboard.up('Space')
      await this.page.waitForTimeout(40)
    }
    await this.page.keyboard.up('Space')
    await this.key('e')
    await this.tool('Hold to pour').waitFor()
    await this.stepBack()
  }

  /** Strong flame to warm up, low flame to drip, cold water over the copper head now and then, stop at the red thread. */
  async distil() {
    await this.goTo('alembic')
    await this.tool('Pour in').waitFor()
    await this.key('2')
    await this.key('1')
    for (let i = 0; i < 10; i++) await this.key('ArrowUp')
    let flame = 10
    const ready = this.page.locator('.tools .board.main', { hasText: 'Collect flask' })
    for (let i = 0; i < 400 && !(await ready.count()); i++) {
      const temp = await this.temperature()
      const wanted = temp < 84 ? 10 : temp > 99 ? 3 : temp > 97 ? 5 : 6
      for (; flame > wanted; flame--) await this.key('ArrowDown')
      for (; flame < wanted; flame++) await this.key('ArrowUp')
      if (i % 14 === 13 && (await this.tool('Cool the head').count())) await this.key('1')
      await this.page.waitForTimeout(400)
    }
    await expect(ready).toHaveCount(1)
    await this.key('e')
    await this.stepBack()
  }

  /** Returns the quality written on the label. Then the hours go by, and he waits for that as well. */
  async bottle(): Promise<number> {
    await this.goTo('bottling')
    await this.tool('Hold to pour').waitFor()
    await this.page.keyboard.down('e')
    const score = this.page.locator('[data-quality]')
    await score.waitFor({ timeout: 60_000 })
    await this.page.keyboard.up('e')
    const quality = Number(await score.getAttribute('data-quality'))
    this.label = (await this.page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
    await this.page.getByRole('button', { name: /^Keep the bottles?$/ }).click()
    const lapse = this.page.locator('.lapse')
    await expect(lapse).toContainText('gone by')
    await expect(lapse).toHaveCount(0, { timeout: 60_000 })
    return quality
  }

  /** Reads what lies on the desk and puts one of the orders on his bench. */
  async chooseOrder(id: string) {
    await this.goTo('desk')
    const letter = this.page.locator(`[data-order="${id}"]`)
    await letter.getByRole('button', { name: 'Do this one next' }).click()
    await expect(letter.getByRole('button', { name: 'On my bench' })).toHaveAttribute('aria-pressed', 'true')
    await this.key('Tab')
  }

  /** Puts the bottle into the strongbox for somebody, and returns the silver that came back. */
  async sendTo(name: string): Promise<number> {
    await this.goTo('delivery')
    await this.tool(`For ${name}`).click()
    const total = this.page.locator('.letter [data-total]')
    await total.waitFor()
    const pennies = Number(await total.getAttribute('data-total'))
    await this.page.getByRole('button', { name: 'Put the letter away' }).click()
    return pennies
  }

  async deliver(signature: string) {
    await this.goTo('delivery')
    await this.tool(/Send it to/).waitFor()
    await this.key('e')
    const letter = this.page.getByRole('dialog', { name: signature })
    await expect(letter).toContainText('Request fulfilled')
    await letter.getByRole('button').click()
  }
}
