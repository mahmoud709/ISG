import test from 'node:test';
import assert from 'node:assert/strict';
import { getZipLimitViolation, MAX_ZIP_BYTES, MAX_ZIP_FILES } from '../lib/zip-policy.js';

test('ZIP preflight accepts folders at the supported limits', () => {
  assert.equal(getZipLimitViolation(Array.from({ length: MAX_ZIP_FILES }, () => ({ size: 0 }))), null);
  assert.equal(getZipLimitViolation([{ size: MAX_ZIP_BYTES }]), null);
});

test('ZIP preflight reports file-count and aggregate-size overages', () => {
  assert.equal(getZipLimitViolation(Array.from({ length: MAX_ZIP_FILES + 1 }, () => ({ size: 0 }))).fileCount, MAX_ZIP_FILES + 1);
  const tooLarge = getZipLimitViolation([{ size: MAX_ZIP_BYTES + 1 }]);
  assert.equal(tooLarge.totalBytes, MAX_ZIP_BYTES + 1);
});
