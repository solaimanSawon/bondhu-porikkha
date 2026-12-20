'use strict';

/*
 * লিংকের ভেতরেই কুইজের তথ্য রাখার ব্যবস্থা।
 * ডেটাবেস নেই বলে সার্ভার ঘুমিয়ে জাগলেও পুরোনো লিংক ভাঙে না,
 * আর হোস্টিং খরচও শূন্য থাকে।
 *
 * তথ্য হালকা করে আড়াল করা হয় যাতে বন্ধু লিংক দেখেই উত্তর বুঝতে না পারে।
 * এটা নিরাপত্তা নয়, শুধু খেলার মজা রক্ষা — আসল গোপন তথ্য এখানে থাকে না।
 */

const CODEC_KEY = 'bondhu-porikkha-v1';

function xorBytes(bytes) {
  const key = new TextEncoder().encode(CODEC_KEY);
  return bytes.map((byte, i) => byte ^ key[i % key.length]);
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const base64 =
    typeof btoa !== 'undefined'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(text) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  if (typeof atob !== 'undefined') {
    const binary = atob(padded);
    return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function checksum(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

/** যেকোনো ছোট তথ্যকে লিংকে বসানোর মতো লেখায় বদলায়। */
function encodePayload(payload) {
  const json = JSON.stringify(payload);
  const withCheck = json + '.' + checksum(json);
  return bytesToBase64Url(xorBytes(new TextEncoder().encode(withCheck)));
}

/** encodePayload-এর উল্টো কাজ। ভুল/বদলানো লিংক হলে null ফেরত দেয়। */
function decodePayload(code) {
  try {
    if (typeof code !== 'string' || code.length < 4 || code.length > 4000) return null;
    const text = new TextDecoder().decode(xorBytes(base64UrlToBytes(code)));
    const dot = text.lastIndexOf('.');
    if (dot === -1) return null;
    const json = text.slice(0, dot);
    if (checksum(json) !== text.slice(dot + 1)) return null;
    return JSON.parse(json);
  } catch {
    return null;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { encodePayload, decodePayload };
}
