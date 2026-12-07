// utils/postLinks.js — 🆕 links to a published post on its platform
//
// Uses the permalink saved at publish time when there is one, otherwise builds
// the URL from the platform's post id (works for older posts too).

const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * @param {string} platform  'youtube' | 'facebook' | 'instagram' | 'twitter' | 'x' | 'linkedin' | 'threads' …
 * @param {{ permalinkUrl?: string, platformPostId?: string, postId?: string }} result  a platformResult or page result
 * @returns {string|null}
 */
export const getPostUrl = (platform, result = {}) => {
  const saved = clean(result.permalinkUrl);
  if (saved) return saved;

  const id = clean(result.platformPostId) || clean(result.postId);
  if (!id) return null;

  switch (String(platform || '').toLowerCase()) {
    case 'youtube':
      return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
    case 'facebook': {
      // Page posts come back as "<pageId>_<postId>"; photo posts as a bare id
      const [pageId, postId] = id.split('_');
      return postId
        ? `https://www.facebook.com/${encodeURIComponent(pageId)}/posts/${encodeURIComponent(postId)}`
        : `https://www.facebook.com/${encodeURIComponent(id)}`;
    }
    case 'twitter':
    case 'x':
      return `https://x.com/i/web/status/${encodeURIComponent(id)}`;
    case 'linkedin':
      return id.startsWith('urn:') ? `https://www.linkedin.com/feed/update/${encodeURIComponent(id)}/` : null;
    // Instagram / Threads ids can't be turned into a URL — they need the saved permalink
    default:
      return null;
  }
};

const LABELS = { youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', twitter: 'X', x: 'X', linkedin: 'LinkedIn', threads: 'Threads' };

/** "View on YouTube" */
export const viewOnLabel = (platform) => `View on ${LABELS[String(platform || '').toLowerCase()] || 'platform'}`;
