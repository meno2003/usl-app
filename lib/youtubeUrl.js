/**
 * Extract a YouTube video id from a watch URL, youtu.be, embed URL, or a bare 11-char id.
 * @param {unknown} input
 * @returns {string | null}
 */
export function parseYouTubeVideoId(input) {
  const s = String(input ?? '').trim();
  if (!s) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const h = u.hostname.replace(/^www\./, '');
    if (h === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return id && id.length >= 6 ? id : null;
    }
    if (h.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,}$/.test(v)) return v;
      const m = u.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/);
      if (m && m[2]) return m[2];
    }
  } catch {
    return null;
  }
  return null;
}
