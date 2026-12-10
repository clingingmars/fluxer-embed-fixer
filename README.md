# Fluxer Embed Fixer

A self-hosted [Fluxer](https://fluxer.app) bot that rewrites social-media links
into versions that embed properly, then hides the original broken embed.

It does not scrape anything itself: it swaps the host for a community "fixer"
service (e.g. [BetterTwitFix](https://github.com/dylanpdx/BetterTwitFix)), which produces the rich embed.
The fixer services are third parties. The bot probes them on start-up and every
`HEALTH_CHECK_MS`; if a fixer stops answering it uses that site's `fallback` host
for 10 minutes (Twitter/X: BetterTwitFix, falling back to FxEmbed). You can also
change any host in `data/sites.json`.
Tracking query parameters are stripped from the links it posts.

YouTube is intentionally excluded: Fluxer already embeds YouTube links natively
(via `youtube-nocookie.com`), so rewriting them would only break the embed.

## Supported sites

| Site | Fixer |
|---|---|
| Twitter / X (and Nitter mirrors) | BetterTwitFix |
| Instagram | OGInstagram |
| TikTok | fxTikTok |
| Reddit | vxreddit |
| Facebook | facebed |
| Tumblr | fxtumblr |
| LinkedIn | embeds.now |
| Twitch (clips) | fxtwitch |
| Spotify (tracks) | fxspotify |
| Snapchat, Pinterest, iFunny, Imgur | [EmbedEZ](https://embedez.com) API |

Inspired by [FixTweetBot](https://github.com/Kyrela/FixTweetBot). This is an independent implementation for Fluxer.

## Behaviour

- Someone posts `https://x.com/user/status/123`; the bot replies with `https://vxtwitter.com/user/status/123`
  and suppresses the original embed (the bot needs **Manage Messages** for that; without it the reply still works).
- Add `fxignore` anywhere in a message, or wrap a link in `<...>`, to skip it.
- Links inside code blocks, inline code and `||spoilers||` are left alone.
- Bots are ignored, so it never loops.

## Commands (prefix `!`, command `fixembed`, both configurable)

| Command | Who | What |
|---|---|---|
| `!fixembed help` / `status` | anyone | help; current settings and sites |
| `!fixembed off [#channel]` / `on [#channel]` | managers | disable/enable per channel |
| `!fixembed site <name> on\|off` | managers | toggle a site |
| `!fixembed suppress on\|off` | managers | hide the original embed |

Managers are members with a role named in `MANAGER_ROLE_NAMES`.

## Setup

1. Create a bot application on your Fluxer instance and copy its token.
2. `cp .env.example .env` and set `FLUXER_INSTANCE_URL`.
3. Put the token in `secrets/fluxer_bot_token` (or `FLUXER_BOT_TOKEN` in `.env`).
4. Invite the bot with permissions: View Channel, Send Messages, Read Message History, Manage Messages.
5. `docker compose up -d --build`

Optional: set `EMBEDEZ_TOKEN` if you hit EmbedEZ rate limits.

Without Docker: Node >= 22.13, `npm install`, `npm start`. Tests: `npm test`.

## Custom sites

Create `data/sites.json` to add, override or remove (`null`) sites:

```json
{
  "twitter": { "label": "Twitter / X", "hosts": ["twitter.com", "x.com"], "fixed": "vxtwitter.com", "paths": ["^/[^/]+/status/\\d+"] },
  "tumblr": null,
  "bluesky": { "label": "Bluesky", "hosts": ["bsky.app"], "fixed": "fxbsky.app", "paths": ["^/profile/[^/]+/post/"] },
  "mysite": { "hosts": ["example.com"], "fixed": "fix.example.net" }
}
```

`hosts` match the domain and its subdomains. `paths` (optional regexes) limit which paths are rewritten.
Other options: `keepParams` (query parameters to keep, all others are stripped), `keepSubdomain`,
`fallback` (second fixer host used when the primary is down), `fixedByHost`, `skipSubdomains`, and `"resolver": "embedez"` (see `src/sites.js`).

## Deploy

Use Docker Compose on the host:

```bash
git pull
docker compose up -d --build embed-fixer
docker compose logs -f embed-fixer
```

The compose file falls back to `secrets/fluxer_bot_token` when `FLUXER_BOT_TOKEN` is empty. Rebuilds keep `data/sites.json`.

## License

MIT
