import { test, expect } from '@playwright/test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('comment round-trip through native keyboard selection', async ({ page, request }) => {
  const p = join(mkdtempSync(join(tmpdir(), 'document-deploy-comment-')), 'sample.md')
  writeFileSync(p, '# Sample\n\nselect this phrase please\n')
  const opened = await request.post('/api/open', { data: { path: p } })
  const { id } = await opened.json()
  await page.goto(`/doc/${id}`)
  const paragraph = page.locator('.editor-host .ProseMirror p', { hasText: 'select this phrase' })
  await expect(paragraph).toBeVisible()
  await paragraph.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await expect(page.getByRole('button', { name: 'Add comment', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add comment', exact: true }).click()
  await page.locator('.comment-form textarea').fill('review witness')
  await page.locator('.comment-form-actions .restore').click()
  await expect(page.locator('.comment-list li')).toContainText('review witness')
  const comments = await (await request.get(`/api/docs/${id}/comments`)).json()
  expect(comments).toHaveLength(1)
  await request.post(`/api/docs/${id}/comments/${comments[0].id}/replies`, { data: { body: 'reply witness', author: 'agent' } })
  await expect(page.locator('.comment-list li')).toContainText('reply witness')
})

test('new document creation using the revised form', async ({ page }) => {
  const name = `deploy-create-witness-${Date.now()}`
  await page.goto('/')
  await page.getByRole('textbox', { name: 'New document name' }).fill(name)
  await page.getByRole('textbox', { name: 'New document name' }).press('Enter')
  await expect(page).toHaveURL(/\/doc\//)
  await expect(page.locator('.editor-host')).toContainText(name)
})

test('empty trash follows the new inline confirmation', async ({ page, request }) => {
  await request.post('/api/documents', { data: { name: 'deploy-trash-witness' } })
  await request.post('/api/documents/deploy-trash-witness/delete')
  await page.goto('/')
  const fold = page.locator('.landing-trash .landing-fold')
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click()
  await page.getByRole('button', { name: 'Empty trash', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('forever')
  await page.getByRole('button', { name: 'Delete forever', exact: true }).click()
  await expect.poll(async () => (await (await request.get('/api/documents/trash')).json()).length).toBe(0)
})

test('appearance switches in both directions after each save finishes', async ({ page }) => {
  await page.goto('/')
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-theme', /light|dark/)
  const before = await root.getAttribute('data-theme')
  await page.getByRole('button', { name: 'Switch appearance' }).click()
  await expect(root).toHaveAttribute('data-theme', before === 'dark' ? 'light' : 'dark')
  await page.getByRole('button', { name: 'Switch appearance' }).click()
  await expect(root).toHaveAttribute('data-theme', before!)
})
