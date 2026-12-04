import { applyOrder } from './documentOrder'

it('unknown (new) documents go first by mtime, then the saved order', () => {
  const rows = [
    { name: 'old.md', mtime: 1 },
    { name: 'mid.md', mtime: 2 },
    { name: 'new.md', mtime: 3 },
  ]
  expect(applyOrder(rows, ['mid', 'old']).map(r => r.name)).toEqual(['new.md', 'mid.md', 'old.md'])
})

it('drops names that are no longer live', () => {
  const rows = [{ name: 'keep.md', mtime: 1 }]
  expect(applyOrder(rows, ['gone', 'keep']).map(r => r.name)).toEqual(['keep.md'])
})

it('keeps the same filename when it lives in two places', () => {
  const rows = [
    { name: 'test.md', folder: 'test', mtime: 1 },
    { name: 'test.md', folder: '', mtime: 2 },
  ]
  expect(applyOrder(rows, ['test']).map(r => r.folder)).toEqual(['test', ''])
})

it('empty order keeps mtime sort', () => {
  const rows = [
    { name: 'a.md', mtime: 1 },
    { name: 'b.md', mtime: 2 },
  ]
  expect(applyOrder(rows, []).map(r => r.name)).toEqual(['b.md', 'a.md'])
})
