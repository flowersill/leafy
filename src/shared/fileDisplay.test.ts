import { fileStem } from './fileDisplay'

it('is the basename without .md', () => {
  expect(fileStem('/home/user/files/foo.md')).toBe('foo')
  expect(fileStem('/home/user/files/render/path/to/filename.md')).toBe('filename')
  expect(fileStem('/tmp/notes.md')).toBe('notes')
})
