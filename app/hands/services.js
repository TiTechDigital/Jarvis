'use strict';
// The subscriptions and sites he knows how to open and search. They open in your
// own browser or app, where you are already signed in, so he never needs a password.
const S = (name, home, search, extra = {}) => ({ name, home, search: search || '', on: true, ...extra });
module.exports.DEFAULT_SERVICES = [
  S('Spotify', 'https://open.spotify.com', 'https://open.spotify.com/search/%s', { app: 'Spotify', appSearch: 'spotify:search:%s' }),
  S('YouTube', 'https://www.youtube.com', 'https://www.youtube.com/results?search_query=%s'),
  S('YouTube Music', 'https://music.youtube.com', 'https://music.youtube.com/search?q=%s'),
  S('Netflix', 'https://www.netflix.com', 'https://www.netflix.com/search?q=%s'),
  S('Prime Video', 'https://www.primevideo.com', 'https://www.primevideo.com/search?phrase=%s'),
  S('Disney Plus', 'https://www.disneyplus.com', ''),
  S('Twitch', 'https://www.twitch.tv', 'https://www.twitch.tv/search?term=%s'),
  S('SoundCloud', 'https://soundcloud.com', 'https://soundcloud.com/search?q=%s'),
  S('ChatGPT', 'https://chatgpt.com', ''), S('Claude', 'https://claude.ai', ''), S('Muse', 'https://muse.ai', ''), S('Gemini', 'https://gemini.google.com', ''),
  S('Gmail', 'https://mail.google.com', 'https://mail.google.com/mail/u/0/#search/%s'),
  S('Google Calendar', 'https://calendar.google.com', ''), S('Google Drive', 'https://drive.google.com', 'https://drive.google.com/drive/search?q=%s'),
  S('Google Maps', 'https://maps.google.com', 'https://www.google.com/maps/search/%s'),
  S('Google', 'https://www.google.com', 'https://www.google.com/search?q=%s'),
  S('Outlook', 'https://outlook.live.com', ''), S('WhatsApp', 'https://web.whatsapp.com', '', { app: 'WhatsApp' }), S('Telegram', 'https://web.telegram.org', '', { app: 'Telegram' }),
  S('Discord', 'https://discord.com/app', '', { app: 'Discord' }), S('Instagram', 'https://www.instagram.com', ''), S('Facebook', 'https://www.facebook.com', ''), S('X', 'https://x.com', 'https://x.com/search?q=%s'),
  S('Reddit', 'https://www.reddit.com', 'https://www.reddit.com/search/?q=%s'), S('LinkedIn', 'https://www.linkedin.com', ''), S('TikTok', 'https://www.tiktok.com', 'https://www.tiktok.com/search?q=%s'),
  S('Amazon', 'https://www.amazon.com', 'https://www.amazon.com/s?k=%s'), S('Notion', 'https://www.notion.so', '', { app: 'Notion' }), S('GitHub', 'https://github.com', 'https://github.com/search?q=%s'),
  S('Wikipedia', 'https://www.wikipedia.org', 'https://en.wikipedia.org/w/index.php?search=%s'),
];
const { alike } = require('../main/words');
module.exports.findService = (list, name) => {
  const k = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^disneyplus$/, 'disney'); const n = k(name);
  if (!n) return null;
  return list.find((s) => k(s.name) === n) || list.find((s) => k(s.name).length > 3 && k(s.name) === n.replace(/(app|com|web)$/, '')) || list.map((s) => [s, alike(s.name, name)]).filter((x) => x[1] >= 0.75).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
};
