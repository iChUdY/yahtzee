// The bundled page uses relative URLs by default. A deployment can opt into
// absolute URLs for external link-preview fetchers without hardcoding a host.
export function shareMetadata(html, base) {
  if (!base) return html;
  const url = new URL(base);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Public preview URL must be an HTTP(S) base without credentials, query, or fragment');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  const attr = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const cover = attr(new URL('assets/art/yahtzee-desktop-preview.jpg', url).href);
  return html
    .replace(/(<meta property="og:url" content=")[^"]*"/, (_match, prefix) => `${prefix}${attr(url.href)}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, (_match, prefix) => `${prefix}${attr(url.href)}"`)
    .replace(/(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*"/g, (_match, prefix) => `${prefix}${cover}"`);
}
