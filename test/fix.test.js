import test from 'node:test';
import assert from 'node:assert/strict';
import {findFixableLinks} from '../src/fix.js';
import {DEFAULT_SITES} from '../src/sites.js';

const f = (t, o) => findFixableLinks(t, DEFAULT_SITES, o);
const one = (url) => f(url)[0];

test('twitter / x / nitter status links; tracking params stripped', () => {
  assert.equal(one('https://x.com/user/status/123?s=20&t=abc').fixed, 'https://vxtwitter.com/user/status/123');
  assert.equal(one('https://twitter.com/i/status/9').fixed, 'https://vxtwitter.com/i/status/9');
  assert.equal(one('https://nitter.net/a/status/5#m').fixed, 'https://vxtwitter.com/a/status/5');
  assert.equal(one('https://x.com/a/status/5').fallback, 'https://fxtwitter.com/a/status/5');
  assert.equal(f('https://x.com/user').length, 0);
});

test('instagram keeps img_index only', () => {
  assert.equal(one('https://www.instagram.com/p/ABC/?igsh=zz&img_index=2').fixed, 'https://oginstagram.com/p/ABC/?img_index=2');
  assert.equal(one('https://instagram.com/reel/XYZ/').fixed, 'https://oginstagram.com/reel/XYZ/');
  assert.equal(f('https://instagram.com/explore/').length, 0);
});

test('tiktok, reddit, linkedin, twitch, spotify, facebook, tumblr, youtube', () => {
  assert.equal(one('https://www.tiktok.com/@a/video/123?lang=en').fixed, 'https://a.tnktok.com/@a/video/123');
  assert.equal(one('https://vm.tiktok.com/ZMabc123/').fixed, 'https://a.tnktok.com/ZMabc123/');
  assert.equal(one('https://www.reddit.com/r/x/comments/abc/title/?utm=1').fixed, 'https://vxreddit.com/r/x/comments/abc/title/');
  assert.equal(one('https://www.linkedin.com/posts/foo-bar_1-share-2-x').fixed, 'https://li.embeds.now/posts/foo-bar_1-share-2-x');
  assert.equal(one('https://www.twitch.tv/me/clip/Slug-1').fixed, 'https://fxtwitch.seria.moe/me/clip/Slug-1');
  assert.equal(f('https://www.twitch.tv/me').length, 0);
  assert.equal(one('https://open.spotify.com/track/abc?si=1').fixed, 'https://fxspotify.com/track/abc');
  assert.equal(one('https://open.spotify.com/intl-fr/track/abc').fixed, 'https://fxspotify.com/intl-fr/track/abc');
  assert.equal(one('https://www.facebook.com/share/p/abc/').fixed, 'https://facebed.seria.moe/share/p/abc/');
  assert.equal(one('https://www.facebook.com/photo?fbid=1&set=x').fixed, 'https://facebed.seria.moe/photo?fbid=1');
  assert.equal(one('https://blog.tumblr.com/post/123/slug').fixed, 'https://blog.tpmblr.com/post/123/slug');
  assert.equal(one('https://www.tumblr.com/blog/123').fixed, 'https://tpmblr.com/blog/123');
  assert.equal(one('https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=x').fixed, 'https://koutube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(one('https://youtu.be/dQw4w9WgXcQ?si=1').fixed, 'https://koutube.com/dQw4w9WgXcQ');
  assert.equal(one('https://www.youtube.com/shorts/abc').fixed, 'https://koutube.com/shorts/abc');
});

test('embedez-resolved sites return a query, not a fixed url', () => {
  for (const [url, q] of [
    ['https://imgur.com/gallery/abc?x=1', 'https://imgur.com/gallery/abc'],
    ['https://www.pinterest.com/pin/123/', 'https://pinterest.com/pin/123/'],
    ['https://ifunny.co/picture/abc?s=1', 'https://ifunny.co/picture/abc'],
    ['https://www.snapchat.com/spotlight/abc', 'https://snapchat.com/spotlight/abc'],
  ]) {
    const r = one(url);
    assert.equal(r.resolver, 'embedez');
    assert.equal(r.fixed, null);
    assert.equal(r.query, q);
  }
  assert.equal(f('https://i.imgur.com/abcdefg.png').length, 0);
});

test('respects <url>, code, spoilers and fxignore', () => {
  assert.equal(f('<https://x.com/u/status/1>').length, 0);
  assert.equal(f('`https://x.com/u/status/1`').length, 0);
  assert.equal(f('||https://x.com/u/status/1||').length, 0);
  assert.equal(f('fxignore https://x.com/u/status/1').length, 0);
});

test('does not match lookalike hosts', () => {
  assert.equal(f('https://notx.com/u/status/1').length, 0);
  assert.equal(f('https://x.com.evil.test/u/status/1').length, 0);
});

test('disabled sites, enabled filter, dedupe and max', () => {
  assert.equal(f('https://x.com/u/status/1', {disabledSites: ['twitter']}).length, 0);
  assert.equal(f('https://x.com/u/status/1', {enabledSites: ['reddit']}).length, 0);
  assert.equal(f('https://x.com/u/status/1 https://twitter.com/u/status/1').length, 1);
  const many = Array.from({length: 9}, (_, i) => `https://x.com/u/status/${i}`).join(' ');
  assert.equal(f(many, {max: 3}).length, 3);
});
