// FILE: creator.js
// PATH: server/routes/creator.js (রিপোতে server/routes ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের নিজের API (লগইন লাগবে). ত্রুটির বার্তা কোড (ক্লায়েন্ট নিজের ভাষায় অনুবাদ করে):
//   GET  /api/creator/me      নিজের আবেদন/প্রোফাইল (না থাকলে creator: null)
//   POST /api/creator/apply   ক্রিয়েটর হওয়ার আবেদন (শর্তে সম্মতিসহ). বাতিল হলে আবার আবেদন করা যায়
//   PUT  /api/creator/me      প্রোফাইল ও পেআউট তথ্য বদল (অনুমোদিত বা অপেক্ষায় থাকলে)
//   প্রোডাক্ট (শুধু অনুমোদিত ক্রিয়েটর): GET/POST /products, GET/PUT /products/:id, POST /products/:id/submit, অধ্যায় /products/:id/chapters..., ছবি আপলোড POST /upload
// অনুমোদন/বাতিল শুধু মালিক অ্যাডমিন প্যানেল থেকে করে (admin.js)। পেআউট বদলের প্রতিটি ইতিহাস জমা থাকে (হিসাবের জন্য)।

import { Router } from 'express';
import { db, FieldValue } from '../firebaseAdmin.js';
import { requireAuth, limiter, asyncHandler, httpError } from '../middleware/auth.js';
import { cleanProfile, cleanPayout, creatorView } from '../utils/creators.js';
import { dropCreatorCache } from '../utils/creatorPublic.js';
import { LANGS, S, A, isUrl, rebuildIndex, saveChapter, invalidateAll } from '../utils/productOps.js';
import { getSettings } from '../utils/cache.js';
import { rulesOf } from '../utils/pricing.js';
import { monthKey } from '../utils/ledger.js';
import { MIN_PAYOUT, VERIFY_FEE, payoutCurrency } from '../utils/creators.js';
import crypto from 'crypto';

const router = Router();
router.use(requireAuth);

const refOf = (uid) => db.doc('creators/' + uid);

async function logPayout(uid, payout) {
  await db.collection(`creators/${uid}/payoutLog`).add({ ...payout, at: FieldValue.serverTimestamp() });
}

// ইউজারনেম দখল: usernames/{নাম} = { uid }। আগের নাম ছাড়া হয়। লেনদেনের ভেতরে ডাকতে হয়; সব tx.get আগে, লেখা পরে।
async function readUsername(tx, name) {
  return name ? tx.get(db.doc('usernames/' + name)) : null;
}
function writeUsername(tx, uid, oldName, newName, snap) {
  if (!newName || newName === oldName) return;
  if (snap && snap.exists && snap.data().uid !== uid) throw httpError(409, 'username_taken');
  tx.set(db.doc('usernames/' + newName), { uid, at: FieldValue.serverTimestamp() });
  if (oldName) tx.delete(db.doc('usernames/' + oldName));
}

router.get('/me', asyncHandler(async (req, res) => {
  const s = await refOf(req.user.uid).get();
  res.set('Cache-Control', 'no-store');
  res.json({ creator: s.exists ? creatorView(s.id, s.data()) : null });
}));

router.post('/apply', limiter(8, 10), asyncHandler(async (req, res) => {
  const b = req.body || {};
  if (b.agree !== true) throw httpError(400, 'agree_required');
  const profile = cleanProfile(b);
  const payout = cleanPayout(b.payout, profile.country);
  const ref = refOf(req.user.uid);

  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const us = await readUsername(tx, profile.username);
    if (s.exists && s.data().status !== 'rejected') throw httpError(409, 'already_applied');
    writeUsername(tx, req.user.uid, s.exists ? s.data().username : '', profile.username, us);
    tx.set(
      ref,
      {
        ...profile,
        payout,
        email: req.user.email || null,
        status: 'pending',
        rejectReason: null,
        agreedAt: FieldValue.serverTimestamp(),
        createdAt: s.exists ? s.data().createdAt || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  });
  await logPayout(req.user.uid, payout);
  const s = await ref.get();
  res.status(201).json({ creator: creatorView(s.id, s.data()) });
}));

router.put('/me', limiter(20, 10), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const ref = refOf(req.user.uid);
  let newPayout = null;
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) throw httpError(404, 'creator_not_found');
    const c = s.data();
    if (c.status === 'suspended') throw httpError(403, 'creator_suspended');
    const upd = cleanProfile(b, { partial: true });
    const us = await readUsername(tx, upd.username);
    writeUsername(tx, req.user.uid, c.username || '', upd.username, us);
    const country = upd.country || c.country;
    if (b.payout !== undefined || upd.country) {
      const p = cleanPayout(b.payout !== undefined ? b.payout : c.payout, country);
      if (!c.payout || c.payout.method !== p.method || c.payout.account !== p.account) newPayout = p;
      upd.payout = p;
    }
    tx.update(ref, { ...upd, updatedAt: FieldValue.serverTimestamp() });
  });
  if (newPayout) await logPayout(req.user.uid, newPayout);
  dropCreatorCache();
  const s = await ref.get();
  res.json({ creator: creatorView(s.id, s.data()) });
}));

// ================= ক্রিয়েটরের প্রোডাক্ট =================
// নিয়ম: শুধু অনুমোদিত ক্রিয়েটর। নিজের প্রোডাক্টই দেখা/বদলানো যায়। লেখা শুধু প্রোডাক্টের মূল ভাষায় (sourceLang); বাকি ভাষা অনুবাদে আসে।
// প্রোডাক্ট বানালে approval = 'draft' → "জমা দিন" চাপলে 'review' → মালিক অনুমোদন করলে 'approved' (তখনই দোকানে আসে) বা 'rejected' (কারণসহ)।
// অনুমোদিত প্রোডাক্ট বদলালে আবার 'review'-এ ফিরে যায় এবং মালিক আবার অনুমোদন না করা পর্যন্ত দোকানে লুকানো থাকে। (কনটেন্ট বদলের ঝুঁকি আটকাতে)
const approved = asyncHandler(async (req, res, next) => {
  const s = await refOf(req.user.uid).get();
  if (!s.exists) throw httpError(403, 'creator_not_found');
  if (s.data().status === 'suspended') throw httpError(403, 'creator_suspended');
  if (s.data().status !== 'approved') throw httpError(403, 'creator_not_approved');
  req.creator = { uid: req.user.uid, ...s.data() };
  next();
});
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : null);

function slugFor(title) {
  const base = String(title || '')
    .normalize('NFKD')
    .replace(/[^\x00-\x7F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return (base || 'item') + '-' + Math.random().toString(36).slice(2, 7);
}

function cleanPrice(v, cur, minUSD) {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw httpError(400, cur === 'BDT' ? 'price_bdt_invalid' : 'price_usd_invalid');
  if (cur === 'BDT') {
    if (!Number.isInteger(n) || n < 1 || n > 100000) throw httpError(400, 'price_bdt_invalid');
    return n;
  }
  const c = Math.round(n * 100) / 100;
  if (Math.abs(c - n) > 1e-9 || c < minUSD || c > 1000) throw httpError(400, 'price_usd_invalid');
  return c;
}

function cleanText(x) {
  if (!x || typeof x !== 'object') return null;
  return {
    title: S(x.title, 200),
    headline: S(x.headline, 300),
    caption: S(x.caption, 500),
    description: S(x.description, 10000),
    bullets: A(x.bullets, 20, 300),
    toc: A(x.toc, 200, 200),
  };
}

// ভাষা-নিরপেক্ষ তথ্য: নির্মাতার নাম, জেনার, ট্যাগ, কনটেন্ট রেটিং, প্রকাশের অবস্থা, কপিরাইট ঘোষণা
export const GENRES = ['action', 'adventure', 'romance', 'fantasy', 'comedy', 'drama', 'horror', 'mystery', 'scifi', 'sports', 'slice_of_life', 'historical', 'business', 'self_dev', 'education', 'tech', 'health', 'religion', 'fiction', 'nonfiction', 'kids'];
const RATINGS = ['all', 'teen', 'mature'];
const PUB = ['ongoing', 'completed'];
function cleanMeta(m) {
  if (!m || typeof m !== 'object') throw httpError(400, 'meta_invalid');
  const o = {};
  if (m.author !== undefined) o.author = S(m.author, 80);
  if (m.artist !== undefined) o.artist = S(m.artist, 80);
  if (m.publisher !== undefined) o.publisher = S(m.publisher, 80);
  if (m.genres !== undefined) {
    const g = Array.isArray(m.genres) ? [...new Set(m.genres.map(String))] : [];
    if (g.length > 3 || !g.every((x) => GENRES.includes(x))) throw httpError(400, 'genres_invalid');
    o.genres = g;
  }
  if (m.tags !== undefined) {
    const arr = Array.isArray(m.tags) ? m.tags : String(m.tags).split(',');
    o.tags = [...new Set(arr.map((x) => S(x, 24)).filter(Boolean))].slice(0, 8);
  }
  if (m.contentRating !== undefined) {
    if (!RATINGS.includes(m.contentRating)) throw httpError(400, 'meta_invalid');
    o.contentRating = m.contentRating;
  }
  if (m.publicationStatus !== undefined) {
    if (!PUB.includes(m.publicationStatus)) throw httpError(400, 'meta_invalid');
    o.publicationStatus = m.publicationStatus;
  }
  return o;
}

const productView = (id, p) => {
  const src = p.sourceLang || 'bn';
  return {
    id,
    type: p.type,
    sourceLang: src,
    approval: p.approval || 'draft',
    rejectReason: p.rejectReason || null,
    rejectCode: p.rejectCode || null,
    coverUrl: p.coverUrl || '',
    category: p.category || '',
    priceBDT: p.priceBDT ?? null,
    priceUSD: p.priceUSD ?? null,
    meta: {
      author: p.credits?.author || '',
      artist: p.credits?.artist || '',
      publisher: p.credits?.publisher || '',
      genres: p.genres || [],
      tags: p.tags || [],
      contentRating: p.contentRating || 'all',
      publicationStatus: p.publicationStatus || 'ongoing',
      rights: !!p.rightsConfirmedAt,
    },
    text: (p.i18n && p.i18n[src]) || { title: '', headline: '', caption: '', description: '', bullets: [], toc: [] },
    chapters: (p.chapterIndex || []).map((c) => ({ id: c.id, number: c.number || 0, title: (c.title && c.title[src]) || '', pageCount: c.pageCount || 0 })),
    chapterCount: p.chapterCount || 0,
    pageCount: p.pageCount || 0,
    sold: (p.stats && p.stats.sold) || 0,
    submittedAt: ms(p.submittedAt),
    updatedAt: ms(p.updatedAt),
  };
};

async function ownProduct(req) {
  if (!ID.test(req.params.id)) throw httpError(400, 'product_not_found');
  const ref = db.doc('products/' + req.params.id);
  const s = await ref.get();
  if (!s.exists || s.data().sellerId !== req.user.uid) throw httpError(404, 'product_not_found');
  return { ref, p: s.data() };
}

// অনুমোদিত/জমা দেওয়া প্রোডাক্ট বদলালে আবার পর্যালোচনায় ফেরে (আর দোকান থেকে লুকায়)
const backToDraftIfLive = (p) => (p.approval === 'approved' || p.approval === 'review' ? { approval: 'draft', status: 'draft' } : {});

router.get('/products', approved, asyncHandler(async (req, res) => {
  const snap = await db.collection('products').where('sellerId', '==', req.user.uid).limit(200).get();
  const items = snap.docs.map((d) => productView(d.id, d.data())).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  res.json({ items });
}));

router.post('/products', approved, limiter(30, 10), asyncHandler(async (req, res) => {
  const b = req.body || {};
  if (!['manga', 'ebook'].includes(b.type)) throw httpError(400, 'type_invalid');
  const src = LANGS.includes(b.sourceLang) ? b.sourceLang : req.creator.contentLang;
  const text = cleanText(b.text) || {};
  if (!text.title || text.title.length < 2) throw httpError(400, 'title_required');
  const ref = db.collection('products').doc();
  let slug = slugFor(text.title);
  const dup = await db.collection('products').where('slug', '==', slug).limit(1).get();
  if (!dup.empty) slug = slugFor(text.title);
  await ref.set({
    type: b.type,
    slug,
    sellerId: req.user.uid,
    sourceLang: src,
    approval: 'draft',
    status: 'draft',
    coverUrl: '',
    category: '',
    featured: false,
    sortOrder: 100,
    priceBDT: null,
    priceUSD: null,
    discount: null,
    textLangs: [],
    formats: [],
    chapterIndex: [],
    chapterCount: 0,
    pageCount: 0,
    wordCount: 0,
    i18n: { [src]: text },
    stats: { sold: 0, likes: 0, dislikes: 0 },
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  res.status(201).json({ id: ref.id });
}));

router.get('/products/:id', approved, asyncHandler(async (req, res) => {
  const { ref, p } = await ownProduct(req);
  res.json({ product: productView(ref.id, p) });
}));

router.put('/products/:id', approved, limiter(60, 10), asyncHandler(async (req, res) => {
  const { ref, p } = await ownProduct(req);
  const b = req.body || {};
  const upd = {};
  const rules = rulesOf(await getSettings());
  if (b.coverUrl !== undefined) {
    if (b.coverUrl && !isUrl(b.coverUrl)) throw httpError(400, 'cover_invalid');
    upd.coverUrl = b.coverUrl || '';
  }
  if (b.category !== undefined) upd.category = S(b.category, 60);
  if (b.priceBDT !== undefined) upd.priceBDT = cleanPrice(b.priceBDT, 'BDT', rules.minPayableUSD);
  if (b.priceUSD !== undefined) upd.priceUSD = cleanPrice(b.priceUSD, 'USD', rules.minPayableUSD);
  if (b.text !== undefined) {
    const t = cleanText(b.text);
    if (!t) throw httpError(400, 'title_required');
    upd[`i18n.${p.sourceLang || 'bn'}`] = t;
  }
  if (b.meta !== undefined) {
    const m = cleanMeta(b.meta);
    for (const k of ['author', 'artist', 'publisher']) if (m[k] !== undefined) upd[`credits.${k}`] = m[k];
    for (const k of ['genres', 'tags', 'contentRating', 'publicationStatus']) if (m[k] !== undefined) upd[k] = m[k];
    // কপিরাইট ঘোষণা: টিক দিলে সময়সহ জমা; তুললে মুছে যায় (আবার টিক দিতে হবে)
    if (b.meta.rights === true && !p.rightsConfirmedAt) upd.rightsConfirmedAt = FieldValue.serverTimestamp();
    if (b.meta.rights === false) upd.rightsConfirmedAt = FieldValue.delete();
  }
  if (!Object.keys(upd).length) return res.json({ product: productView(ref.id, p) });
  Object.assign(upd, backToDraftIfLive(p), { updatedAt: FieldValue.serverTimestamp() });
  await ref.update(upd);
  invalidateAll();
  const s = await ref.get();
  res.json({ product: productView(ref.id, s.data()) });
}));

router.post('/products/:id/submit', approved, asyncHandler(async (req, res) => {
  const { ref, p } = await ownProduct(req);
  const src = p.sourceLang || 'bn';
  const t = (p.i18n && p.i18n[src]) || {};
  if (p.approval === 'review') throw httpError(409, 'already_in_review');
  if (p.approval === 'approved') throw httpError(409, 'already_live');
  if (!t.title || t.title.length < 2) throw httpError(400, 'title_required');
  if (!p.coverUrl) throw httpError(400, 'cover_required');
  if (p.priceBDT == null && p.priceUSD == null) throw httpError(400, 'price_required');
  if (!(p.chapterCount > 0)) throw httpError(400, 'no_chapters');
  if (!(p.genres && p.genres.length)) throw httpError(400, 'genres_required');
  if (!p.rightsConfirmedAt) throw httpError(400, 'rights_required');
  await ref.update({ approval: 'review', rejectReason: null, submittedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  res.json({ ok: true });
}));

// ---- অধ্যায় ----
router.get('/products/:id/chapters/:cid', approved, asyncHandler(async (req, res) => {
  const { ref, p } = await ownProduct(req);
  if (!ID.test(req.params.cid)) throw httpError(400, 'chapter_not_found');
  const s = await ref.collection('chapters').doc(req.params.cid).get();
  if (!s.exists) throw httpError(404, 'chapter_not_found');
  const src = p.sourceLang || 'bn';
  const c = s.data();
  res.json({ id: s.id, number: c.number || 0, title: (c.title && c.title[src]) || '', pages: c.pages || [], texts: (c.texts && c.texts[src]) || [] });
}));

async function writeChapter(req, cid) {
  const { ref, p } = await ownProduct(req);
  const src = p.sourceLang || 'bn';
  const b = req.body || {};
  const body = {};
  if (b.number !== undefined) body.number = b.number;
  if (b.title !== undefined) body.title = { [src]: b.title };
  if (b.pages !== undefined) body.pages = b.pages;
  if (b.texts !== undefined) body.texts = { [src]: b.texts };
  await saveChapter(ref.id, cid, body, [src]);
  const back = backToDraftIfLive(p);
  if (Object.keys(back).length) {
    await ref.update(back);
    invalidateAll();
  }
}

router.post('/products/:id/chapters', approved, limiter(120, 10), asyncHandler(async (req, res) => {
  const cid = db.collection('_ids').doc().id;
  await writeChapter(req, cid);
  res.status(201).json({ id: cid });
}));
router.put('/products/:id/chapters/:cid', approved, limiter(120, 10), asyncHandler(async (req, res) => {
  if (!ID.test(req.params.cid)) throw httpError(400, 'chapter_not_found');
  await writeChapter(req, req.params.cid);
  res.json({ ok: true });
}));
router.delete('/products/:id/chapters/:cid', approved, asyncHandler(async (req, res) => {
  const { ref, p } = await ownProduct(req);
  if (!ID.test(req.params.cid)) throw httpError(400, 'chapter_not_found');
  await ref.collection('chapters').doc(req.params.cid).delete();
  await rebuildIndex(ref.id);
  const back = backToDraftIfLive(p);
  if (Object.keys(back).length) {
    await ref.update(back);
    invalidateAll();
  }
  res.json({ ok: true });
}));

// ---- ছবি আপলোড (কভার ও মাঙ্গার পেজ). imgbb কী সার্ভারেই থাকে, ব্রাউজারে যায় না ----
// body: { image: "<base64, data: প্রিফিক্স ছাড়া>" } -> { url }। ক্লায়েন্ট আগে ছবি ছোট করে পাঠায়।
router.post('/upload', approved, limiter(150, 10), asyncHandler(async (req, res) => {
  const key = String(process.env.IMGBB_KEY || '').trim().replace(/^["']+|["']+$/g, '');
  if (!key) throw httpError(503, 'upload_off');
  const image = String(req.body?.image || '').replace(/^data:image\/[a-z+.-]+;base64,/i, '');
  if (!image || image.length > 3_500_000 || !/^[A-Za-z0-9+/=]+$/.test(image)) throw httpError(400, 'image_invalid');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ image }),
      signal: ctl.signal,
    });
    const json = await r.json().catch(() => null);
    if (!r.ok || !json || !json.success) throw new Error('imgbb ' + r.status);
    const url = json.data && (json.data.display_url || json.data.url);
    if (!url) throw new Error('imgbb no url');
    res.json({ url });
  } catch (e) {
    console.error('[creator upload]', e && e.message);
    throw httpError(502, 'upload_failed');
  } finally {
    clearTimeout(timer);
  }
}));

export default router;

// ================= আয়ের ড্যাশবোর্ড =================
// সব সংখ্যা আসে সরাসরি হিসাবের খাতা (ledger) থেকে — ক্রিয়েটর শুধু নিজের (sellerId == নিজের uid) লাইন দেখে। টাকা "ছোট একক" (পয়সা/সেন্ট)।
// pending = এখনো পেআউট হয়নি (payoutId নেই), paid = মালিক পেআউট করে দিয়েছেন। ন্যূনতম পেআউট না পৌঁছালে "যোগ্য নয়" দেখায়।
const LEDGER_CAP = 5000;

async function mySales(uid) {
  const q = await db.collection('ledger').where('sellerId', '==', uid).limit(LEDGER_CAP).get();
  const rows = q.docs.map((d) => {
    const x = d.data();
    return {
      orderCode: x.orderCode || '',
      productId: x.productId,
      title: x.title || '',
      currency: x.currency,
      gross: x.gross || 0,
      earned: x.creatorShare || 0,
      month: x.month,
      paid: !!x.payoutId,
      at: ms(x.createdAt),
    };
  });
  rows.sort((a, b) => (b.at || 0) - (a.at || 0));
  return rows;
}

// পরের ৫ তারিখ (বাংলাদেশ সময়) — মালিক এই তারিখে পেআউট দেন
function nextPayoutDate(now = new Date()) {
  const d = new Date(now.getTime() + 6 * 3600 * 1000);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  if (d.getUTCDate() > 5) m += 1;
  if (m > 11) {
    m = 0;
    y += 1;
  }
  return `${y}-${String(m + 1).padStart(2, '0')}-05`;
}

function lastMonths(n) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getTime() + 6 * 3600 * 1000);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

router.get('/stats', approved, asyncHandler(async (req, res) => {
  const rows = await mySales(req.user.uid);
  const thisMonth = monthKey();
  const months = lastMonths(6);
  const by = {}; // মুদ্রা অনুযায়ী
  const cur = (c) =>
    (by[c] ||= { currency: c, total: 0, gross: 0, sales: 0, pending: 0, paid: 0, thisMonth: 0, series: months.map((m) => ({ month: m, earned: 0, sales: 0 })), min: MIN_PAYOUT[c] ? MIN_PAYOUT[c] * 100 : 0 });
  const top = {};
  for (const r of rows) {
    const c = cur(r.currency);
    c.total += r.earned;
    c.gross += r.gross;
    c.sales += 1;
    if (r.paid) c.paid += r.earned;
    else c.pending += r.earned;
    if (r.month === thisMonth) c.thisMonth += r.earned;
    const sm = c.series.find((x) => x.month === r.month);
    if (sm) {
      sm.earned += r.earned;
      sm.sales += 1;
    }
    const k = r.productId + '|' + r.currency;
    const t = (top[k] ||= { productId: r.productId, title: r.title, currency: r.currency, sales: 0, earned: 0 });
    t.sales += 1;
    t.earned += r.earned;
  }
  for (const c of Object.values(by)) c.eligible = c.min > 0 && c.pending >= c.min;

  const pq = await db.collection('payouts').where('sellerId', '==', req.user.uid).limit(200).get();
  const payouts = pq.docs
    .map((d) => {
      const x = d.data();
      return { id: d.id, currency: x.currency, amount: x.amount || 0, month: x.month || '', method: x.method || '', status: x.status || 'paid', at: ms(x.paidAt || x.createdAt) };
    })
    .sort((a, b) => (b.at || 0) - (a.at || 0));

  res.set('Cache-Control', 'no-store');
  res.json({
    currencies: Object.values(by),
    top: Object.values(top).sort((a, b) => b.earned - a.earned).slice(0, 5),
    recent: rows.slice(0, 15),
    payouts,
    nextPayout: nextPayoutDate(),
    truncated: rows.length >= LEDGER_CAP,
  });
}));

// সব বিক্রির লাইন (CSV ডাউনলোডের জন্য; ফাইল বানায় ব্রাউজার)
router.get('/sales', approved, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ rows: await mySales(req.user.uid) });
}));

// ================= ভেরিফাইড ব্যাজের আবেদন =================
// ক্রিয়েটর নির্ধারিত ফি (বাংলাদেশ ৳২৬৩ / অন্য দেশ $৩) মালিকের নম্বর/ওয়ালেটে পাঠিয়ে TrxID/TXID জমা দেয়; মালিক যাচাই করে ব্যাজ দেন বা কারণসহ বাতিল করেন।
// একই TrxID দুইবার চলে না (usedTx — অর্ডারের সাথে একই তালিকা)। ফি ফেরত নেই। ব্যাজ মালিক সরালে ফি ফেরত হয় না।
const envv = (k) => (process.env[k] || '').trim() || null;
const shaOf = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');

function payInfo(country) {
  if (country === 'BD') return { methods: { bkash: envv('PAY_BKASH'), nagad: envv('PAY_NAGAD') }, note: envv('PAY_NOTE_BD') || '' };
  return { methods: { usdt_bep20: envv('USDT_BEP20_ADDRESS'), usdt_erc20: envv('USDT_ERC20_ADDRESS') }, note: envv('PAY_NOTE_INT') || '' };
}
const reqView = (id, r) => ({
  id,
  status: r.status,
  method: r.method,
  trxId: r.trxId,
  currency: r.currency,
  amount: r.amount,
  rejectReason: r.rejectReason || null,
  createdAt: ms(r.createdAt),
});

router.get('/verify', approved, asyncHandler(async (req, res) => {
  const currency = payoutCurrency(req.creator.country);
  const q = await db.collection('verifyRequests').where('sellerId', '==', req.user.uid).limit(20).get();
  const list = q.docs.map((d) => reqView(d.id, d.data())).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  res.set('Cache-Control', 'no-store');
  res.json({ verified: !!req.creator.verified, fee: { currency, amount: VERIFY_FEE[currency] }, ...payInfo(req.creator.country), latest: list[0] || null });
}));

router.post('/verify', approved, limiter(10, 10), asyncHandler(async (req, res) => {
  const c = req.creator;
  if (c.verified) throw httpError(409, 'already_verified');
  const currency = payoutCurrency(c.country);
  const info = payInfo(c.country);
  const method = String(req.body?.method || '');
  if (!Object.prototype.hasOwnProperty.call(info.methods, method)) throw httpError(400, 'payout_method_invalid');
  const trxId = String(req.body?.trxId || '').trim();
  if (trxId.length < 6 || trxId.length > 120 || /\s/.test(trxId)) throw httpError(400, 'trx_invalid');
  if (c.country !== 'BD' && !/^0x[a-fA-F0-9]{64}$/.test(trxId)) throw httpError(400, 'txid_invalid');

  const open = await db.collection('verifyRequests').where('sellerId', '==', req.user.uid).where('status', '==', 'pending').limit(1).get();
  if (!open.empty) throw httpError(409, 'verify_pending');

  const ref = db.collection('verifyRequests').doc();
  await db.runTransaction(async (tx) => {
    const used = db.doc('usedTx/' + shaOf(trxId.toLowerCase()));
    if ((await tx.get(used)).exists) throw httpError(409, 'trx_used');
    tx.set(used, { verifyId: ref.id, createdAt: FieldValue.serverTimestamp() });
    tx.set(ref, {
      sellerId: req.user.uid,
      penName: c.penName,
      country: c.country,
      method,
      trxId,
      trxKey: shaOf(trxId.toLowerCase()),
      currency,
      amount: VERIFY_FEE[currency], // সার্ভার ঠিক করে, ক্লায়েন্ট নয়
      status: 'pending',
      rejectReason: null,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  res.status(201).json({ ok: true, id: ref.id });
}));
