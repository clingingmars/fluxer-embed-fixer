/**
 * Site rules. A link matches when its host is one of `hosts` (or a subdomain
 * of one) AND its path matches one of `paths` (regexes, case-insensitive).
 *
 * Rewriting:
 *   - `fixed`           replace the host with this host (subdomain dropped)
 *   - `fixedByHost`     optional per-original-host override of `fixed`
 *   - `keepSubdomain`   keep the original subdomain in front of `fixed` (www is dropped)
 *   - `keepParams`      query parameters to keep; everything else (tracking) is stripped
 *   - `resolver`        'embedez': ask the EmbedEZ API for an embed URL instead of swapping the host
 *   - `skipSubdomains`  subdomains that are never rewritten (e.g. direct image hosts)
 *
 * The fixer services are third parties and sometimes go down; override or
 * extend any rule with data/sites.json (see README).
 */
export const DEFAULT_SITES = {
  twitter: {
    label: 'Twitter / X',
    hosts: [
      'twitter.com',
      'x.com',
      'nitter.net',
      'xcancel.com',
      'nitter.poast.org',
      'nitter.privacyredirect.com',
      'lightbrd.com',
      'nitter.space',
      'nitter.tiekoetter.com',
    ],
    // BetterTwitFix; FxEmbed (fxtwitter.com) is the fallback if it fails.
    fixed: 'vxtwitter.com',
    fallback: 'fxtwitter.com',
    paths: ['^/(i|[^/]+)/status/\\d+'],
    keepParams: [],
  },
  instagram: {
    label: 'Instagram',
    hosts: ['instagram.com'],
    fixed: 'oginstagram.com',
    paths: [
      '^/share/((p|reels?)/)?[^/]+',
      '^/([^/]+/)?(p|reels?|tv)/[^/]+',
      '^/stories/[^/]+/\\d+',
    ],
    keepParams: ['img_index'],
  },
  tiktok: {
    label: 'TikTok',
    hosts: ['tiktok.com', 'tt.site'],
    fixed: 'a.tnktok.com',
    paths: ['^/@[^/]+/(video|photo)/\\d+', '^/(t|embed)/[^/]+', '^/[A-Za-z0-9]{6,}/?$'],
    keepParams: [],
  },
  reddit: {
    label: 'Reddit',
    hosts: ['reddit.com'],
    fixed: 'vxreddit.com',
    paths: ['^/(r|u|user)/[^/]+/(comments|s)/[^/]+'],
    keepParams: [],
  },
  snapchat: {
    label: 'Snapchat',
    hosts: ['snapchat.com'],
    resolver: 'embedez',
    paths: ['^/p/[^/]+/[^/]+', '^/spotlight/[^/]+', '^/@[^/]+/spotlight/[^/]+'],
    keepParams: [],
  },
  facebook: {
    label: 'Facebook',
    hosts: ['facebook.com'],
    fixed: 'facebed.seria.moe',
    paths: [
      '^/[^/]+/(posts|videos)/',
      '^/share/((v|r|p)/)?[^/]+',
      '^/reel/[^/]+',
      '^/(photo|photo\\.php|watch|story\\.php|permalink\\.php)/?$',
      '^/groups/[^/]+/(posts|permalink)/[^/]+',
    ],
    keepParams: ['fbid', 'v', 'story_fbid', 'id', 'multi_permalinks'],
  },
  tumblr: {
    label: 'Tumblr',
    hosts: ['tumblr.com'],
    fixed: 'tpmblr.com',
    keepSubdomain: true,
    paths: ['^/post/\\d+', '^/[^/]+/\\d+'],
    keepParams: [],
  },
  pinterest: {
    label: 'Pinterest',
    hosts: ['pinterest.com', 'pin.it'],
    resolver: 'embedez',
    paths: ['^/pin/[^/]+', '^/[A-Za-z0-9]+/?$'],
    keepParams: [],
  },
  linkedin: {
    label: 'LinkedIn',
    hosts: ['linkedin.com'],
    fixed: 'li.embeds.now',
    paths: ['^/posts/[^/]+', '^/feed/update/[^/]+', '^/p/[^/]+'],
    keepParams: [],
  },
  ifunny: {
    label: 'iFunny',
    hosts: ['ifunny.co'],
    resolver: 'embedez',
    paths: ['^/(video|picture|gif)/[^/]+'],
    keepParams: [],
  },
  youtube: {
    label: 'YouTube',
    hosts: ['youtube.com', 'youtu.be'],
    fixed: 'koutube.com',
    paths: ['^/watch/?$', '^/playlist/?$', '^/shorts/[^/]+', '^/[A-Za-z0-9_-]{11}/?$'],
    keepParams: ['v', 'list', 't'],
  },
  twitch: {
    label: 'Twitch',
    hosts: ['twitch.tv'],
    fixed: 'fxtwitch.seria.moe',
    paths: ['^/[^/]+/clip/[^/]+'],
    keepParams: [],
  },
  spotify: {
    label: 'Spotify',
    hosts: ['spotify.com'],
    fixed: 'fxspotify.com',
    paths: ['^/([a-z]{2}(-[A-Za-z]+)?|intl-[a-z]+)/track/[^/]+', '^/track/[^/]+'],
    keepParams: [],
  },
  imgur: {
    label: 'Imgur',
    hosts: ['imgur.com'],
    resolver: 'embedez',
    skipSubdomains: ['i'],
    paths: ['^/(gallery|a)/[^/]+', '^/[A-Za-z0-9]{5,}/?$'],
    keepParams: [],
  },
};

/** Default on; names listed in ENABLED_SITES (comma-separated) restrict the set. */
export function activeSiteNames(sites, enabledEnv) {
  const all = Object.keys(sites);
  if (!enabledEnv) return all;
  const wanted = enabledEnv
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return all.filter((n) => wanted.includes(n));
}
