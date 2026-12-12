/** The locale-aware router accepts a local path without the locale prefix. */
export function getPostAuthDestination(search: string): string {
  const target = new URLSearchParams(search).get('returnTo');
  if (!target?.startsWith('/') || target.startsWith('//') || /[\\\n\r\t]/.test(target)) {
    return '/dashboard';
  }

  const base = 'https://local.invalid';
  const url = new URL(target, base);
  if (url.origin !== base || url.pathname.startsWith('//') || /^\/auth\/?$/.test(url.pathname)) {
    return '/dashboard';
  }

  return url.pathname + url.search + url.hash;
}
