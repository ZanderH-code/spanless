import assert from 'node:assert/strict'
import test from 'node:test'
import { checkRemoteReferences } from './check-build.mjs'

test('allows inert URL text and namespace strings', () => {
  assert.deepEqual(
    checkRemoteReferences(
      'Documentation: https://example.test and xmlns="http://www.w3.org/2000/svg"',
    ),
    [],
  )
})

test('detects remote HTML assets and links', () => {
  assert.equal(checkRemoteReferences('<script src="https://cdn.example/app.js">').length, 1)
  assert.equal(checkRemoteReferences('<a href="https://example.test">').length, 1)
})

test('detects remote CSS and JavaScript endpoints', () => {
  assert.equal(checkRemoteReferences('background:url(https://cdn.example/image.png)').length, 1)
  assert.equal(checkRemoteReferences('fetch("https://api.example/data")').length, 1)
  assert.equal(checkRemoteReferences('new WebSocket(`wss://socket.example`)').length, 1)
  assert.equal(checkRemoteReferences('new EventSource("http://events.example")').length, 1)
})
