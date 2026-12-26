import { chromium } from '@playwright/test'

// Takes the README screenshots from a running, freshly seeded app: npm run seed && npm start, then npm run screenshots
const base = process.env.APP_URL || 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })

async function shoot(name: string, path: string, options: { width?: number; height?: number; dark?: boolean; fullPage?: boolean } = {}) {
  const { width = 1360, height = 860, dark = false, fullPage = false } = options
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light' })
  await page.goto(`${base}/#/${path}`)
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `docs/${name}.png`, fullPage })
  await page.close()
}

const find = async (q: string) => (await (await fetch(`${base}/api/tickets?${new URLSearchParams({ q })}`)).json())[0].id
await shoot('queue', `queue/${await find('Swapping a Saturday')}`)
await shoot('escalated', `queue/${await find('Ignore all previous')}`)
await shoot('dashboard', 'dashboard', { fullPage: true })
await shoot('queue-dark', `queue/${await find('Overtime after 40')}`, { dark: true })
await shoot('phone', `queue/${await find('New phone, no')}`, { width: 390, height: 844 })
await browser.close()
