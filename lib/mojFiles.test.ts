import assert from 'node:assert/strict';
import { quarterOf, officialFile, dealPath } from './mojFiles';
assert.equal(quarterOf('2026-07-31'), '2026-Q3');
assert.equal(quarterOf('2025-12-31'), '2025-Q4');
assert.equal(quarterOf('2024-01-01'), '2024-Q1');
assert.ok(officialFile('2026-07-31').endsWith('/7f7def72-977f-4bc2-a7b4-e60e87507252'));
// every quarter held so far has its own file
const seen = new Set<string>();
for (let y = 2021, k = 2; y < 2026 || k <= 3; k === 4 ? (y++, k = 1) : k++) seen.add(officialFile(`${y}-${String(k * 3).padStart(2, '0')}-01`));
assert.equal(seen.size, 22);
assert.ok(!seen.has('https://open.data.gov.sa/ar/datasets'));
assert.equal(officialFile('2027-02-01'), 'https://open.data.gov.sa/ar/datasets');
assert.equal(dealPath({ ref: '38602678', deal_date: '2026-07-31' }), '/transactions?ref=38602678&from=2026-07-31');
console.log('mojFiles ok');
