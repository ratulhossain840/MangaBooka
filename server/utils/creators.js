// FILE: creators.js
// PATH: server/utils/creators.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের তথ্য যাচাই ও পরিষ্কার করা (সব দেশের জন্য): নাম, দেশ, ভাষা, পেআউট (bKash/Nagad/USDT)। creator.js ও admin.js দুটোই এটা ব্যবহার করে।
// নিয়ম: bKash/Nagad শুধু বাংলাদেশের ক্রিয়েটরের জন্য; বাকি সব দেশ (এবং চাইলে বাংলাদেশও) USDT (BEP20 বা ERC20)।
// ন্যূনতম পেআউট: বাংলাদেশ ৳১৩০০, অন্য সব দেশ $১০ (টাকা পাঠানোর ধাপে M5-এ ব্যবহার হবে)।

import { httpError } from '../middleware/auth.js';

export const LANGS = ['bn', 'en', 'ja', 'zh', 'ms', 'es'];
export const PAYOUT_METHODS = ['bkash', 'nagad', 'usdt_bep20', 'usdt_erc20'];
export const MIN_PAYOUT = { BDT: 1300, USD: 10 };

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
  if (!p || typeof p !== 'object') throw httpError(400, 'পেআউটের তথ্য দিন');
  const method = String(p.method || '');
  if (!PAYOUT_METHODS.includes(method)) throw httpError(400, 'পেআউট পদ্ধতি ঠিক নয়');
  if ((method === 'bkash' || method === 'nagad') && country !== 'BD') throw httpError(400, 'bKash/Nagad শুধু বাংলাদেশের জন্য। অন্য দেশে USDT বেছে নিন');
  let account;
  if (method === 'bkash' || method === 'nagad') {
    account = cleanMobile(p.account);
    if (!account) throw httpError(400, 'মোবাইল নম্বর ঠিক নয় (যেমন 01XXXXXXXXX)');
  } else {
    account = cleanWallet(p.account);
    if (!account) throw httpError(400, 'USDT ঠিকানা ঠিক নয় (0x দিয়ে শুরু, মোট ৪২ অক্ষর)');
  }
  return { method, account };
}

// আবেদন/প্রোফাইল ফর্ম পরিষ্কার করা। partial=true হলে যা এসেছে শুধু সেটুকু।
export function cleanProfile(b, { partial = false } = {}) {
  const o = {};
  const has = (k) => b[k] !== undefined;
  if (!partial || has('penName')) {
    const n = S(b.penName, 40);
    if (n.length < 2) throw httpError(400, 'ক্রিয়েটরের নাম কমপক্ষে ২ অক্ষর দিন');
    o.penName = n;
  }
  if (!partial || has('country')) {
    const c = String(b.country || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) throw httpError(400, 'দেশ বেছে নিন');
    o.country = c;
  }
  if (!partial || has('contentLang')) {
    const l = String(b.contentLang || '').toLowerCase();
    if (!LANGS.includes(l)) throw httpError(400, 'কনটেন্টের ভাষা বেছে নিন');
    o.contentLang = l;
  }
  if (!partial || has('bio')) o.bio = S(b.bio, 300);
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
  payout: c.payout || null,
  status: c.status,
  rejectReason: c.rejectReason || null,
  createdAt: c.createdAt && c.createdAt.toMillis ? c.createdAt.toMillis() : null,
  reviewedAt: c.reviewedAt && c.reviewedAt.toMillis ? c.reviewedAt.toMillis() : null,
  currency: payoutCurrency(c.country),
});
