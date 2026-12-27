import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSION_SECRET = 'drive-upload-session-tests-secret-32-bytes';
const { openDriveUploadSession, sealDriveUploadSession } = await import('../lib/drive-upload-session.js');

function session(overrides = {}) {
  return {
    uploadUrl: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
    sessionId: 'session-1', userId: 'user-1', folderId: 'folder-1', name: 'report.pdf',
    mimeType: 'application/pdf', size: 123, exp: Date.now() + 60_000, ...overrides,
  };
}

test('sealed upload session opens with its trusted bindings', () => {
  const expected = session();
  const token = sealDriveUploadSession(expected);
  assert.deepEqual(openDriveUploadSession(token), expected);
});

test('tampered or expired upload sessions are rejected', () => {
  const token = sealDriveUploadSession(session());
  const altered = `${token[0] === 'A' ? 'B' : 'A'}${token.slice(1)}`;
  assert.equal(openDriveUploadSession(altered), null);
  assert.equal(openDriveUploadSession(sealDriveUploadSession(session({ exp: Date.now() - 10_000 }))), null);
});

test('upload sessions reject untrusted Google URLs and incomplete metadata', () => {
  assert.equal(openDriveUploadSession(sealDriveUploadSession(session({ uploadUrl: 'https://evil.googleapis.com/upload/drive/v3/files' }))), null);
  assert.equal(openDriveUploadSession(sealDriveUploadSession(session({ sessionId: '' }))), null);
  assert.equal(openDriveUploadSession(sealDriveUploadSession(session({ size: -1 }))), null);
});
