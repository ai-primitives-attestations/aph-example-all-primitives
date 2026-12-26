const fs = require('node:fs');
const path = require('node:path');

const fixturePath = process.argv[2] || path.join(__dirname, '../fixtures/sample.json');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
if (fixture.synthetic !== true || !Array.isArray(fixture.items) || fixture.items.length === 0) {
  throw new Error('Expected a synthetic fixture with at least one item');
}
process.stdout.write(`${JSON.stringify({ fixture: 'synthetic', items: fixture.items.length, result: 'ok' })}\n`);
