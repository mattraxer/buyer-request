import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const order = JSON.parse(readFileSync('order.json', 'utf8'))
const matched = order.items.filter(item => item.status === 'matched')
assert.equal(order.items.length, order.totalCount)
assert.equal(matched.length, order.processedCount)
assert.equal(new Set(order.items.map(item => item.id)).size, 10)
for (const item of matched) {
  assert.equal(item.quantity * item.unitPriceKopecks, item.lineTotalKopecks)
}
const total = matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0)
assert.equal(total, order.totalKopecks)
assert.equal(total, 13178600)
assert.deepEqual(order.items.filter(item => item.status === 'pending').map(item =>
  [item.id, item.unitPriceKopecks, item.lineTotalKopecks]), [[10, null, null]])
assert.equal(readFileSync(order.invoice.filename).subarray(0, 5).toString(), '%PDF-')
console.log('Проверено 10 строк, сумма 131 786 ₽, PDF на месте')
