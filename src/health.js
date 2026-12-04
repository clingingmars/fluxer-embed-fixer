/**
 * Checks whether each fixer host is alive and remembers the last failure, so
 * the bot can drop to a site's fallback host when its primary fixer is down.
 */
const HEALTH_TIMEOUT_MS = 8_000;
const FAILURE_TTL_MS = 10 * 60_000;

const lastFailureAt = new Map();
const inFlight = new Set();

async function probe(url) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      headers: {'user-agent': 'fluxer-embed-fixer'},
    });
    // 2xx or a redirect (fixers often 302 to a results page) means "up".
    return res.status < 400;
  } catch {
    return false;
  }
}

export function isHealthy(host) {
  const at = lastFailureAt.get(host);
  if (!at) return true;
  if (Date.now() - at > FAILURE_TTL_MS) {
    lastFailureAt.delete(host);
    return true;
  }
  return false;
}

/** Probe a host and record the outcome. Safe to call repeatedly. */
export async function checkHost(host) {
  if (!host || inFlight.has(host)) return;
  inFlight.add(host);
  try {
    const ok = await probe(`https://${host}/`);
    if (ok) lastFailureAt.delete(host);
    else {
      lastFailureAt.set(host, Date.now());
      console.warn(`fixer ${host} failed its health check; using fallbacks for 10m`);
    }
  } finally {
    inFlight.delete(host);
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Probe every unique host referenced by the site rules (background, best effort). */
export function checkAllHosts(sites) {
  const hosts = new Set();
  for (const rule of Object.values(sites)) {
    if (rule.fixed) hosts.add(rule.fixed);
    if (rule.fallback) hosts.add(rule.fallback);
    for (const h of Object.values(rule.fixedByHost || {})) hosts.add(h);
  }
  for (const h of hosts) checkHost(h).catch(() => {});
}

/** Prefer the primary URL; use the fallback when the primary host is unhealthy. */
export function pick(url, fallback) {
  if (!url) return fallback || null;
  const host = hostOf(url);
  if (host && !isHealthy(host) && fallback) return fallback;
  return url;
}
