'use strict';

/*
 * বন্ধু পরীক্ষা — শেয়ার করা লিংকের কুইজ।
 *
 * কুইজের সব তথ্য লিংকের ভেতরেই থাকে (public/codec.js), সার্ভারে
 * কোনো ডেটাবেস নেই। তাই ফ্রি হোস্টিংয়ে সার্ভার ঘুমিয়ে জাগলেও
 * পুরোনো শেয়ার করা লিংক কখনো ভাঙে না।
 *
 * সার্ভারের কাজ শুধু পেজ পৌঁছে দেওয়া আর শেয়ারের প্রিভিউতে
 * কুইজ বানানো ব্যক্তির নাম বসিয়ে দেওয়া।
 */

const path = require('path');
const fs = require('fs');
const express = require('express');
const { decodePayload } = require('./public/codec');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const indexHtml = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPage({ title, description, url }) {
  // index.html carries real default title/OG tags so Vercel's static
  // serving of public/index.html at "/" is already correct; here we
  // swap them for the personalized values on /q/:code and /r/:code.
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(url);
  return indexHtml
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(" \/>)/, `$1${d}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(" \/>)/, `$1${t}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(" \/>)/, `$1${d}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(" \/>)/, `$1${u}$2`);
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

// কুইজের লিংক: প্রিভিউতে বানানো ব্যক্তির নাম দেখাবে
app.get('/q/:code', (req, res) => {
  const payload = decodePayload(req.params.code);
  const name =
    payload && typeof payload.n === 'string' && payload.n.trim()
      ? payload.n.trim().slice(0, 40)
      : null;
  const title = name
    ? `${name}-কে কতটা চেনো? | বন্ধু পরীক্ষা`
    : 'বন্ধু পরীক্ষা — বন্ধুকে কতটা চেনো?';
  const description = name
    ? `${name}-এর বানানো ১০ প্রশ্নের পরীক্ষা দাও, দেখো কত পাও! তারপর নিজের পরীক্ষা বানিয়ে বন্ধুদের পাঠাও।`
    : 'নিজের সম্পর্কে ১০ প্রশ্নের পরীক্ষা বানিয়ে বন্ধুদের পাঠাও, দেখো কে তোমাকে সবচেয়ে ভালো চেনে!';
  res.type('html').send(
    renderPage({ title, description, url: `${req.protocol}://${req.get('host')}${req.originalUrl}` })
  );
});

// ফলাফলের লিংক
app.get('/r/:code', (req, res) => {
  const payload = decodePayload(req.params.code);
  const friend =
    payload && typeof payload.n === 'string' ? payload.n.trim().slice(0, 40) : null;
  const title = friend
    ? `${friend}-এর ফলাফল | বন্ধু পরীক্ষা`
    : 'বন্ধু পরীক্ষা — ফলাফল';
  res.type('html').send(
    renderPage({
      title,
      description: 'বন্ধু পরীক্ষার ফলাফল দেখো, তারপর নিজের পরীক্ষা বানিয়ে বন্ধুদের পাঠাও!',
      url: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
    })
  );
});

app.use(express.static(PUBLIC_DIR, { index: false }));

app.use((req, res) => {
  res.type('html').send(
    renderPage({
      title: 'বন্ধু পরীক্ষা — বন্ধুকে কতটা চেনো?',
      description:
        'নিজের সম্পর্কে ১০ প্রশ্নের পরীক্ষা বানিয়ে বন্ধুদের পাঠাও, দেখো কে তোমাকে সবচেয়ে ভালো চেনে! সাইনআপ লাগে না।',
      url: `${req.protocol}://${req.get('host')}/`,
    })
  );
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`বন্ধু পরীক্ষা চলছে: http://localhost:${PORT}`);
  });
}

module.exports = { app };
