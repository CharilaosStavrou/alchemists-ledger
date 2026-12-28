import { expect, test } from '@playwright/test'
import { Player } from './player'

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

test('on a phone, the stick walks, a drag turns the camera and the button uses a station', async ({ page, context }) => {
  const player = new Player(page)
  await player.open()
  await page.getByRole('button', { name: 'New game' }).tap()
  await page.getByRole('button', { name: 'Skip' }).tap()
  const stick = page.locator('.stick')
  await expect(stick).toBeVisible()
  const read = () => page.evaluate(() => {
    const { player, view } = (window as unknown as { ledger: { player: { x: number; z: number }; view: { yaw: number } } }).ledger
    return { x: player.x, z: player.z, yaw: view.yaw }
  })
  const cdp = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })

  const before = await read()
  const box = (await stick.boundingBox())!
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2]
  await touch('touchStart', cx, cy)
  await touch('touchMove', cx, cy - box.height * 0.45)
  await expect.poll(async () => (await read()).z).toBeLessThan(before.z - 0.8)
  await touch('touchEnd')

  const turned = await read()
  await touch('touchStart', 560, 170)
  await touch('touchMove', 620, 170)
  await touch('touchMove', 700, 170)
  await touch('touchEnd')
  expect(Math.abs((await read()).yaw - turned.yaw)).toBeGreaterThan(0.3)

  await page.evaluate(() => {
    const { player, STATIONS } = (window as unknown as { ledger: { player: { x: number; z: number }; STATIONS: Record<string, { zone: { x: number; z: number } }> } }).ledger
    Object.assign(player, STATIONS.mortar!.zone)
  })
  await page.getByRole('button', { name: 'Use', exact: true }).tap()
  await expect(page.locator('.bench')).toContainText('The mortar is empty')
})

test('a finger that slides over the sign of a station turns the camera, and a tap on it still uses the station', async ({ page, context }) => {
  const player = new Player(page)
  await player.open()
  await page.getByRole('button', { name: 'New game' }).tap()
  await page.getByRole('button', { name: 'Skip' }).tap()
  await page.evaluate(() => {
    const { player, view, STATIONS } = (window as unknown as { ledger: { player: object; view: object; STATIONS: Record<string, { stand: object & { yaw: number } }> } }).ledger
    Object.assign(player, STATIONS.mortar!.stand)
    Object.assign(view, { yaw: STATIONS.mortar!.stand.yaw })
  })
  const sign = page.locator('.prompt .board')
  await expect(sign).toBeVisible()
  await page.waitForTimeout(800)
  const yaw = () => page.evaluate(() => (window as unknown as { ledger: { view: { yaw: number } } }).ledger.view.yaw)
  const before = await yaw()
  const box = (await sign.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const cdp = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y }] })
  await touch('touchStart')
  for (const dx of [20, 45, 70]) await touch('touchMove', dx)
  await touch('touchEnd')
  await expect.poll(async () => Math.abs((await yaw()) - before)).toBeGreaterThan(0.25)
  // Sliding is not pressing.
  await expect(page.locator('.bench')).toHaveCount(0)
  await sign.tap()
  await expect(page.locator('.bench')).toContainText('The mortar is empty')
})
