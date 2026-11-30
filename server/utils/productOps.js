// FILE: productOps.js
// PATH: server/utils/productOps.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: অ্যাডমিন ও ক্রিয়েটর দুজনের একই কাজ: অধ্যায় (chapter) সেভ করা ও প্রোডাক্টের অধ্যায়-সূচি নতুন করে বানানো।
// saveChapter-এর langs দিয়ে ঠিক হয় কোন কোন ভাষার লেখা নেওয়া যাবে (ক্রিয়েটর শুধু নিজের মূল ভাষায় লিখতে পারে, বাকি ভাষা অনুবাদে আসে)।
// ত্রুটির বার্তা কোড (ক্লায়েন্ট নিজের ভাষায় অনুবাদ করে)।

import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../firebaseAdmin.js';
import * as Cache from './cache.js';
import { httpError } from '../middleware/auth.js';

export const LANGS = ['bn', 'en', 'ja', 'zh', 'ms', 'es'];
export const S = (v, n) => String(v ?? '').trim().slice(0, n);
export const A = (v, max, n) => (Array.isArray(v) ? v.slice(0, max).map((x) => S(x, n)).filter(Boolean) : []);
export const isUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u) && u.length <= 500;

export function invalidateAll() {
  for (const [k, f] of Object.entries(Cache)) {
    if (/^invalidate/i.test(k) && typeof f === 'function') {
      try {
        f();
      } catch {
        /* ignore */
      }
    }
  }
}

export function chapterPages(c) {
  if (Array.isArray(c.pages)) return c.pages.length;
  if (c.texts && typeof c.texts === 'object') return Math.max(0, ...Object.values(c.texts).map((a) => (Array.isArray(a) ? a.length : 0)));
  return 0;
}

export async function rebuildIndex(pid) {
  const snap = await db.collection(`products/${pid}/chapters`).get();
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.number || 0) - (b.number || 0));
  let pageCount = 0;
  let wordCount = 0;
  const idx = list.map((c) => {
    const pc = chapterPages(c);
    pageCount += pc;
    if (c.texts) {
      const arr = c.texts.bn || c.texts.en || Object.values(c.texts)[0] || [];
      wordCount += arr.join(' ').split(/\s+/).filter(Boolean).length;
    }
    return { id: c.id, number: c.number || 0, title: c.title || {}, pageCount: pc };
  });
  await db.doc('products/' + pid).update({ chapterIndex: idx, chapterCount: idx.length, pageCount, wordCount, updatedAt: FieldValue.serverTimestamp() });
  invalidateAll();
}

// মাঙ্গা: { number, title:{lang:..}, pages:[ছবির লিংক...] }   ই-বুক: { number, title:{lang:..}, texts:{ lang:[পেজ টেক্সট...] } }
export async function saveChapter(pid, cid, b, langs = LANGS) {
  const ps = await db.doc('products/' + pid).get();
  if (!ps.exists) throw httpError(404, 'product_not_found');
  const doc = { updatedAt: FieldValue.serverTimestamp() };
  if (b.number !== undefined) doc.number = Number(b.number) || 0;
  if (b.title !== undefined) {
    const t = {};
    for (const l of langs) if (b.title?.[l]) t[l] = S(b.title[l], 200);
    doc.title = t;
  }
  if (ps.data().type === 'manga') {
    if (b.pages !== undefined) {
      if (!Array.isArray(b.pages) || b.pages.length > 500 || !b.pages.every(isUrl)) throw httpError(400, 'pages_invalid');
      doc.pages = b.pages;
    }
  } else if (b.texts !== undefined) {
    const t = {};
    for (const l of langs) {
      const arr = b.texts?.[l];
      if (arr === undefined) continue;
      if (!Array.isArray(arr) || arr.length > 1000 || !arr.every((x) => typeof x === 'string' && x.length <= 20000)) throw httpError(400, 'texts_invalid');
      t[l] = arr;
    }
    doc.texts = t;
  }
  if (Buffer.byteLength(JSON.stringify(doc)) > 900000) throw httpError(413, 'chapter_too_big');
  await db.doc(`products/${pid}/chapters/${cid}`).set(doc, { merge: true });
  await rebuildIndex(pid);
  }
