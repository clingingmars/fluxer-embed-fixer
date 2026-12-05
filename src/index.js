import {Client, Events, parsePrefixCommand} from '@fluxerjs/core';
import {loadSettings, loadSites, saveSettings} from './config.js';
import {findFixableLinks} from './fix.js';
import {canManage} from './permissions.js';
import {activeSiteNames} from './sites.js';
import {checkAllHosts, checkHost, pick} from './health.js';

const PREFIX = process.env.BOT_PREFIX || '!';
const CMD = (process.env.COMMAND_NAME || 'fixembed').toLowerCase();
const INSTANCE = process.env.FLUXER_INSTANCE_URL;
const TOKEN = process.env.FLUXER_BOT_TOKEN;
const MAX_LINKS = Math.max(1, Number(process.env.MAX_LINKS_PER_MESSAGE) || 5);
const HEALTH_CHECK_MS = Math.max(60_000, Number(process.env.HEALTH_CHECK_MS) || 600_000);
const SUPPRESS_EMBEDS_FLAG = 4;

if (!INSTANCE) {
  console.error('FLUXER_INSTANCE_URL is required');
  process.exit(1);
}
if (!TOKEN) {
  console.error('FLUXER_BOT_TOKEN is required');
  process.exit(1);
}

const EMBEDEZ_TOKEN = process.env.EMBEDEZ_TOKEN || '';
const NO_PING = {parse: [], users: [], roles: [], repliedUser: false};
const sites = loadSites();
const envSites = process.env.ENABLED_SITES || '';
const enabledSites = activeSiteNames(sites, envSites);

const HELP = `**Fluxer Embed Fixer**
Rewrites social-media links (Twitter/X, Instagram, TikTok, Reddit, ...) into versions that embed properly, and hides the original broken embed.
Add \`fxignore\` anywhere in your message to skip it, or wrap a link in \`<>\`.

**Managers**
\`${PREFIX}${CMD} off [#channel]\` / \`${PREFIX}${CMD} on [#channel]\` — disable / enable in a channel
\`${PREFIX}${CMD} site <name> off|on\` — toggle one site
\`${PREFIX}${CMD} suppress on|off\` — hide the original embed (needs Manage Messages)
\`${PREFIX}${CMD} status\` — show settings and supported sites`;

let warnedSuppress = false;

const client = await Client.fromDiscovery(INSTANCE);
client.on('error', (err) => console.error('client error', err?.message || err));

function extractChannelId(args) {
  for (const a of args) {
    const m = String(a).match(/(\d{16,22})/);
    if (m) return m[1];
  }
  return null;
}

async function requireManager(message) {
  if (!message.guildId) {
    await message.reply('Use this in a community.');
    return false;
  }
  const guild = await client.guilds.fetch(message.guildId).catch(() => null);
  if (!(await canManage(guild, message.author.id))) {
    await message.reply({content: 'Only a manager role can change these settings.', allowedMentions: NO_PING});
    return false;
  }
  return true;
}

async function handleCommand(message, parsed) {
  const args = parsed.args || [];
  const sub = String(args[0] || 'help').toLowerCase();
  const rest = args.slice(1);
  const reply = (content) => message.reply({content, allowedMentions: NO_PING});

  if (sub === 'help' || sub === '?') return reply(HELP);

  if (sub === 'status') {
    const s = loadSettings();
    const lines = enabledSites.map((n) => `${s.disabledSites.includes(n) ? '✗' : '✓'} ${sites[n].label || n} (\`${n}\`)`);
    return reply(
      `**Fluxer Embed Fixer**\nOriginal embed suppression: **${s.suppressOriginal ? 'on' : 'off'}**\n` +
        `Disabled channels: ${s.disabledChannels.length ? s.disabledChannels.map((c) => `<#${c}>`).join(', ') : 'none'}\n\n` +
        lines.join('\n'),
    );
  }

  if (!(await requireManager(message))) return;
  const s = loadSettings();

  if (sub === 'off' || sub === 'on') {
    const id = extractChannelId(rest) || message.channelId;
    s.disabledChannels = s.disabledChannels.filter((c) => c !== id);
    if (sub === 'off') s.disabledChannels.push(id);
    saveSettings(s);
    return reply(`Embed fixing is now **${sub}** in <#${id}>.`);
  }

  if (sub === 'site') {
    const name = String(rest[0] || '').toLowerCase();
    const state = String(rest[1] || '').toLowerCase();
    if (!enabledSites.includes(name) || !['on', 'off'].includes(state)) {
      return reply(`Usage: \`${PREFIX}${CMD} site <name> on|off\`. Sites: ${enabledSites.map((n) => `\`${n}\``).join(', ')}`);
    }
    s.disabledSites = s.disabledSites.filter((n) => n !== name);
    if (state === 'off') s.disabledSites.push(name);
    saveSettings(s);
    return reply(`\`${name}\` is now **${state}**.`);
  }

  if (sub === 'suppress') {
    const state = String(rest[0] || '').toLowerCase();
    if (!['on', 'off'].includes(state)) return reply(`Usage: \`${PREFIX}${CMD} suppress on|off\``);
    s.suppressOriginal = state === 'on';
    saveSettings(s);
    return reply(`Hiding the original embed is now **${state}**.`);
  }

  return reply(`Unknown subcommand. Try \`${PREFIX}${CMD} help\`.`);
}

/** Ask the EmbedEZ API for an embed URL (used by sites without a host-swap fixer). */
async function resolveEmbedEz(query) {
  try {
    const url = new URL('https://embedez.com/api/v1/providers/combined');
    url.searchParams.set('q', query);
    const res = await fetch(url, {
      headers: EMBEDEZ_TOKEN ? {Authorization: `Bearer ${EMBEDEZ_TOKEN}`} : {},
      signal: AbortSignal.timeout(11_000),
    });
    if (!res.ok) {
      console.warn('embedez error', res.status, query);
      return null;
    }
    const key = (await res.json())?.data?.key;
    return key ? `https://embedez.com/embed/${encodeURIComponent(key)}` : null;
  } catch (err) {
    console.warn('embedez request failed', err?.message || err);
    return null;
  }
}

async function fixMessage(message) {
  const s = loadSettings();
  if (s.disabledChannels.includes(String(message.channelId))) return;
  const links = findFixableLinks(message.content, sites, {
    disabledSites: s.disabledSites,
    enabledSites,
    max: MAX_LINKS,
  });
  if (!links.length) return;

  const fixed = [];
  for (const l of links) {
    let url = l.resolver === 'embedez' ? await resolveEmbedEz(l.query) : l.fixed;
    if (url && !l.resolver) {
      // Prefer the fallback when the primary fixer fails its health check.
      url = pick(url, l.fallback);
      checkHost(new URL(url).hostname).catch(() => {});
    }
    if (url) fixed.push(url);
  }
  if (!fixed.length) return;

  await message.reply({
    content: fixed.join('\n'),
    allowedMentions: NO_PING,
  });

  if (s.suppressOriginal) {
    try {
      const flags = Number(message.flags?.bitfield ?? message.flags ?? 0) | SUPPRESS_EMBEDS_FLAG;
      await message.edit({flags});
    } catch (err) {
      if (!warnedSuppress) {
        warnedSuppress = true;
        console.error(
          'could not hide the original embed (the bot may need Manage Messages, or the API refused):',
          err?.message || err,
        );
      }
    }
  }
}

function profileBio() {
  return `Rewrites social-media links so they embed properly. Try \`${PREFIX}${CMD} help\``;
}

/** Server profile line, same shape as the meeting bot's bio. */
async function publishProfileBio() {
  const bio = profileBio();
  let guilds = client.guilds?.cache ? [...client.guilds.cache.values()] : [];
  if (!guilds.length && client.guilds?.fetch) {
    const fetched = await client.guilds.fetch().catch(() => null);
    if (fetched?.values) guilds = [...fetched.values()];
    else if (Array.isArray(fetched)) guilds = fetched;
  }
  for (const guild of guilds) {
    try {
      const me = await guild.members.fetchMe();
      if (me?.bio === bio) continue;
      await me.edit({bio});
      console.log('set member bio', guild.id);
    } catch (err) {
      console.error('member bio failed', guild?.id, err?.message || err);
    }
  }
}

client.on(Events.Ready, () => {
  console.log(`Logged in as ${client.user?.username} (${client.user?.id}); sites: ${enabledSites.join(', ')}`);
  try {
    client.user?.setPresence?.({status: 'online', activities: [{name: `${PREFIX}${CMD} help`, type: 0}]});
  } catch (err) {
    console.error('presence failed', err);
  }
  publishProfileBio().catch((err) => console.error('profile bio failed', err));
  checkAllHosts(sites);
  setInterval(() => checkAllHosts(sites), HEALTH_CHECK_MS).unref?.();
});

client.on(Events.MessageCreate, async (message) => {
  try {
    if (message.author?.bot || !message.guildId) return;
    const parsed = parsePrefixCommand(message.content || '', PREFIX);
    if (parsed && String(parsed.command || '').toLowerCase() === CMD) {
      await handleCommand(message, parsed);
      return;
    }
    await fixMessage(message);
  } catch (err) {
    console.error('message handler failed', err?.message || err);
  }
});

await client.login(TOKEN);
