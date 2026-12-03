/** True only for URLs on this app's own origin whose path starts with /api/. */
export function isSameOriginApiUrl(url: string, document: Document): boolean {
  const origin = document.defaultView?.location.origin;
  let parsed: URL;
  try {
    parsed = new URL(url, document.baseURI);
  } catch {
    return false;
  }
  return parsed.origin === origin && parsed.pathname.startsWith('/api/');
}
