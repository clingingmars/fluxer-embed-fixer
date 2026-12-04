import fs from 'node:fs';
import path from 'node:path';
import {DEFAULT_SITES} from './sites.js';

const dataDir = process.env.DATA_DIR || './data';
const settingsPath = () => path.join(dataDir, 'settings.json');
const sitesPath = () => path.join(dataDir, 'sites.json');

function emptySettings() {
  return {disabledChannels: [], disabledSites: [], suppressOriginal: true};
}

export function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return {
      ...emptySettings(),
      ...raw,
      disabledChannels: (raw.disabledChannels || []).map(String),
      disabledSites: (raw.disabledSites || []).map(String),
    };
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('settings.json parse failed; using defaults', err.message);
    return emptySettings();
  }
}

export function saveSettings(doc) {
  fs.mkdirSync(dataDir, {recursive: true});
  const tmp = `${settingsPath()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n');
  fs.renameSync(tmp, settingsPath());
}

/** Built-in sites merged with optional data/sites.json (same shape; `null` removes a site). */
export function loadSites() {
  const sites = {...DEFAULT_SITES};
  try {
    const custom = JSON.parse(fs.readFileSync(sitesPath(), 'utf8'));
    for (const [name, rule] of Object.entries(custom)) {
      if (rule === null) delete sites[name];
      else if (rule && Array.isArray(rule.hosts) && (typeof rule.fixed === 'string' || rule.resolver === 'embedez')) {
        sites[name] = rule;
      } else console.error(`sites.json: ignoring invalid entry "${name}"`);
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('sites.json parse failed; using built-ins', err.message);
  }
  return sites;
}
