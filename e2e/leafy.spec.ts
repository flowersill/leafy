import { test, expect } from '@playwright/test'
import { writeFileSync, readFileSync, appendFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const openDoc = async (request: any, text: string) => {
  const p = join(mkdtempSync(join(tmpdir(), 'document-e2e-')), 'doc.md')
  writeFileSync(p, text)
  const r = await request.post('/api/open', { data: { path: p } })
  return { p, id: (await r.json()).id }
}

test('link hover shows only the URL and the selection toolbar edits links', async ({ page, request }) => {
  const { id } = await openDoc(request, '[Example](https://example.com)\n')
  await page.goto(`/doc/${id}`)
  const link = page.locator('.editor-host a')
  await expect(link).toHaveAttribute('href', 'https://example.com')
  await page.evaluate(() => { (window as any).__opened = []; window.open = (...args) => { (window as any).__opened.push(args); return null } })
  await link.hover()
  await expect(link).toHaveCSS('cursor', 'text')
  await page.keyboard.down('Control')
  await expect(link).toHaveCSS('cursor', 'pointer')
  await page.keyboard.up('Control')
  await expect(link).toHaveCSS('cursor', 'text')
  await page.keyboard.down('Meta')
  await expect(link).toHaveCSS('cursor', 'pointer')
  await page.keyboard.up('Meta')
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toHaveText('https://example.com')
  await expect(tooltip.locator('button, a, input')).toHaveCount(0)
  await link.click({ modifiers: ['Control'] })
  expect(await page.evaluate(() => (window as any).__opened[0][0])).toBe('https://example.com/')
  await link.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await page.locator('.selection-bubble button[aria-label="Link"]').click()
  const input = page.getByRole('textbox', { name: 'Enter URL' })
  await expect(input).toHaveValue('https://example.com')
  await input.fill('https://example.org')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(link).toHaveAttribute('href', 'https://example.org')
  await link.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await page.locator('.selection-bubble button[aria-label="Link"]').click()
  await input.fill('')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.editor-host a')).toHaveCount(0)
  await expect(page.locator('.editor-host')).toContainText('Example')
})

test('main toolbar adds a link to selected text', async ({ page, request }) => {
  const { id } = await openDoc(request, 'Link this text\n')
  await page.goto(`/doc/${id}`)
  const editor = page.locator('.editor-host .ProseMirror')
  await expect(editor).toContainText('Link this text')
  await editor.getByText('Link this text').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('Link this text')
  await page.locator('.editor-tools button[aria-label="Link"]').click()
  await expect(page.getByRole('textbox', { name: 'Enter URL' })).toBeFocused()
  await expect(editor.locator('.link-editor-selection')).toHaveText('Link this text')
  await page.getByRole('textbox', { name: 'Enter URL' }).fill('https://example.com')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(editor.locator('a')).toHaveAttribute('href', 'https://example.com')
  await expect(editor.locator('a')).toHaveText('Link this text')
  await expect(editor.locator('.link-editor-selection')).toHaveCount(0)
  await editor.locator('a').click()
  await expect(page.locator('.editor-tools button[aria-label="Remove link"]')).toHaveCount(0)
  await page.locator('.editor-tools button[aria-label="Link"]').click()
  await page.getByRole('button', { name: 'Remove link' }).click()
  await expect(editor.locator('a')).toHaveCount(0)
  await expect(editor).toContainText('Link this text')
})

test('view-only mode keeps selected text and toolbar controls from unlocking the editor', async ({ page, request }) => {
  const { p, id } = await openDoc(request, 'Lock this passage\n')
  await page.goto(`/doc/${id}`)
  const editor = page.locator('.editor-host .ProseMirror')
  await expect(editor).toContainText('Lock this passage')
  await page.getByRole('button', { name: 'View only' }).click()
  await expect(editor).toHaveAttribute('contenteditable', 'false')
  await expect(page.locator('.editor-tools')).toHaveCount(0)

  const text = editor.locator('p')
  const box = (await text.boundingBox())!
  await page.mouse.move(box.x + 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 100, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Add comment', exact: true })).toBeVisible()
  await expect(page.locator('.selection-bubble .editor-toolbar')).toHaveCount(0)
  await expect(editor).toHaveAttribute('contenteditable', 'false')
  expect(readFileSync(p, 'utf8')).toBe('Lock this passage\n')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(editor).toHaveAttribute('contenteditable', 'true')
  await expect(page.locator('.editor-tools')).toBeVisible()
})

test('clearing a selection in view-only mode dismisses the comment bubble', async ({ page, request }) => {
  const { id } = await openDoc(request, 'Select this passage\n\nAnother paragraph\n')
  await page.goto(`/doc/${id}`)
  const editor = page.locator('.editor-host .ProseMirror')
  await expect(editor).toContainText('Select this passage')
  await page.getByRole('button', { name: 'View only' }).click()
  const text = editor.getByText('Select this passage')
  const box = (await text.boundingBox())!
  await page.mouse.move(box.x + 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 100, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  const comment = page.getByRole('button', { name: 'Add comment', exact: true })
  await expect(comment).toBeVisible()
  await page.locator('.file-nav').click()
  await expect(comment).toHaveCount(0)
  await expect(editor).toHaveAttribute('contenteditable', 'false')
  await page.mouse.move(box.x + 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 100, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  await comment.click()
  await expect(page.locator('.comment-form textarea')).toBeVisible()
  await expect(editor).toHaveAttribute('contenteditable', 'false')
})

test('editor tools remain pinned and the chevron stays in place', async ({ page, request }) => {
  const { id } = await openDoc(request, Array.from({ length: 80 }, (_, i) => `Paragraph ${i}`).join('\n\n'))
  await page.goto(`/doc/${id}`)
  const tools = page.locator('.editor-tools')
  const chevron = tools.locator('.editor-tools-chevron')
  await expect(tools).toBeVisible()
  const initial = (await chevron.boundingBox())!
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect.poll(async () => Math.abs((await chevron.boundingBox())!.y - initial.y)).toBeLessThan(1)
  await tools.getByRole('button', { name: 'Collapse toolbar' }).click()
  await expect(tools.locator('.editor-toolbar')).toHaveCount(0)
  const collapsed = (await chevron.boundingBox())!
  expect(Math.abs(collapsed.x - initial.x)).toBeLessThan(1)
  await chevron.click()
  await expect(tools.getByRole('button', { name: 'Bold', exact: true })).toBeVisible()
  expect(Math.abs((await chevron.boundingBox())!.x - initial.x)).toBeLessThan(1)
})

test('external agent write appears with highlight', async ({ page, request }) => {
  const { p, id } = await openDoc(request, '# Doc\n\nhuman paragraph\n')
  await page.goto(`/doc/${id}`)
  await expect(page.locator('.editor-host')).toContainText('human paragraph')
  appendFileSync(p, '\nagent paragraph\n')
  await expect(page.locator('.editor-host')).toContainText('agent paragraph')
  await expect(page.locator('.agent-highlight')).toBeVisible()
})

test('typing lands in the file after debounce', async ({ page, request }) => {
  const { p, id } = await openDoc(request, '# Doc\n\nstart\n')
  await page.goto(`/doc/${id}`)
  await page.locator('.editor-host .ProseMirror').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' typed-by-human')
  await expect.poll(() => readFileSync(p, 'utf8')).toContain('typed-by-human')
})

test('simultaneous edits both survive', async ({ page, request }) => {
  const { p, id } = await openDoc(request, '# Doc\n\nfirst para\n\nlast para\n')
  await page.goto(`/doc/${id}`)
  await page.locator('.editor-host .ProseMirror').click()
  await page.keyboard.type('HUMAN-')
  appendFileSync(p, '\nAGENT-LINE\n')
  await expect(page.locator('.editor-host')).toContainText('AGENT-LINE')
  await expect.poll(() => readFileSync(p, 'utf8')).toContain('HUMAN-')
  await expect.poll(() => readFileSync(p, 'utf8')).toContain('AGENT-LINE')
})

test('typing emits a human-edit event the agent can poll', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Doc\n\nevent test\n')
  await page.goto(`/doc/${id}`)
  await page.locator('.editor-host .ProseMirror').click()
  await page.keyboard.type('NOTIFY-ME ')
  await expect
    .poll(async () => {
      const r = await request.get(`/api/docs/${id}/events?since=0&waitMs=0`)
      const { events } = await r.json()
      return events.map((e: any) => e.kind).join(',')
    })
    .toContain('human-edit')
  const r = await request.get(`/api/docs/${id}/events?since=0&waitMs=0`)
  const { events } = await r.json()
  expect(events.find((e: any) => e.kind === 'human-edit').summary).toContain('NOTIFY-ME')
})

test('selection comment flows to api and agent reply appears in rail', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Doc\n\nselect this phrase please\n')
  await page.goto(`/doc/${id}`)
  const para = page.locator('.editor-host .ProseMirror p', { hasText: 'select this phrase' })
  await para.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End') // selects the line, which raises the comment bubble
  await expect(page.locator('.comment-bubble')).toBeVisible()
  await page.locator('.comment-bubble').click()
  const rail = page.locator('.comments-rail')
  await expect(rail.getByRole('textbox', { name: 'Comment', exact: true })).toHaveAttribute('placeholder', 'Comment')
  await expect(rail.getByRole('button', { name: 'Add comment' })).toBeVisible()
  await expect(rail.getByRole('button', { name: 'Add comment' })).toHaveAttribute('type', 'button')
  await expect(rail.getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button')
  const toolbarToggle = page.locator('.editor-tools-chevron')
  const toggleBox = (await toolbarToggle.boundingBox())!
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.editor-tools-chevron') !== null, {
    x: toggleBox.x + toggleBox.width / 2, y: toggleBox.y + toggleBox.height / 2,
  })).toBe(true)
  await page.evaluate(() => document.documentElement.setAttribute('data-lowercase-menus', ''))
  await expect(rail.locator('textarea')).toHaveCSS('text-transform', 'none')
  expect(await rail.locator('textarea').evaluate(el => getComputedStyle(el, '::placeholder').textTransform)).toBe('lowercase')
  await expect(rail.getByRole('button', { name: 'Add comment' })).toHaveCSS('text-transform', 'lowercase')
  const resize = rail.getByRole('separator', { name: 'Resize comments panel' })
  const widthBefore = (await rail.boundingBox())!.width
  await resize.focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await rail.boundingBox())!.width).toBeGreaterThan(widthBefore)
  const handleBox = (await resize.boundingBox())!
  const keyboardWidth = (await rail.boundingBox())!.width
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + 120)
  await page.mouse.down()
  await page.mouse.move(handleBox.x - 40, handleBox.y + 120)
  await page.mouse.up()
  await expect.poll(async () => (await rail.boundingBox())!.width).toBeGreaterThan(keyboardWidth)
  await page.locator('.comment-form textarea').fill('make this clearer')
  await page.locator('.comment-form-actions .restore').click()
  await expect(page.locator('.comment-list li')).toContainText('make this clearer')
  const comments = await (await request.get(`/api/docs/${id}/comments`)).json()
  expect(comments).toHaveLength(1)
  await request.post(`/api/docs/${id}/comments/${comments[0].id}/replies`, {
    data: { body: 'clarified it', author: 'agent' },
  })
  await expect(page.locator('.comment-list li')).toContainText('clarified it')
  await page.locator('.comment-actions .rail-toggle').click() // resolve
  await expect
    .poll(async () => (await (await request.get(`/api/docs/${id}/comments`)).json())[0].resolved)
    .toBe(true)
})

test('homepage lists documents and new document opens the editor', async ({ page, request }) => {
  const listed = `listed-${Date.now()}`
  await request.post('/api/documents', { data: { name: listed } })
  await page.goto('/')
  await expect(page.locator('.recent-list button', { hasText: listed })).toBeVisible()
  const name = `from-ui-${Date.now()}`
  await page.locator('.new-document input').fill(name)
  await page.locator('.new-document button.tag-add').click()
  await expect(page).toHaveURL(/\/doc\//)
  await expect(page.locator('.editor-host')).toContainText(name)
})

test('modified document clicks open a new tab and ordinary clicks stay in the tab', async ({ page, request }) => {
  const name = `tab-click-${Date.now()}`
  await request.post('/api/documents', { data: { name } })
  await page.goto('/')
  const title = page.locator('.recent-list .document-title', { hasText: name })
  for (const modifier of ['Control', 'Meta'] as const) {
    const popupPromise = page.waitForEvent('popup')
    await title.click({ modifiers: [modifier] })
    const popup = await popupPromise
    await expect(popup).toHaveURL(/\/doc\//)
    await expect(popup.locator('.editor-host')).toContainText(name)
    await expect(page).toHaveURL(/\/$/)
    await popup.close()
  }
  await title.click()
  await expect(page).toHaveURL(/\/doc\//)
  await expect(page.locator('.editor-host')).toContainText(name)
})

test('agent comment appears in the rail, distinct and answerable', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Doc\n\na paragraph to question\n')
  await request.post(`/api/docs/${id}/comments`, {
    data: { anchorText: 'a paragraph to question', body: 'should this mention pricing?', author: 'agent' },
  })
  await page.goto(`/doc/${id}`)
  const item = page.locator('.comment-list li.from-agent')
  await expect(item).toContainText('should this mention pricing?')
  await item.locator('.comment-actions input').fill('yes, add a pricing line')
  await item.locator('.comment-actions input').press('Enter')
  await expect(item).toContainText('yes, add a pricing line')
  const events = await (await request.get(`/api/docs/${id}/events?since=0&waitMs=0`)).json()
  expect(events.events.map((e: any) => e.kind)).toContain('comment-replied')
})

test('command menu new document opens the editor', async ({ page }) => {
  await page.goto('/')
  await page.locator('.menu-toggle').click()
  await page.locator('.command-menu button', { hasText: 'Create new doc' }).click()
  const name = `from-menu-${Date.now()}`
  await page.locator('.command-menu input').fill(name)
  await page.locator('.command-menu input').press('Enter')
  await expect(page).toHaveURL(/\/doc\//)
  await expect(page.locator('.editor-host')).toContainText(name)
})

test('lowercase setting covers controls without changing names or typed text', async ({ page, request }) => {
  const folder = `MixedCase-${Date.now()}`
  expect((await request.post('/api/folders', { data: { name: folder } })).ok()).toBe(true)
  await page.addInitScript(() => localStorage.setItem('leafy.settings', JSON.stringify({ lowercaseMenus: true })))
  await page.goto('/')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Create new doc', exact: true }).click()
  const prompt = page.locator('.command-menu-prompt')
  const createButton = prompt.locator(':scope > button[type="submit"]')
  await expect(createButton).toHaveCSS('justify-content', 'center')
  const documentInput = prompt.locator('input')
  await documentInput.fill('MixedCase')
  await expect(documentInput).toHaveCSS('text-transform', 'none')
  await page.getByRole('button', { name: 'Manage folders', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Manage folders' })
  const add = dialog.getByRole('button', { name: 'Add', exact: true })
  await expect(add).toHaveCSS('text-transform', 'lowercase')
  await expect(add.locator('svg')).toHaveCount(0)
  await expect(dialog.getByText(folder, { exact: true })).toHaveCSS('text-transform', 'none')
  await expect(dialog.getByLabel('New folder')).toHaveCSS('text-transform', 'none')
  await page.evaluate(() => document.documentElement.removeAttribute('data-lowercase-menus'))
  await expect(add).toHaveCSS('text-transform', 'none')
})

test('home link morphs on hover and goes home from a doc', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await request.post('/api/documents', { data: { name: 'menu-home' } })
  const listed = await (await request.get('/api/documents')).json()
  const id = (await (await request.post('/api/open', { data: { path: listed.find((s: any) => s.name === 'menu-home.md').path } })).json()).id
  await page.goto(`/doc/${id}`)
  const home = page.getByRole('link', { name: 'Home', exact: true })
  await expect(home).toBeVisible()
  const leaf = await home.locator('svg').innerHTML()
  await home.hover()
  await expect.poll(() => home.locator('svg').innerHTML()).not.toBe(leaf)
  await page.locator('.menu-toggle').click()
  await expect(page.locator('.command-menu').getByRole('button', { name: 'Home', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await home.click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveCount(0)
})

test('delete then restore then empty trash', async ({ page, request }) => {
  const name = `doomed-${Date.now()}`
  await request.post('/api/documents', { data: { name } })
  await page.goto('/')
  const openTrash = async () => {
    const fold = page.locator('.landing-trash .landing-fold')
    await expect(fold).toBeVisible()
    if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click()
  }
  await page.locator('li', { hasText: name }).locator('button', { hasText: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Move to trash' }).click()
  await openTrash()
  await expect(page.locator('.trash-list')).toContainText(name)
  await page.locator('.trash-list li', { hasText: name }).locator('button', { hasText: 'Restore' }).click()
  await expect(page.locator('.root-drop .recent-list')).toContainText(name)
  await page.locator('li', { hasText: name }).locator('button', { hasText: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Move to trash' }).click()
  await openTrash()
  await page.locator('.empty-trash').click()
  await expect(page.locator('.trash-warn')).toContainText('forever')
  await page.locator('.trash-warn-confirm').click()
  await expect(page.locator('.trash-list')).toHaveCount(0)
})

test('history block hides from the menu', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Doc\n\nhistory close\n')
  await page.goto(`/doc/${id}`)
  await page.locator('.menu-toggle').click()
  await page.locator('.command-menu button', { hasText: /^History$/ }).click()
  await expect(page.locator('.history-block')).toBeVisible()
  await expect(page.locator('.command-menu')).toBeVisible()
  await page.locator('.command-menu button', { hasText: /^History$/ }).click()
  await expect(page.locator('.history-block')).toHaveCount(0)
  await expect(page.locator('.command-menu')).toBeVisible()
})

test('document title follows the filename after rename', async ({ page, request }) => {
  const name = `title-${Date.now()}`
  const created = await request.post('/api/documents', { data: { name } })
  const { id } = await created.json()
  await page.goto(`/doc/${id}`)
  await expect(page).toHaveTitle(`${name}.md · leafy`)
  const filename = page.getByRole('textbox', { name: 'Filename' })
  await filename.fill(`${name}-renamed`)
  await filename.press('Enter')
  await expect(page).toHaveTitle(`${name}-renamed.md · leafy`)
})

test('history initially shows ten entries and can reveal older snapshots', async ({ page, request }) => {
  const { id } = await openDoc(request, 'History test\n')
  const entries = Array.from({ length: 14 }, (_, index) => ({
    file: `${index}.md`, mtimeMs: 1700000000000 - index * 1000, source: 'you',
  }))
  await page.route(`**/api/docs/${id}/history`, route => route.fulfill({ json: entries }))
  await page.goto(`/doc/${id}`)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.command-menu button', { hasText: /^History$/ }).click()
  await page.keyboard.press('Escape')
  const history = page.locator('.history-block')
  await expect(history.locator('.history-list li')).toHaveCount(10)
  await history.getByRole('button', { name: 'Show all 14' }).click()
  await expect(history.locator('.history-list li')).toHaveCount(14)
  await history.getByRole('button', { name: 'Show recent' }).click()
  await expect(history.locator('.history-list li')).toHaveCount(10)
})

test('document actions require confirmation in the library and document menu', async ({ page, request }) => {
  const name = `confirm-${Date.now()}`
  await request.post('/api/documents', { data: { name } })
  await page.goto('/')
  const row = page.locator('.recent-list li').filter({ has: page.getByRole('button', { name, exact: true }) })
  await row.getByRole('button', { name: 'Archive', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Archive document?' })
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Archive', exact: true }).click()
  await dialog.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page.locator('.landing-archive')).toBeVisible()

  await request.post('/api/documents', { data: { name: `${name}-doc` } })
  await page.reload()
  await page.getByRole('button', { name: `${name}-doc`, exact: true }).click()
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.command-menu button', { hasText: /^Delete$/ }).click()
  const deleteDialog = page.getByRole('dialog', { name: 'Move document to trash?' })
  await expect(deleteDialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(deleteDialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.command-menu button', { hasText: /^Delete$/ }).click()
  await deleteDialog.getByRole('button', { name: 'Move to trash' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.landing-trash')).toBeVisible()
})

test('history restore requires confirmation', async ({ page, request }) => {
  const { id } = await openDoc(request, 'Current\n')
  await page.route(`**/api/docs/${id}/history`, route => route.fulfill({
    json: [{ file: 'snapshot.md', mtimeMs: 1700000000000, source: 'you' }],
  }))
  await page.route(`**/api/docs/${id}/history/snapshot.md`, route => route.fulfill({ json: { text: 'Earlier' } }))
  let restores = 0
  await page.route(`**/api/docs/${id}/restore`, route => { restores++; return route.fulfill({ json: {} }) })
  await page.goto(`/doc/${id}`)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.command-menu button', { hasText: /^History$/ }).click()
  await page.keyboard.press('Escape')
  const history = page.locator('.history-block')
  await history.locator('.history-list button').click()
  await history.getByRole('button', { name: 'Restore this version' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  expect(restores).toBe(0)
  await history.getByRole('button', { name: 'Restore this version' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore version' }).click()
  await expect.poll(() => restores).toBe(1)
})

test('document panel labels follow the lowercase menus setting', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Heading\n')
  await page.goto(`/doc/${id}`)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  for (const label of ['History', 'Outline', 'Frontmatter']) {
    await page.locator('.command-menu button', { hasText: new RegExp(`^${label}$`) }).click()
  }
  await page.keyboard.press('Escape')
  const labels = page.locator('.doc-block summary')
  await expect(labels).toHaveCount(3)
  await page.evaluate(() => document.documentElement.setAttribute('data-lowercase-menus', ''))
  for (const label of await labels.all()) await expect(label).toHaveCSS('text-transform', 'lowercase')
  await page.evaluate(() => document.documentElement.removeAttribute('data-lowercase-menus'))
  for (const label of await labels.all()) await expect(label).toHaveCSS('text-transform', 'none')
})

test('small font and monospace settings apply consistently and persist', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Heading\n\nSelect this passage\n')
  await page.goto(`/doc/${id}`)
  const editor = page.locator('.editor-host .ProseMirror')
  await expect(editor).toHaveCSS('font-size', '16px')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('switch', { name: 'Small font' }).check()
  await settings.getByRole('switch', { name: 'Monospace menus' }).check()
  await settings.getByRole('switch', { name: 'Monospace text' }).check()
  await settings.getByRole('button', { name: 'Close' }).click()
  await expect(editor).toHaveCSS('font-size', '12px')
  await expect(page.getByRole('textbox', { name: 'Filename' })).toHaveCSS('font-size', '12px')
  await expect(editor).toHaveCSS('font-family', /Lilex/)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await expect(page.locator('.command-menu button').first()).toHaveCSS('font-size', '9px')
  await expect(page.locator('.command-menu')).toHaveCSS('font-family', /Lilex/)
  await page.locator('.command-menu button', { hasText: /^Create new doc$/ }).click()
  await expect(page.locator('.command-menu-prompt input')).toHaveCSS('font-size', '9px')
  await expect(page.locator('.command-menu-prompt .document-name-ext')).toHaveCSS('font-size', '9px')
  await page.reload()
  await expect(editor).toHaveCSS('font-size', '12px')
  await expect(editor).toHaveCSS('font-family', /Lilex/)
  await editor.getByText('Select this passage').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  const addComment = page.getByRole('button', { name: 'Add comment', exact: true })
  await expect(addComment).toHaveCSS('font-size', '9px')
  await addComment.click()
  await expect(page.locator('.comments-rail')).toHaveCSS('font-size', '9px')
  await expect(page.locator('.comments-rail textarea')).toHaveCSS('font-size', '12px')
})

test('settings dialog traps keyboard focus and returns it to the menu', async ({ page }) => {
  await page.goto('/')
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await menu.click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  const close = dialog.getByRole('button', { name: 'Close' })
  const last = dialog.getByRole('switch', { name: 'Start editor tools collapsed' })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(last).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(menu).toBeFocused()
})

test('visibility and initial toolbar preferences persist', async ({ page, request }) => {
  const { id } = await openDoc(request, 'Settings test\n')
  await page.goto(`/doc/${id}`)
  await expect(page.locator('.status-synced')).toBeVisible()
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('switch', { name: 'Hide synced status' }).check()
  await settings.getByRole('switch', { name: 'Hide theme toggle' }).check()
  await settings.getByRole('switch', { name: 'Start editor tools collapsed' }).check()
  await expect(page.locator('.status-synced')).toBeHidden()
  await expect(page.locator('.theme-toggle')).toBeHidden()
  await settings.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(page.locator('.status-synced')).toBeHidden()
  await expect(page.locator('.theme-toggle')).toBeHidden()
  const toolbar = page.locator('.editor-tools')
  await expect(toolbar.getByRole('button', { name: 'Expand toolbar' })).toBeVisible()
  await expect(toolbar.locator('.editor-toolbar')).toHaveCount(0)
  await toolbar.getByRole('button', { name: 'Expand toolbar' }).click()
  await expect(toolbar.getByRole('button', { name: 'Bold', exact: true })).toBeVisible()
  await expect(page.locator('.status-synced')).toHaveCount(1)
  await page.locator('.status-pill').evaluate(element => {
    element.classList.remove('status-synced')
    element.classList.add('status-offline')
  })
  await expect(page.locator('.status-pill')).toBeVisible()
  await page.goto('/')
  await expect(page.locator('.theme-toggle')).toBeHidden()
})

test('appearance dark sets data-theme', async ({ page, request }) => {
  await request.post('/api/documents', { data: { name: 'themed' } })
  const listed = await (await request.get('/api/documents')).json()
  const id = (
    await (
      await request.post('/api/open', { data: { path: listed.find((s: any) => s.name === 'themed.md').path } })
    ).json()
  ).id
  await page.goto(`/doc/${id}`)
  await page.locator('.theme-toggle').click()
  const theme = await page.locator('html').getAttribute('data-theme')
  expect(theme === 'light' || theme === 'dark').toBe(true)
  await page.locator('.theme-toggle').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', theme ?? '')
})

test.describe('mobile writing surface', () => {
  test.use({ viewport: { width: 375, height: 760 }, hasTouch: true, isMobile: true })

  test('tapping below the text places the caret at the end', async ({ page, request }) => {
    const { p, id } = await openDoc(request, '# Doc\n\nLast line\n')
    await page.goto(`/doc/${id}`)
    const editor = page.locator('.editor-host .ProseMirror')
    const paragraph = editor.getByText('Last line')
    await expect(paragraph).toBeVisible()
    const text = (await paragraph.boundingBox())!
    const surface = (await editor.boundingBox())!
    expect(surface.y + surface.height).toBeGreaterThan(text.y + text.height + 100)
    await page.touchscreen.tap(surface.x + 20, text.y + text.height + 80)
    await expect(editor).toBeFocused()
    await page.keyboard.type(' typed')
    await expect.poll(() => readFileSync(p, 'utf8')).toContain('Last line typed')
    await expect(editor).toHaveCSS('font-size', '16px')
    await expect(page.locator('.filename-input')).toHaveCSS('font-size', '16px')
    await expect(page.locator('.menu-toggle')).toHaveCSS('width', '44px')
    await expect(page.locator('.editor-tools .editor-toolbar').getByRole('button', { name: 'Bold', exact: true }))
      .toHaveCSS('height', '44px')
  })
})

test('pasting rich HTML writes separate Markdown blocks to disk', async ({ page, request }) => {
  const { p, id } = await openDoc(request, '# Doc\n\nExisting text\n')
  await page.goto(`/doc/${id}`)
  const editor = page.locator('.editor-host .ProseMirror')
  await editor.getByText('Existing text').click()
  await page.keyboard.press('End')
  await editor.evaluate(el => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', 'First **stars**\nSecond')
    clipboardData.setData('text/html', '<p class="MsoNormal"><span style="font-weight:700">First</span> **stars**</p><p>Second</p>')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  await expect(editor.locator('p')).toHaveText(['Existing text', 'First **stars**', 'Second'])
  await expect.poll(() => readFileSync(p, 'utf8')).toContain('Existing text\n\n**First** \\*\\*stars\\*\\*\n\nSecond')
})

test.describe('iPhone home page', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('keeps onboarding above the create form', async ({ page, request }) => {
    const name = `mobile-home-${Date.now()}`
    const folder = `${name}-folder`
    expect((await request.post('/api/documents', { data: { name } })).ok()).toBe(true)
    expect((await request.post('/api/folders', { data: { name: folder } })).ok()).toBe(true)
    await page.addInitScript(() => localStorage.removeItem('leafy.onboarding'))
    await page.goto('/')
    await expect(page.locator('.onboarding')).toBeVisible()
    await expect(page.locator('.new-document')).toBeVisible()
    const { onboardingBottom, formTop } = await page.locator('.landing').evaluate(el => ({
      onboardingBottom: el.querySelector('.onboarding')!.getBoundingClientRect().bottom,
      formTop: el.querySelector('.new-document')!.getBoundingClientRect().top,
    }))
    expect(onboardingBottom).toBeLessThanOrEqual(formTop)

    await expect(page.getByPlaceholder('create-new-doc')).toHaveCSS('font-size', '12px')
    await expect(page.locator('.new-document .document-name-ext')).toHaveCSS('font-size', '12px')
    const title = page.getByRole('button', { name, exact: true })
    await expect(title).toHaveCSS('font-size', '12px')
    const list = page.locator('.folder-list')
    await expect(list.getByRole('button', { name: `Collapse ${folder}`, exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'add folder', exact: true })).toHaveCount(0)
    await expect(list.locator(':scope > .dir-row')).toHaveCount(0)
    const row = page.locator('.recent-list li').filter({ has: title })
    const createButton = (await page.locator('.new-document .tag-add').boundingBox())!
    const reorderHandle = (await row.locator('.reorder-handle').boundingBox())!
    expect(Math.abs((createButton.x + createButton.width / 2) - (reorderHandle.x + reorderHandle.width / 2))).toBeLessThan(1)
    for (const control of [
      page.locator('.onboarding-dismiss'),
      page.locator('.new-document .document-name-ext'),
      page.locator('.new-document .tag-add'),
      page.locator('.theme-toggle'),
      row.getByRole('button', { name: 'Archive', exact: true }),
      row.getByRole('button', { name: 'Delete', exact: true }),
    ]) {
      const { width, height } = (await control.boundingBox())!
      expect(width).toBeGreaterThanOrEqual(44)
      expect(height).toBeGreaterThanOrEqual(44)
    }
  })
})

const terminalTable = '| Item | Count |\n| --- | --- |\n| Pens | 3 |\n'

test('clicking below the last table writes a paragraph that survives reload and another save', async ({ page, request }) => {
  const { p, id } = await openDoc(request, terminalTable)
  await page.goto(`/doc/${id}`)
  const editor = page.locator('.editor-host .ProseMirror')
  await editor.locator('td').last().hover()
  const table = (await editor.locator('.tableWrapper').boundingBox())!
  await page.mouse.click(table.x + table.width / 2, table.y + table.height + 10)
  await page.keyboard.type('After table')
  await expect.poll(() => readFileSync(p, 'utf8')).toBe(terminalTable + '\nAfter table')

  await page.reload()
  const paragraph = editor.locator(':scope > p', { hasText: 'After table' })
  await paragraph.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' again')
  await expect.poll(() => readFileSync(p, 'utf8')).toBe(terminalTable + '\nAfter table again')
})

test.describe('mobile table editing', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('tapping below the last table writes outside the cells', async ({ page, request }) => {
    const { p, id } = await openDoc(request, terminalTable)
    await page.goto(`/doc/${id}`)
    const table = (await page.locator('.editor-host .tableWrapper').boundingBox())!
    await page.touchscreen.tap(table.x + 24, table.y + table.height + 10)
    await page.keyboard.type('After tap')
    await expect.poll(() => readFileSync(p, 'utf8')).toBe(terminalTable + '\nAfter tap')
  })
})

for (const key of ['ArrowDown', 'Enter']) {
  test(`${key} exits the last table cell into a paragraph`, async ({ page, request }) => {
    const { p, id } = await openDoc(request, terminalTable)
    await page.goto(`/doc/${id}`)
    await page.locator('.editor-host td').last().click()
    await page.keyboard.press(key)
    await page.keyboard.type('After key')
    await expect.poll(() => readFileSync(p, 'utf8')).toBe(terminalTable + '\nAfter key')
  })
}

test('the last cell can exit into a paragraph between tables', async ({ page, request }) => {
  const { p, id } = await openDoc(request, terminalTable + '\n' + terminalTable)
  await page.goto(`/doc/${id}`)
  await page.locator('.editor-host table').first().locator('td').last().click()
  await page.keyboard.press('Enter')
  await page.keyboard.type('Between tables')
  await expect.poll(() => readFileSync(p, 'utf8'))
    .toBe(terminalTable + '\nBetween tables\n\n' + terminalTable)
})

test('manages folders from the menu and moves documents home on confirmation', async ({ page, request }) => {
  const name = `folder-${Date.now()}`
  const renamed = `${name} renamed`
  const doc = `${name}-doc`
  await page.goto('/')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const manageFolders = page.getByRole('button', { name: 'Manage folders', exact: true })
  await expect(manageFolders.locator('svg.icon[aria-hidden="true"]')).toBeVisible()
  const menuOrder = await page.locator('.command-menu button').allTextContents()
  expect(menuOrder.indexOf('Create new doc')).toBeLessThan(menuOrder.indexOf('Manage folders'))
  expect(menuOrder.indexOf('Manage folders')).toBeLessThan(menuOrder.indexOf('Settings'))
  await manageFolders.click()
  const dialog = page.getByRole('dialog', { name: 'Manage folders' })
  await expect(dialog.getByLabel('New folder')).toBeFocused()
  const add = dialog.getByRole('button', { name: 'Add', exact: true })
  await expect(add.locator('svg.icon')).toHaveCount(0)
  await expect(add).toHaveCSS('justify-content', 'center')
  await dialog.getByLabel('New folder').fill(name)
  await add.click()
  const renameButton = dialog.getByRole('button', { name: `Rename ${name}`, exact: true })
  await expect(renameButton.locator('svg.icon')).toBeVisible()
  await expect(dialog.getByRole('button', { name: `Delete ${name}`, exact: true }).locator('svg.icon')).toBeVisible()
  await renameButton.click()
  await dialog.getByLabel('Folder name', { exact: true }).fill(renamed)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByRole('button', { name: `Delete ${renamed}`, exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeFocused()
  expect((await request.post('/api/documents', { data: { name: `${renamed}/${doc}` } })).ok()).toBe(true)
  await page.reload()
  await page.getByRole('button', { name: doc, exact: true }).click()
  await expect(page.locator('.file-nav')).toContainText(renamed)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Manage folders', exact: true }).click()
  const moved = `${name} final`
  await dialog.getByRole('button', { name: `Rename ${renamed}`, exact: true }).click()
  await dialog.getByLabel('Folder name', { exact: true }).fill(moved)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  const remove = dialog.getByRole('button', { name: `Delete ${moved}`, exact: true })
  await expect(page.locator('.file-nav')).toContainText(moved)
  await remove.click()
  const warning = dialog.getByText('Its 1 document will move to the home list.', { exact: false })
  await expect(warning).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(warning).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await remove.click()
  await dialog.getByRole('button', { name: 'Remove folder', exact: true }).click()
  await expect(remove).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.file-nav')).not.toContainText(moved)
  await expect(page.locator('.file-nav')).toContainText(`${doc}.md`)
  await page.locator('.ProseMirror').press('End')
  await page.keyboard.type(' still editable')
  await expect.poll(async () => {
    const docs = await (await request.get('/api/documents')).json()
    return docs.find((item: { name: string }) => item.name === `${doc}.md`)?.title
  }).toContain('still editable')
  await page.goto('/')
  await expect(page.locator('.root-drop').getByRole('button', { name: `${doc} still editable`, exact: true })).toBeVisible()
})

test.describe('mobile folder management', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('opens from the menu with readable fields, touch targets, and a focus trap', async ({ page, request }) => {
    const name = `touch-folder-${Date.now()}`
    expect((await request.post('/api/folders', { data: { name } })).ok()).toBe(true)
    await page.goto('/')
    const menu = page.getByRole('button', { name: 'Menu', exact: true })
    await menu.tap()
    await page.getByRole('button', { name: 'Manage folders', exact: true }).tap()
    const dialog = page.getByRole('dialog', { name: 'Manage folders' })
    const input = dialog.getByLabel('New folder')
    await expect(input).toBeFocused()
    await expect(input).toHaveCSS('font-size', '12px')
    await expect(dialog.getByText(name, { exact: true })).toHaveCSS('font-size', '12px')
    const close = dialog.getByRole('button', { name: 'Close', exact: true })
    for (const button of [
      close,
      dialog.getByRole('button', { name: 'Add', exact: true }),
      dialog.getByRole('button', { name: `Rename ${name}`, exact: true }),
      dialog.getByRole('button', { name: `Delete ${name}`, exact: true }),
    ]) {
      const { width, height } = (await button.boundingBox())!
      expect(width).toBeGreaterThanOrEqual(44)
      expect(height).toBeGreaterThanOrEqual(44)
    }
    await close.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(input).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(close).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(menu).toBeFocused()
  })
})

test('remembers a collapsed folder through an editor rename and saves reopening it', async ({ page, request }) => {
  const folder = `collapsed-${Date.now()}`
  const renamed = `${folder} renamed`
  const doc = `${folder}-doc`
  const result = await request.post('/api/documents', { data: { name: `${folder}/${doc}` } })
  expect(result.ok()).toBe(true)
  const { id } = await result.json()
  await page.goto('/')
  await page.getByRole('button', { name: `Collapse ${folder}`, exact: true }).click()

  await page.goto(`/doc/${id}`)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Manage folders', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Manage folders' })
  await dialog.getByRole('button', { name: `Rename ${folder}`, exact: true }).click()
  await dialog.getByLabel('Folder name', { exact: true }).fill(renamed)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByRole('button', { name: `Delete ${renamed}`, exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('link', { name: 'Home' }).click()

  const expand = page.getByRole('button', { name: `Expand ${renamed}`, exact: true })
  const document = page.getByRole('button', { name: doc, exact: true })
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expect(document).toHaveCount(0)
  await expand.click()
  await page.reload()
  await expect(document).toBeVisible()
})

test('reorders expanded, collapsed and empty folders by drag and keyboard', async ({ page, request }) => {
  const prefix = `sort-${Date.now()}`
  const [a, b, c] = ['a', 'b', 'c'].map(suffix => `${prefix}-${suffix}`)
  for (const name of [a, b, c]) {
    expect((await request.post('/api/folders', { data: { name } })).ok()).toBe(true)
  }
  for (const name of [`${a}/first`, `${a}/second`, `${b}/hidden`]) {
    expect((await request.post('/api/documents', { data: { name } })).ok()).toBe(true)
  }
  await page.goto('/')
  const headers = page.locator('.folder-toggle').filter({ hasText: prefix })
  const handle = (name: string) => page.getByRole('button', { name: `Reorder folder ${name}`, exact: true })
  const saved = () => page.waitForResponse(response => response.url().endsWith('/api/folders/order'))
  await expect(headers).toHaveText([`/${a}/`, `/${b}/`, `/${c}/`])
  await page.getByRole('button', { name: `Collapse ${b}` }).click()
  const dragged = saved()
  await handle(a).dragTo(handle(c))
  expect((await dragged).ok()).toBe(true)
  await expect(headers).toHaveText([`/${b}/`, `/${c}/`, `/${a}/`])
  await expect(page.locator(`[data-folder-drop="${a}"] .document-title`)).toHaveCount(2)
  await expect(page.getByRole('button', { name: `Expand ${b}` })).toBeVisible()

  await handle(a).press('Space')
  await expect(handle(a)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  await expect(handle(a)).toHaveAttribute('aria-pressed', 'false')
  await expect(headers).toHaveText([`/${b}/`, `/${c}/`, `/${a}/`])

  await handle(a).press('Space')
  await page.keyboard.press('ArrowUp')
  const dropped = saved()
  await page.keyboard.press('Space')
  expect((await dropped).ok()).toBe(true)
  await expect(page.locator('[aria-live="polite"]')).toContainText(`Dropped folder ${a}`)
  await page.reload()
  await expect(headers).toHaveText([`/${b}/`, `/${a}/`, `/${c}/`])
  await expect(page.getByRole('button', { name: `Expand ${b}` })).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator(`[data-folder-drop="${b}"] .document-title`)).toHaveCount(0)
  await expect(page.locator(`[data-folder-drop="${a}"] .document-title`)).toHaveCount(2)
})

test('dragging a filed document onto an unfiled row moves it to the root', async ({ page, request }) => {
  const folder = `drop-folder-${Date.now()}`
  const filed = `${folder}-doc`
  const unfiled = `${folder}-root`
  expect((await request.post('/api/folders', { data: { name: folder } })).ok()).toBe(true)
  expect((await request.post('/api/documents', { data: { name: `${folder}/${filed}` } })).ok()).toBe(true)
  expect((await request.post('/api/documents', { data: { name: unfiled } })).ok()).toBe(true)
  await page.goto('/')
  const source = page.getByRole('button', { name: filed, exact: true })
  const root = page.locator('.root-drop')
  await source.scrollIntoViewIfNeeded()
  const start = (await source.boundingBox())!
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 - 15, { steps: 4 })
  await expect(root.getByText('Move to home list')).toBeVisible()
  const destination = root.getByRole('button', { name: unfiled, exact: true })
  await destination.scrollIntoViewIfNeeded()
  const end = (await destination.boundingBox())!
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('.root-drop').getByRole('button', { name: filed, exact: true })).toBeVisible()
  const moved = root.getByRole('button', { name: filed, exact: true })
  await moved.scrollIntoViewIfNeeded()
  const sourceBox = (await moved.boundingBox())!
  const folderTarget = page.locator('.folder-block').filter({ has: page.getByRole('button', { name: `Collapse ${folder}` }) })
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2 + 15, { steps: 4 })
  await folderTarget.locator('.dir-row').scrollIntoViewIfNeeded()
  const targetBox = (await folderTarget.locator('.dir-row').boundingBox())!
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(folderTarget.getByRole('button', { name: filed, exact: true })).toBeVisible()
})

test('keyboard reorders documents and announces the result', async ({ page, request }) => {
  const prefix = `keyboard-${Date.now()}`
  await request.post('/api/documents', { data: { name: `${prefix}-one` } })
  await request.post('/api/documents', { data: { name: `${prefix}-two` } })
  await page.goto('/')
  const row = page.locator('.recent-list li').filter({ has: page.getByRole('button', { name: `${prefix}-one`, exact: true }) })
  const handle = row.getByRole('button', { name: `Reorder ${prefix}-one` })
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('End')
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('[aria-live="polite"]')).toContainText(`Dropped ${prefix}-one`)
  await page.reload()
  await expect(page.locator('.root-drop').getByRole('button', { name: `${prefix}-one`, exact: true })).toBeVisible()
  await expect(page.locator('.root-drop').getByRole('button', { name: `${prefix}-two`, exact: true })).toBeVisible()
  const order = await page.locator('.root-drop .document-title').allTextContents()
  expect(order.indexOf(`${prefix}-one`)).toBeGreaterThan(order.indexOf(`${prefix}-two`))
})

test('custom theme roles reach status, outline, history and selection', async ({ page, request }) => {
  const { id } = await openDoc(request, '# Heading\n\nText\n')
  const theme = await (await request.get('/api/theme')).json()
  theme.scheme = 'light'
  Object.assign(theme.light, {
    textSubtle: '#246810', outlineSubtle: '#abcdef', success: '#123456',
    info: '#654321', action: '#345678', primary: '#456789',
  })
  await page.route('**/api/theme', route => route.fulfill({ json: theme }))
  await page.route(`**/api/docs/${id}/history`, route => route.fulfill({
    json: [{ file: 'snapshot.md', mtimeMs: 1700000000000, source: 'you' }],
  }))
  await page.goto(`/doc/${id}`)
  await expect(page.locator('.status-synced')).toHaveCSS('color', 'rgb(18, 52, 86)')
  await expect(page.locator('.home-link .icon')).toHaveCSS('color', 'rgb(36, 104, 16)')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('.command-menu button', { hasText: /^Outline$/ }).click()
  await page.locator('.command-menu button', { hasText: /^History$/ }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.outline button').first()).toHaveCSS('color', 'rgb(171, 205, 239)')
  await expect(page.locator('.outline button').first()).toHaveCSS('font-family', /Lilex/)
  await expect(page.locator('.snap-source')).toHaveCSS('color', 'rgb(36, 104, 16)')
  expect(await page.locator('.ProseMirror').evaluate(element => getComputedStyle(element, '::selection').backgroundColor))
    .toBe('rgb(171, 205, 239)')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ring').trim())).toBe('#345678')
})

test('table header text remains readable in light and dark themes', async ({ page, request }) => {
  const { id } = await openDoc(request, terminalTable)
  await page.goto(`/doc/${id}`)
  const header = page.locator('.editor-host th').first()
  await expect(header).toBeVisible()
  await page.locator('.editor-host td').last().click()
  await page.mouse.move(1, 1)
  const tableButton = page.getByRole('button', { name: 'Insert table', exact: true })
  await expect(tableButton).toHaveAttribute('aria-pressed', 'true')
  const contrast = async (target: typeof header) => target.evaluate(element => {
    const rgba = (color: string) => {
      const values = color.match(/[\d.]+/g)?.map(Number) ?? []
      return [values[0], values[1], values[2], values[3] ?? 1]
    }
    const blend = (front: number[], back: number[]) => {
      const alpha = front[3] + back[3] * (1 - front[3])
      if (!alpha) return [0, 0, 0, 0]
      return [0, 1, 2].map(i => (front[i] * front[3] + back[i] * back[3] * (1 - front[3])) / alpha).concat(alpha)
    }
    let background = [255, 255, 255, 1]
    const parents: Element[] = []
    for (let node: Element | null = element; node; node = node.parentElement) parents.unshift(node)
    for (const node of parents) background = blend(rgba(getComputedStyle(node).backgroundColor), background)
    const foreground = blend(rgba(getComputedStyle(element).color), background)
    const luminance = (color: number[]) => color.slice(0, 3).reduce((sum, channel, i) => {
      const c = channel / 255
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    }, 0)
    const [bright, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
    return {
      ratio: (bright + 0.05) / (dark + 0.05),
      background: background.slice(0, 3).map(Math.round),
      color: foreground.slice(0, 3).map(Math.round),
    }
  })
  for (const theme of ['light', 'dark']) {
    const current = await page.evaluate(async mode => {
      const value = await (await fetch('/api/theme')).json()
      value.scheme = mode
      await fetch('/api/theme', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) })
      return mode
    }, theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', current)
    await page.waitForTimeout(250)
    const headerColors = await contrast(header)
    const buttonColors = await contrast(tableButton)
    console.log(`Table header ${theme} contrast ${headerColors.ratio.toFixed(2)}:1`)
    console.log(`Table button ${theme} background ${buttonColors.background.join(',')} foreground ${buttonColors.color.join(',')} contrast ${buttonColors.ratio.toFixed(2)}:1`)
    expect(headerColors.ratio).toBeGreaterThanOrEqual(4.5)
    expect(buttonColors.background).not.toEqual([136, 160, 168])
    expect(buttonColors.ratio).toBeGreaterThanOrEqual(4.5)
    await tableButton.hover()
    await page.waitForTimeout(200)
    const hovered = await contrast(tableButton)
    expect(hovered.background).not.toEqual([136, 160, 168])
    expect(hovered.ratio).toBeGreaterThanOrEqual(4.5)
    await page.mouse.move(1, 1)
    await page.waitForTimeout(200)
  }
})
