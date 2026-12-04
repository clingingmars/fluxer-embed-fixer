import test from 'node:test';
import assert from 'node:assert/strict';
import {isHealthy, pick} from '../src/health.js';

test('pick returns the primary URL by default', () => {
  assert.equal(pick('https://a.test/x', 'https://b.test/x'), 'https://a.test/x');
});

test('pick tolerates nulls', () => {
  assert.equal(pick(null, 'https://b.test/x'), 'https://b.test/x');
  assert.equal(pick(null, null), null);
});
