import os from 'node:os'
import { publicUrls, wsUrl } from './urls'

it('prints localhost and hostname URLs', () => {
  expect(publicUrls(4300, '/doc/abc')).toEqual([
    'http://127.0.0.1:4300/doc/abc',
    `http://${os.hostname()}:4300/doc/abc`,
  ])
})

it('uses wss on https pages', () => {
  expect(wsUrl('https:', 'pi.example:4300', 'abc')).toBe('wss://pi.example:4300/ws/abc')
  expect(wsUrl('http:', '127.0.0.1:4300', 'abc')).toBe('ws://127.0.0.1:4300/ws/abc')
})
