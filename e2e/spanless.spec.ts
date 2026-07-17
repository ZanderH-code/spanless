import { expect, test } from '@playwright/test'

async function analyzeSample(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Try sample' }).click()
  await expect(page.getByRole('heading', { name: 'Map log fields' })).toBeVisible()
  await page.getByRole('button', { name: 'Build timelines' }).click()
  await expect(page.getByRole('heading', { name: 'Request timelines' })).toBeVisible()
}

test('analyzes the built-in sample and exports evidence without network requests', async ({ page }) => {
  await page.goto('./')
  await page.waitForLoadState('networkidle')
  const requests: string[] = []
  page.on('request', (request) => {
    const protocol = new URL(request.url()).protocol
    if (protocol === 'http:' || protocol === 'https:') requests.push(request.url())
  })

  await analyzeSample(page)
  await page.getByRole('button', { name: /req-failed/i }).click()
  await expect(page.getByRole('heading', { name: 'req-failed' })).toBeVisible()
  await page.getByRole('button', { name: /event at.*database.*error/i }).click()
  await expect(page.getByRole('complementary', { name: 'Event details' })).toContainText(
    'Connection pool timeout',
  )

  const markdown = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export Markdown' }).click()
  expect((await markdown).suggestedFilename()).toBe('spanless-request.md')
  const json = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  expect((await json).suggestedFilename()).toBe('spanless-request.json')
  expect(requests).toEqual([])
})

test('keeps the workspace usable at 360 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./')
  await analyzeSample(page)
  await page.getByRole('button', { name: /req-failed/i }).click()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await expect(page.getByRole('button', { name: 'Import new' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toBeVisible()
})

test('analyzes the standard 10,000-event benchmark within ten seconds', async ({ page }) => {
  await page.goto('./')
  const lines = Array.from({ length: 10_000 }, (_, index) =>
    JSON.stringify({
      timestamp: 1_720_000_000_000 + index,
      trace_id: `request-${index % 1000}`,
      service: `service-${index % 5}`,
      level: index % 97 === 0 ? 'error' : 'info',
      message: `event ${index}`,
    }),
  ).join('\n')
  expect(Buffer.byteLength(lines)).toBeLessThan(5 * 1024 * 1024)

  const started = Date.now()
  await page.getByLabel('Choose log files').setInputFiles({
    name: 'benchmark.jsonl',
    mimeType: 'application/x-ndjson',
    buffer: Buffer.from(lines),
  })
  await expect(page.getByRole('heading', { name: 'Map log fields' })).toBeVisible()
  await page.getByRole('button', { name: 'Build timelines' }).click()
  await expect(page.getByRole('heading', { name: 'Request timelines' })).toBeVisible()
  const elapsed = Date.now() - started
  console.log(`Spanless benchmark: ${elapsed} ms`)
  expect(elapsed).toBeLessThan(10_000)
})
