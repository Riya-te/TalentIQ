import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPathAllowedForRole, buildSafeRedirectTarget } from '../src/utils/authRedirect.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

test('isPathAllowedForRole rejects protocol-relative, backslash, scheme, and control-char redirects', () => {
  const malicious = [
    '//evil.example',
    '//evil.example/login',
    '/\\evil.example',
    '\\evil.example',
    'https://evil.example/candidate/dashboard',
    'http://evil.example',
    'javascript:alert(1)',
    '/candidate/dashboard\r\nSet-Cookie: x=y',
    '/login',
    '/unauthorized',
    '',
    null,
    undefined,
  ];
  for (const target of malicious) {
    assert.equal(isPathAllowedForRole(target, 'candidate'), false, `Should reject: ${String(target)}`);
    assert.equal(isPathAllowedForRole(target, 'recruiter'), false, `Should reject: ${String(target)}`);
    assert.equal(isPathAllowedForRole(target, 'admin'), false, `Should reject: ${String(target)}`);
  }
});

test('isPathAllowedForRole and buildSafeRedirectTarget enforce RBAC and preserve valid internal paths', () => {
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/candidate/jobs', search: '?page=2' }, 'candidate'),
    '/candidate/jobs?page=2'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/admin/dashboard', search: '' }, 'candidate'),
    '/candidate/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/recruiter/intelligence', search: '' }, 'recruiter'),
    '/recruiter/intelligence'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/recruiter/dashboard', search: '' }, 'admin'),
    '/recruiter/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/candidate/resume', search: '' }, 'recruiter'),
    '/recruiter/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/super-admin/dashboard', search: '' }, 'super_admin'),
    '/super-admin/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/super-admin/payments', search: '' }, 'admin'),
    '/admin/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/super-admin/dashboard', search: '' }, 'recruiter'),
    '/recruiter/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/super-admin/dashboard', search: '' }, 'candidate'),
    '/candidate/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '//evil.example', search: '?phish=1' }, 'candidate'),
    '/candidate/dashboard'
  );
  assert.equal(
    buildSafeRedirectTarget({ pathname: '/jobs/123', search: 'not-a-query' }, 'candidate'),
    '/jobs/123'
  );
});

test('auth and registration pages use proper autocomplete attributes', () => {
  const login = fs.readFileSync(path.join(rootDir, 'frontend/src/pages/public/LoginPage.jsx'), 'utf8');
  assert.match(login, /autoComplete="email"/);
  assert.match(login, /autoComplete="current-password"/);

  const regCand = fs.readFileSync(path.join(rootDir, 'frontend/src/pages/public/RegisterCandidatePage.jsx'), 'utf8');
  assert.match(regCand, /autoComplete="name"/);
  assert.match(regCand, /autoComplete="email"/);
  assert.match(regCand, /autoComplete="new-password"/);

  const regRec = fs.readFileSync(path.join(rootDir, 'frontend/src/pages/public/RegisterRecruiterPage.jsx'), 'utf8');
  assert.match(regRec, /autoComplete="name"/);
  assert.match(regRec, /autoComplete="email"/);
  assert.match(regRec, /autoComplete="new-password"/);
  assert.match(regRec, /autoComplete="organization"/);

  const invite = fs.readFileSync(path.join(rootDir, 'frontend/src/pages/public/AcceptInvitationPage.jsx'), 'utf8');
  assert.match(invite, /autoComplete="one-time-code"/);
  assert.match(invite, /autoComplete="name"/);
  assert.match(invite, /autoComplete="new-password"/);

  const settings = fs.readFileSync(path.join(rootDir, 'frontend/src/pages/shared/SettingsPage.jsx'), 'utf8');
  assert.match(settings, /autoComplete="current-password"/);
  assert.match(settings, /autoComplete="new-password"/);
});

test('root and frontend vercel.json configure SPA routing (preserving static assets) and security headers', () => {
  const rootCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8'));
  const feCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'frontend/vercel.json'), 'utf8'));

  for (const [label, target] of [
    ['root services.frontend', rootCfg.services.frontend],
    ['frontend/vercel.json', feCfg],
  ]) {
    assert.ok(Array.isArray(target.headers) && target.headers.length > 0, `${label} missing headers`);
    const hdrMap = Object.fromEntries(target.headers[0].headers.map((h) => [h.key, h.value]));
    assert.equal(hdrMap['X-Content-Type-Options'], 'nosniff');
    assert.equal(hdrMap['X-Frame-Options'], 'DENY');
    assert.equal(hdrMap['Referrer-Policy'], 'strict-origin-when-cross-origin');
    assert.equal(hdrMap['Permissions-Policy'], 'camera=(), microphone=(), geolocation=()');
    assert.match(hdrMap['Content-Security-Policy'], /fonts\.googleapis\.com/);
    assert.match(hdrMap['Content-Security-Policy'], /fonts\.gstatic\.com/);
    assert.match(hdrMap['Content-Security-Policy'], /checkout\.razorpay\.com/);

    assert.ok(Array.isArray(target.rewrites) && target.rewrites.length > 0, `${label} missing SPA rewrite`);
    const pattern = new RegExp(`^${target.rewrites[0].source}$`);
    for (const spaPath of ['/login', '/register/candidate', '/register/recruiter', '/accept-invitation', '/candidate/dashboard', '/jobs/123']) {
      assert.equal(pattern.test(spaPath), true, `${label} should rewrite SPA route ${spaPath}`);
    }
    for (const staticPath of ['/assets/index-abc123.js', '/images/recruiter-team.jpg', '/favicon.svg', '/favicon.ico', '/apple-touch-icon.png', '/TalentIQ_video.mp4']) {
      assert.equal(pattern.test(staticPath), false, `${label} must NOT rewrite static asset ${staticPath}`);
    }
  }
});
