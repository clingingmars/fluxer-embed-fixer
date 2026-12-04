/** Pure link detection / rewriting (no network, no Fluxer client). */

const URL_RE = /<?https?:\/\/[^\s<>()\[\]|]+>?/gi;
const IGNORE_RE = /\bfxignore\b/i;

/** Remove content where links must not be touched: code blocks, inline code, spoilers. */
function stripProtected(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/\|\|[\s\S]*?\|\|/g, ' ');
}

/** Returns the subdomain part ('' when none, 'www' kept as-is) or null when host does not belong to domain. */
function subdomainOf(host, domain) {
  if (host === domain) return '';
  if (host.endsWith(`.${domain}`)) return host.slice(0, -domain.length - 1);
  return null;
}

function cleanQuery(url, keepParams = []) {
  const kept = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (keepParams.includes(k)) kept.append(k, v);
  const q = kept.toString();
  return q ? `?${q}` : '';
}

/**
 * @param {string} content message text
 * @param {Record<string, any>} sites site rules (see sites.js)
 * @param {{disabledSites?: string[], enabledSites?: string[], max?: number}} opts
 * @returns {{site: string, label: string, original: string, fixed: string|null,
 *            fallback: string|null, resolver: string|null, query: string}[]}
 *   `fixed` is null for resolver-based sites; `query` is the cleaned original URL to resolve;
 *   `fallback` is the same URL on a second fixer host, used if the primary fails.
 */
export function findFixableLinks(content, sites, {disabledSites = [], enabledSites = null, max = 5} = {}) {
  if (!content || IGNORE_RE.test(content)) return [];
  const text = stripProtected(content);
  const out = [];
  const seen = new Set();
  for (const raw of text.match(URL_RE) || []) {
    // <https://...> is the markdown way to say "no embed": respect it.
    if (raw.startsWith('<') && raw.endsWith('>')) continue;
    const clean = raw.replace(/^<|>$/g, '').replace(/[.,!?;:'"*_~]+$/, '');
    let url;
    try {
      url = new URL(clean);
    } catch {
      continue;
    }
    const host = url.hostname.toLowerCase();
    for (const [name, rule] of Object.entries(sites)) {
      if (disabledSites.includes(name)) continue;
      if (enabledSites && !enabledSites.includes(name)) continue;

      let domain = null;
      let sub = null;
      for (const h of rule.hosts) {
        const s = subdomainOf(host, h);
        if (s !== null) {
          domain = h;
          sub = s;
          break;
        }
      }
      if (domain === null) continue;
      // From here the site owns this link: either rewrite it or leave it alone.
      if ((rule.skipSubdomains || []).includes(sub)) break;
      const paths = rule.paths || (rule.pathPattern ? [rule.pathPattern] : null);
      if (paths && !paths.some((p) => new RegExp(p, 'i').test(url.pathname))) break;

      const query = cleanQuery(url, rule.keepParams || []);
      const path = url.pathname + query;
      const bareSub = sub === 'www' ? '' : sub;
      let key;
      let entry;
      if (rule.resolver) {
        const q = `https://${bareSub ? `${bareSub}.` : ''}${domain}${path}`;
        key = q;
        entry = {site: name, label: rule.label || name, original: clean, fixed: null, fallback: null, resolver: rule.resolver, query: q};
      } else {
        const target = (rule.fixedByHost && rule.fixedByHost[domain]) || rule.fixed;
        const fixedHost = rule.keepSubdomain && bareSub ? `${bareSub}.${target}` : target;
        key = `https://${fixedHost}${path}`;
        const fallback = rule.fallback ? `https://${fixedHost}${path}`.replace(`https://${fixedHost}/`, `https://${rule.fallback}/`) : null;
        entry = {site: name, label: rule.label || name, original: clean, fixed: key, fallback, resolver: null, query: key};
      }
      if (!seen.has(key)) {
        seen.add(key);
        out.push(entry);
      }
      break;
    }
    if (out.length >= max) break;
  }
  return out;
}
