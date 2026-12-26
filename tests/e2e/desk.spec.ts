import { expect, test } from '@playwright/test'

test('an agent approves a drafted reply', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Swapping a Saturday shift/ }).click()
  await expect(page.locator('mark')).toBeVisible() // the evidence is highlighted in the source article

  const reply = page.getByLabel('Suggested reply')
  await expect(reply).toHaveValue(/Hi Grace,/)
  await reply.fill('Hi Grace, open the shift and choose Offer shift.')
  await page.getByRole('button', { name: 'Approve reply and resolve' }).click()

  await expect(page.getByRole('button', { name: 'Reopen ticket' })).toBeVisible()
  await expect(page.locator('.history')).toContainText('open the shift and choose Offer shift')
  await expect(page.getByRole('button', { name: /Resolved/ })).toContainText('1')
})

test('an unsupported question is escalated, not answered', async ({ page }) => {
  await page.goto('/#/new')
  await page.getByLabel('Subject').fill('Gift vouchers')
  await page.getByLabel('Message').fill('Do you sell gift vouchers for birthdays?')
  await page.getByRole('button', { name: 'Send ticket' }).click()

  await expect(page.locator('.escalation')).toContainText('No help article answers this.')
  await expect(page.getByLabel('Your reply')).toHaveValue('')
})

test('the dashboard shows numbers from the database', async ({ page, request }) => {
  const stats = await (await request.get('/api/stats')).json()
  await page.goto('/#/dashboard')
  await expect(page.locator('.hero strong')).toHaveText(`${(stats.escalationRate * 100).toFixed(0)}%`)
  await expect(page.getByText(`${stats.escalatedTotal} of ${stats.total}, counted from the database`)).toBeVisible()
})

test('the page never scrolls sideways on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  for (const path of ['queue', 'queue/1', 'dashboard', 'articles', 'new']) {
    await page.goto(`/#/${path}`)
    await expect(page.locator('h1:visible, .list li:visible').first()).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})
