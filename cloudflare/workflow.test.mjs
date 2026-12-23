import assert from 'node:assert/strict'
import test from 'node:test'
import { canManageLot, canReceiveLot, classifyReceipt } from './workflow.ts'

test('receipt records exact and discrepant quantities', () => {
  assert.equal(classifyReceipt(250, 250), 'Reçu')
  assert.equal(classifyReceipt(250, 248), 'Reçu avec écart')
  assert.equal(classifyReceipt(0.3, 0.1 + 0.2), 'Reçu')
})

test('only the current holder can manage a lot outside transit', () => {
  assert.equal(canManageLot('sender-1', 'sender-1', 'Reçu'), true)
  assert.equal(canManageLot('sender-1', 'stranger', 'Reçu'), false)
  assert.equal(canManageLot('sender-1', 'sender-1', 'En transit'), false)
})

test('only the assigned verified account can acknowledge transit', () => {
  assert.equal(canReceiveLot('receiver-1', 'receiver@example.test', 'receiver-1', 'receiver@example.test', 'En transit'), true)
  assert.equal(canReceiveLot('receiver-1', 'receiver@example.test', 'stranger', 'receiver@example.test', 'En transit'), false)
  assert.equal(canReceiveLot('receiver-1', 'receiver@example.test', 'receiver-1', 'changed@example.test', 'En transit'), false)
  assert.equal(canReceiveLot('receiver-1', 'receiver@example.test', 'receiver-1', 'receiver@example.test', 'Reçu'), false)
})
