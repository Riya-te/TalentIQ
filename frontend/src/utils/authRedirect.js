import { ROLE_HOME } from './constants.js';

function hasControlChar(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that a post-login redirect pathname is strictly an internal app path
 * permitted for the authenticated user's role.
 * Rejects protocol-relative URLs (//host), backslash tricks (/\host), schemes, and control chars.
 */
export function isPathAllowedForRole(pathname, role) {
  if (typeof pathname !== 'string' || !pathname) {
    return false;
  }
  if (
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname.includes('\\') ||
    pathname.includes('://') ||
    hasControlChar(pathname)
  ) {
    return false;
  }
  if (pathname === '/unauthorized' || pathname === '/login') {
    return false;
  }
  if (pathname === '/super-admin' || pathname.startsWith('/super-admin/')) {
    return role === 'super_admin';
  }
  if (pathname === '/candidate' || pathname.startsWith('/candidate/')) {
    return role === 'candidate';
  }
  if (pathname === '/recruiter' || pathname.startsWith('/recruiter/')) {
    return role === 'recruiter' || role === 'admin';
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return role === 'admin';
  }
  return true;
}

export function buildSafeRedirectTarget(from, role) {
  const fallback = ROLE_HOME[role] || '/';
  const pathname = from?.pathname;
  if (!isPathAllowedForRole(pathname, role)) {
    return fallback;
  }
  const rawSearch = typeof from?.search === 'string' ? from.search : '';
  const safeSearch =
    rawSearch.startsWith('?') && !hasControlChar(rawSearch) ? rawSearch : '';
  return `${pathname}${safeSearch}`;
}
