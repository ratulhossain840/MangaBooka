// FILE: creators.js
// PATH: server/utils/creators.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// দ্রষ্টব্য: ত্রুটির বার্তা এখন কোড (যেমন mobile_invalid) — ক্লায়েন্ট নিজের ভাষায় অনুবাদ করে দেখায় (errors.codes.*)।
// কাজ: ক্রিয়েটরের তথ্য যাচাই ও পরিষ্কার করা (সব দেশের জন্য): নাম, দেশ, ভাষা, পেআউট (bKash/Nagad/USDT)। creator.js ও admin.js দুটোই এটা ব্যবহার করে।
// নিয়ম: bKash/Nagad শুধু বাংলাদেশের ক্রিয়েটরের জন্য; বাকি সব দেশ (এবং চাইলে বাংলাদেশও) USDT (BEP20 বা ERC20)।
// ন্যূনতম পেআউট: বাংলাদেশ ৳১৩০০, অন্য সব দেশ $১০ (টাকা পাঠানোর ধাপে M5-এ ব্যবহার হবে)।

import { httpError } from '../middleware/auth.js';

export const LANGS = ['bn', 'en', 'ja', 'zh', 'ms', 'es'];
export const PAYOUT_METHODS = ['bkash', 'nagad', 'usdt_bep20', 'usdt_erc20'];
// ন্যূনতম পেআউট নেই (মালিকের নিয়ম: যত টাকাই জমুক, ৫ তারিখে বা উত্তোলন অনুরোধে পাওয়া যাবে)। দরকারে এখানে অঙ্ক দিন।
export const MIN_PAYOUT = { BDT: 0, USD: 0 };

// ইউজারনেম: ৩–২০ অক্ষর, ছোট হাতের ইংরেজি অক্ষর/সংখ্যা/আন্ডারস্কোর। পাবলিক লিংক: /creator/<username>
export const RESERVED_USERNAMES = ['products', 'dashboard', 'new', 'admin', 'api', 'help', 'support', 'mangabooka', 'owner', 'official', 'settings', 'login', 'register', 'verify'];
export const cleanUsername = (v) => {
  const u = String(v || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(u)) throw httpError(400, 'username_invalid');
  if (RESERVED_USERNAMES.includes(u)) throw httpError(400, 'username_reserved');
  return u;
};
const cleanUrl = (v, field) => {
  const u = String(v || '').trim();
  if (!u) return '';
  if (!/^https:\/\/[^\s]{3,300}$/i.test(u)) throw httpError(400, 'url_invalid');
  return u;
};
const SOCIAL = ['website', 'instagram', 'x', 'youtube'];

// ভেরিফাইড ব্যাজের এককালীন ফি (ছোট এককে: পয়সা/সেন্ট) — বাংলাদেশ ৳২৬৩, অন্য সব দেশ $৩। ফি-র ১০০% মালিকের।
export const VERIFY_FEE = { BDT: 26300, USD: 300 };
export const RESERVED_VERIFY = 'verify';

export const payoutCurrency = (country) => (country === 'BD' ? 'BDT' : 'USD');

const S = (v, n) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, n);

// bKash/Nagad নম্বর: +880 / 880 / 0 দিয়ে শুরু হলেও চলবে, জমা হবে 01XXXXXXXXX রূপে
export function cleanMobile(v) {
  let d = String(v || '').replace(/[\s\-()]/g, '');
  d = d.replace(/^\+?880/, '0');
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}
export const cleanWallet = (v) => {
  const a = String(v || '').trim();
  return /^0x[a-fA-F0-9]{40}$/.test(a) ? a : null;
};

// payout: { method, account } -> পরিষ্কার মান বা ত্রুটি
export function cleanPayout(p, country) {
  if (!p || typeof p !== 'object') throw httpError(400, 'payout_required');
  const method = String(p.method || '');
  if (!PAYOUT_METHODS.includes(method)) throw httpError(400, 'payout_method_invalid');
  if ((method === 'bkash' || method === 'nagad') && country !== 'BD') throw httpError(400, 'payout_bd_only');
  let account;
  if (method === 'bkash' || method === 'nagad') {
    account = cleanMobile(p.account);
    if (!account) throw httpError(400, 'mobile_invalid');
  } else {
    account = cleanWallet(p.account);
    if (!account) throw httpError(400, 'wallet_invalid');
  }
  return { method, account };
}

// আবেদন/প্রোফাইল ফর্ম পরিষ্কার করা। partial=true হলে যা এসেছে শুধু সেটুকু।
export function cleanProfile(b, { partial = false } = {}) {
  const o = {};
  const has = (k) => b[k] !== undefined;
  if (!partial || has('penName')) {
    const n = S(b.penName, 40);
    if (n.length < 2) throw httpError(400, 'pen_name_short');
    o.penName = n;
  }
  if (!partial || has('country')) {
    const c = String(b.country || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) throw httpError(400, 'country_required');
    o.country = c;
  }
  if (!partial || has('contentLang')) {
    const l = String(b.contentLang || '').toLowerCase();
    if (!LANGS.includes(l)) throw httpError(400, 'lang_required');
    o.contentLang = l;
  }
  if (!partial || has('bio')) o.bio = S(b.bio, 300);
  if (!partial || has('username')) o.username = cleanUsername(b.username);
  if (has('avatar')) o.avatar = cleanUrl(b.avatar);
  if (has('banner')) o.banner = cleanUrl(b.banner);
  if (has('social')) {
    const so = b.social && typeof b.social === 'object' ? b.social : {};
    o.social = {};
    for (const k of SOCIAL) o.social[k] = cleanUrl(so[k]);
  }
  return o;
}

// ক্রিয়েটর নিজে দেখবে (সবটা)
export const creatorView = (uid, c) => ({
  uid,
  email: c.email || null,
  penName: c.penName,
  country: c.country,
  contentLang: c.contentLang,
  bio: c.bio || '',
  username: c.username || '',
  avatar: c.avatar || '',
  banner: c.banner || '',
  social: c.social || {},
  verified: !!c.verified,
  payout: c.payout || null,
  status: c.status,
  rejectReason: c.rejectReason || null,
  createdAt: c.createdAt && c.createdAt.toMillis ? c.createdAt.toMillis() : null,
  reviewedAt: c.reviewedAt && c.reviewedAt.toMillis ? c.reviewedAt.toMillis() : null,
  currency: payoutCurrency(c.country),
});

// সবার জন্য দেখানো তথ্য (পেআউট, ইমেইল, আয় কিছুই নয়)
export const publicView = (c) => ({
  username: c.username,
  penName: c.penName,
  avatar: c.avatar || '',
  banner: c.banner || '',
  bio: c.bio || '',
  country: c.country,
  contentLang: c.contentLang,
  social: c.social || {},
  verified: !!c.verified,
  joined: c.reviewedAt && c.reviewedAt.toMillis ? c.reviewedAt.toMillis() : null,
});
