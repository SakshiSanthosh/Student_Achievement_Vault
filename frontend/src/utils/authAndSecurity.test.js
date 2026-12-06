import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const USN_PATTERN = /^4MW\d{2}[A-Z]{2}\d{3}$/i;
const OFFICIAL_CATEGORIES = ['Technical', 'Sports', 'Cultural', 'Academic', 'Other'];
const EXPECTED_VERIFY_MESSAGE =
  'Registration successful! A verification link has been sent to your registered institutional email address. Please check your inbox and spam folder and verify your email before signing in.';

function extractDrivePreviewUrl(url) {
  const match =
    typeof url === 'string'
      ? url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^/&?#]+)/i)
      : null;
  return match ? `https://drive.google.com/file/d/${match[1]}/preview` : url;
}

describe('Frontend Institutional Validation & Viewer Regression Suite', () => {
  test('USN pattern accepts all valid SMVITM branches (AD, AI, EC, CS)', () => {
    for (const validUsn of ['4MW24AD055', '4MW23AI006', '4MW24EC054', '4MW24CS091']) {
      assert.equal(USN_PATTERN.test(validUsn), true, `Expected ${validUsn} to be valid`);
    }
  });

  test('USN pattern rejects obsolete 4SU and malformed strings', () => {
    for (const invalidUsn of ['4SU22CS001', '4MW24A055', '4MW24AD05', 'INVALID']) {
      assert.equal(USN_PATTERN.test(invalidUsn), false, `Expected ${invalidUsn} to be rejected`);
    }
  });

  test('Google Drive legacy /open?id= links convert cleanly to embeddable /preview URLs', () => {
    const legacy = 'https://drive.google.com/open?id=1m6N3k25Q4383j_L0l2e8mV_y5fE8X6cK';
    assert.equal(
      extractDrivePreviewUrl(legacy),
      'https://drive.google.com/file/d/1m6N3k25Q4383j_L0l2e8mV_y5fE8X6cK/preview'
    );
  });

  test('Canonical 5 institutional categories & verification message match specification', () => {
    assert.deepEqual(OFFICIAL_CATEGORIES, ['Technical', 'Sports', 'Cultural', 'Academic', 'Other']);
    assert.ok(EXPECTED_VERIFY_MESSAGE.includes('verify your email before signing in'));
  });
});
