// FILE: adminFinance.js
// PATH: server/routes/adminFinance.js (রিপোতে server/routes ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: মালিকের টাকার হিসাব — (১) মাসিক পেআউট: কার কত পাওনা, ন্যূনতম (৳১৩০০ / $১০) পার হয়েছে কি না, পেআউট দিয়ে "দেওয়া হয়েছে" চিহ্ন;
// (২) হিসাব মেলানো: খাতা (ledger) বনাম অর্ডার বনাম দৈনিক আয়, ক্রিয়েটরের জমা-গণনা, সব পাওনা-দেনা।
// অ্যাডমিনের রাউটারের ভেতরে মাউন্ট (/api/admin/finance/...), তাই requireAdmin আগেই লাগে।
// নিয়ম: সব টাকা "ছোট একক" (পয়সা/সেন্ট) পূর্ণসংখ্যায়। পেআউটের অঙ্ক সার্ভার নিজে খাতা থেকে হিসাব করে — ক্লায়েন্টের পাঠানো অঙ্ক কখনো বিশ্বাস করা হয় না।
// পেআউট আইডি = ক্রিয়েটর_মুদ্রা_মাস, তাই একই মাসের জন্য দুইবার দেওয়া যায় না। প্রতিটি খাতার লাইনে payoutId বসে; একটি লাইন দুইটি পেআউটে যেতে পারে না।

import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../firebaseAdmin.js';
import { asyncHandler, httpError } from '../middleware/auth.js';
import { pushToUser } from './notify.js';
import { MIN_PAYOUT } from '../utils/creators.js';
import { monthKey } from '../utils/ledger.js';
import { releaseLines } from '../utils/withdraw.js';

const router = Router();
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const CUR = ['BDT', 'USD'];
const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : null);
const LINE_CAP = 5000;
const minOf = (c) => (MIN_PAYOUT[c] || 0) * 100;

// আগের মাস (বাংলাদেশ সময়ে): ৫ তারিখে পেআউট হয় গত মাসের বিক্রির
const prevMonth = () => {
  const d = new Date(Date.now() + 6 * 3600 * 1000);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

// ক্রিয়েটরের সব খাতার লাইন
async function linesOf(uid) {
  const q = await db.collection('ledger').where('sellerId', '==', uid).limit(LINE_CAP).get();
  return q.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// অপেক্ষমান লাইন (এখনো পেআউট হয়নি, মাস <= cutoff), মুদ্রা অনুযায়ী
function pendingBy(lines, cutoff) {
  const by = {};
  for (const l of lines) {
    if (l.payoutId || !l.month || l.month > cutoff || !CUR.includes(l.currency)) continue;
    const g = (by[l.currency] ||= { currency: l.currency, amount: 0, count: 0, ids: [], reserved: 0 });
    if (l.reqId) {
      g.reserved += l.creatorShare || 0; // তোলার অনুরোধে আটকানো — আলাদা অনুমোদনে যাবে
      continue;
    }
    g.amount += l.creatorShare || 0;
    g.count += 1;
    g.ids.push(l.id);
  }
  return by;
}

// ---------- পেআউটের তালিকা (কার কত পাওনা) ----------
router.get('/payouts/due', asyncHandler(async (req, res) => {
  const cutoff = MONTH.test(String(req.query.cutoff || '')) ? String(req.query.cutoff) : monthKey(); // ডিফল্ট: চলতি মাস পর্যন্ত সব জমা
  const cs = await db.collection('creators').where('status', 'in', ['approved', 'suspended']).limit(500).get();
  const rows = [];
  for (const d of cs.docs) {
    const c = d.data();
    const by = pendingBy(await linesOf(d.id), cutoff);
    for (const g of Object.values(by)) {
      if (g.amount <= 0 && g.reserved <= 0) continue;
      const min = minOf(g.currency);
      rows.push({
        uid: d.id,
        penName: c.penName,
        country: c.country,
        status: c.status,
        payout: c.payout || null,
        currency: g.currency,
        amount: g.amount,
        reserved: g.reserved,
        count: g.count,
        min,
        eligible: g.amount >= min,
        payoutId: `${d.id}_${g.currency}_${cutoff}`,
      });
    }
  }
  // এই cutoff-এর জন্য আগেই শুরু হওয়া পেআউট (processing) থাকলে জানাই
  const started = await db.collection('payouts').where('month', '==', cutoff).limit(500).get();
  const st = Object.fromEntries(started.docs.map((x) => [x.id, x.data().status]));
  for (const r of rows) r.state = st[r.payoutId] || null;
  const totals = {};
  for (const r of rows) {
    const t = (totals[r.currency] ||= { amount: 0, reserved: 0, people: 0 });
    t.amount += r.amount;
    t.reserved += r.reserved;
    t.people += 1;
  }
  rows.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.amount - a.amount);
  res.json({ cutoff, rows, totals });
}));

// ---------- পেআউট দেওয়া হলো (টাকা নিজে পাঠিয়ে তারপর এটা চাপুন) ----------
// body: { uid, currency, cutoff, ref (আপনার পাঠানো লেনদেনের কোড/নোট, ৪–১২০ অক্ষর) }
async function markLines(pid, uid, ids) {
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    await db.runTransaction(async (tx) => {
      const snaps = await Promise.all(part.map((id) => tx.get(db.doc('ledger/' + id))));
      for (const s of snaps) {
        if (!s.exists) throw httpError(500, 'খাতার লাইন পাওয়া যায়নি, আপনি কিছু করবেন না — আমাকে জানান');
        const x = s.data();
        if (x.sellerId !== uid) throw httpError(500, 'খাতার লাইনে ভুল ক্রিয়েটর');
        if (x.payoutId && x.payoutId !== pid) throw httpError(409, 'একটি লাইন আগেই অন্য পেআউটে গেছে');
      }
      for (const s of snaps) if (!s.data().payoutId) tx.update(s.ref, { payoutId: pid });
    });
  }
}

async function finish(pid, p) {
  await markLines(pid, p.sellerId, p.lineIds);
  await db.doc('payouts/' + pid).update({ status: 'paid', paidAt: FieldValue.serverTimestamp() });
  pushToUser(p.sellerId, { title: 'MangaBooka', body: 'Payout sent / পেআউট পাঠানো হয়েছে 💸', url: '/creator/dashboard', tag: 'payout-' + pid });
}

router.post('/payouts/pay', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const uid = String(b.uid || '');
  const currency = String(b.currency || '');
  const cutoff = String(b.cutoff || '');
  const ref = String(b.ref || '').trim().slice(0, 120);
  if (!ID.test(uid) || !CUR.includes(currency) || !MONTH.test(cutoff)) throw httpError(400, 'ভুল তথ্য');
  if (ref.length < 4) throw httpError(400, 'আপনার পাঠানো লেনদেনের কোড/নোট লিখুন (কমপক্ষে ৪ অক্ষর)');
  const cs = await db.doc('creators/' + uid).get();
  if (!cs.exists) throw httpError(404, 'ক্রিয়েটর নেই');
  const c = cs.data();
  if (!c.payout || !c.payout.account) throw httpError(409, 'ক্রিয়েটরের পেআউটের তথ্য নেই');

  const g = pendingBy(await linesOf(uid), cutoff)[currency];
  if (!g || g.amount <= 0) throw httpError(409, 'এই মাসে পাওনা নেই');
  if (g.amount < minOf(currency)) throw httpError(409, 'ন্যূনতম পেআউট হয়নি — পরের মাসে জমা থাকবে');

  const pid = `${uid}_${currency}_${cutoff}`;
  const pref = db.doc('payouts/' + pid);
  const data = {
    sellerId: uid,
    penName: c.penName,
    currency,
    amount: g.amount, // সার্ভার নিজে হিসাব করা
    lines: g.count,
    lineIds: g.ids,
    month: cutoff,
    method: c.payout.method,
    account: c.payout.account,
    ref,
    status: 'processing',
    createdAt: FieldValue.serverTimestamp(),
    paidBy: req.user?.uid || null,
  };
  try {
    await pref.create(data);
  } catch (e) {
    throw httpError(409, 'এই মাসের পেআউট আগেই শুরু হয়েছে — "পেআউট ইতিহাস" দেখুন');
  }
  await finish(pid, data);
  res.status(201).json({ ok: true, id: pid, amount: g.amount });
}));

// মাঝপথে থেমে গেলে (processing) আবার শেষ করা
router.post('/payouts/:id/resume', asyncHandler(async (req, res) => {
  if (!ID.test(req.params.id)) throw httpError(400, 'ভুল আইডি');
  const s = await db.doc('payouts/' + req.params.id).get();
  if (!s.exists) throw httpError(404, 'পেআউট নেই');
  const p = s.data();
  if (p.status !== 'processing') throw httpError(409, 'এটা আগেই শেষ হয়েছে');
  await finish(req.params.id, p);
  res.json({ ok: true });
}));

router.get('/payouts', asyncHandler(async (req, res) => {
  const q = await db.collection('payouts').limit(300).get();
  const items = q.docs
    .map((d) => {
      const p = d.data();
      return { id: d.id, penName: p.penName, currency: p.currency, amount: p.amount, lines: p.lines, month: p.month, method: p.method, account: p.account, ref: p.ref, status: p.status, at: ms(p.paidAt || p.createdAt) };
    })
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  res.json({ items });
}));

// ---------- টাকা তোলার অনুরোধ (ক্রিয়েটর "উত্তোলন" চাপলে আসে; আপনি হাতে approve/reject করেন) ----------
router.get('/withdrawals', asyncHandler(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const q = await db.collection('withdrawals').where('status', '==', status).limit(200).get();
  const items = q.docs
    .map((d) => {
      const w = d.data();
      return { id: d.id, sellerId: w.sellerId, penName: w.penName, country: w.country, currency: w.currency, amount: w.amount, lines: w.lines, method: w.method, account: w.account, note: w.note || '', ref: w.ref || null, rejectReason: w.rejectReason || null, at: ms(w.createdAt) };
    })
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  res.json({ items });
}));

// approve = আপনি নিজে টাকা পাঠিয়েছেন; body: { ref: পাঠানোর লেনদেনের কোড/নোট }
router.post('/withdrawals/:id/approve', asyncHandler(async (req, res) => {
  if (!ID.test(req.params.id)) throw httpError(400, 'ভুল আইডি');
  const ref = String((req.body && req.body.ref) || '').trim().slice(0, 120);
  if (ref.length < 4) throw httpError(400, 'আপনার পাঠানো লেনদেনের কোড/নোট লিখুন (কমপক্ষে ৪ অক্ষর)');
  const wref = db.doc('withdrawals/' + req.params.id);
  let w;
  await db.runTransaction(async (tx) => {
    const s = await tx.get(wref);
    if (!s.exists) throw httpError(404, 'অনুরোধ নেই');
    w = s.data();
    if (!['pending', 'approving'].includes(w.status)) throw httpError(409, 'আগেই সিদ্ধান্ত হয়েছে');
    tx.update(wref, { status: 'approving' });
  });
  const pid = 'wd_' + req.params.id;
  const data = {
    sellerId: w.sellerId,
    penName: w.penName,
    currency: w.currency,
    amount: w.amount,
    lines: w.lines,
    lineIds: w.lineIds,
    month: monthKey(),
    method: w.method,
    account: w.account,
    ref,
    status: 'processing',
    source: 'withdrawal',
    createdAt: FieldValue.serverTimestamp(),
    paidBy: req.user?.uid || null,
  };
  try {
    await db.doc('payouts/' + pid).create(data);
  } catch {
    /* আগের চেষ্টায় তৈরি হয়ে থাকলে চলবে */
  }
  const cur = (await db.doc('payouts/' + pid).get()).data();
  await finish(pid, { ...data, lineIds: cur.lineIds });
  await wref.update({ status: 'approved', ref, payoutId: pid, decidedAt: FieldValue.serverTimestamp(), decidedBy: req.user?.uid || null });
  res.json({ ok: true });
}));

router.post('/withdrawals/:id/reject', asyncHandler(async (req, res) => {
  if (!ID.test(req.params.id)) throw httpError(400, 'ভুল আইডি');
  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 300);
  if (!reason) throw httpError(400, 'কারণ লিখুন (ক্রিয়েটর দেখবে)');
  const wref = db.doc('withdrawals/' + req.params.id);
  let w;
  await db.runTransaction(async (tx) => {
    const s = await tx.get(wref);
    if (!s.exists) throw httpError(404, 'অনুরোধ নেই');
    w = s.data();
    if (w.status !== 'pending') throw httpError(409, 'আগেই সিদ্ধান্ত হয়েছে');
    tx.update(wref, { status: 'rejected', rejectReason: reason, decidedAt: FieldValue.serverTimestamp(), decidedBy: req.user?.uid || null });
  });
  await releaseLines(req.params.id, w.lineIds || []); // টাকা আবার ক্রিয়েটরের জমায় ফিরে যায়
  pushToUser(w.sellerId, { title: 'MangaBooka', body: 'টাকা তোলার অনুরোধ বাতিল: ' + reason, url: '/creator/dashboard', tag: 'wd-' + req.params.id });
  res.json({ ok: true });
}));

// ---------- হিসাব মেলানো ----------
// ?month=YYYY-MM (না দিলে চলতি মাস)। প্রতিটি পরীক্ষা ✔/✘ দেখায়; ✘ হলে কারণ লেখা থাকে।
router.get('/reconcile', asyncHandler(async (req, res) => {
  const month = MONTH.test(String(req.query.month || '')) ? String(req.query.month) : monthKey();
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail: detail || '' });

  // এই মাসের খাতা
  const lq = await db.collection('ledger').where('month', '==', month).limit(LINE_CAP).get();
  const lines = lq.docs.map((d) => ({ id: d.id, ...d.data() }));
  const partial = lines.length >= LINE_CAP;
  const tot = { BDT: { gross: 0, creator: 0, owner: 0, orders: new Set() }, USD: { gross: 0, creator: 0, owner: 0, orders: new Set() } };
  let badSplit = 0;
  for (const l of lines) {
    const t = tot[l.currency];
    if (!t) continue;
    t.gross += l.gross || 0;
    t.creator += l.creatorShare || 0;
    t.owner += l.ownerShare || 0;
    t.orders.add(l.orderId);
    if ((l.gross || 0) !== (l.creatorShare || 0) + (l.ownerShare || 0)) badSplit++;
  }
  add('প্রতিটি লাইনে গ্রস = ক্রিয়েটর + মালিক', badSplit === 0, badSplit ? `${badSplit}টি লাইনে গরমিল` : `${lines.length}টি লাইন ঠিক`);

  // অর্ডার বনাম খাতা: প্রতিটি অর্ডারের আইটেম-যোগফল = অর্ডারের মোট, অর্ডার কনফার্মড
  const orderIds = [...new Set(lines.map((l) => l.orderId))];
  const sums = {};
  for (const l of lines) sums[l.orderId] = (sums[l.orderId] || 0) + (l.gross || 0);
  let badOrders = 0;
  const badList = [];
  for (let i = 0; i < orderIds.length; i += 300) {
    const snaps = await db.getAll(...orderIds.slice(i, i + 300).map((id) => db.doc('orders/' + id)));
    for (const s of snaps) {
      const o = s.exists ? s.data() : null;
      const ok = o && o.status === 'confirmed' && Math.round(Number(o.total) * 100) === sums[s.id];
      if (!ok) {
        badOrders++;
        if (badList.length < 5) badList.push(o ? o.orderCode : s.id);
      }
    }
  }
  add('প্রতিটি অর্ডারের খাতা = অর্ডারের মোট (এবং কনফার্মড)', badOrders === 0, badOrders ? `${badOrders}টি অর্ডারে গরমিল: ${badList.join(', ')}` : `${orderIds.length}টি অর্ডার ঠিক`);

  // দৈনিক আয়ের হিসাব বনাম খাতা (দুটো একই লেনদেনে লেখা হয়, আলাদাভাবে জমে)
  const [y, m] = month.split('-').map(Number);
  const days = [];
  for (let d = 1; d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); d++) days.push(`${month}-${String(d).padStart(2, '0')}`);
  const ds = await db.getAll(...days.map((d) => db.doc('stats/daily_' + d)));
  const rev = { BDT: 0, USD: 0 };
  for (const s of ds) {
    const r = s.exists ? s.data().revenue || {} : {};
    for (const c of CUR) rev[c] += Math.round((Number(r[c]) || 0) * 100);
  }
  for (const c of CUR) {
    const ok = rev[c] === tot[c].gross;
    add(`${c}: দৈনিক আয়ের যোগফল = খাতার গ্রস`, ok, ok ? '' : `দৈনিক ${rev[c] / 100} বনাম খাতা ${tot[c].gross / 100}`);
  }

  // ক্রিয়েটরের নিজের জমা-গণনা (earned) বনাম খাতার সব সময়ের যোগফল + সব পাওনা-দেনা
  const cs = await db.collection('creators').where('status', 'in', ['approved', 'suspended']).limit(500).get();
  const liab = { BDT: { unpaid: 0, paid: 0 }, USD: { unpaid: 0, paid: 0 } };
  let badCounter = 0;
  const badNames = [];
  for (const d of cs.docs) {
    const all = await linesOf(d.id);
    const sum = { BDT: 0, USD: 0 };
    for (const l of all) {
      if (!sum.hasOwnProperty(l.currency)) continue;
      sum[l.currency] += l.creatorShare || 0;
      liab[l.currency][l.payoutId ? 'paid' : 'unpaid'] += l.creatorShare || 0;
    }
    const earned = d.data().earned || {};
    for (const c of CUR) {
      if ((Number(earned[c]) || 0) !== sum[c]) {
        badCounter++;
        if (badNames.length < 5) badNames.push(`${d.data().penName} ${c}`);
      }
    }
  }
  add('ক্রিয়েটরের মোট আয়ের গণনা = খাতার যোগফল', badCounter === 0, badCounter ? `গরমিল: ${badNames.join(', ')}` : `${cs.size} জন ক্রিয়েটর ঠিক`);

  // দেওয়া পেআউট = খাতায় paid চিহ্নিত অঙ্ক
  const pq = await db.collection('payouts').limit(1000).get();
  const paidOut = { BDT: 0, USD: 0 };
  let stuck = 0;
  for (const d of pq.docs) {
    const p = d.data();
    if (p.status === 'paid' && paidOut[p.currency] !== undefined) paidOut[p.currency] += p.amount || 0;
    if (p.status === 'processing') stuck++;
  }
  for (const c of CUR) add(`${c}: দেওয়া পেআউট = খাতায় "দেওয়া" অঙ্ক`, paidOut[c] === liab[c].paid, paidOut[c] === liab[c].paid ? '' : `পেআউট ${paidOut[c] / 100} বনাম খাতা ${liab[c].paid / 100}`);
  add('মাঝপথে আটকে থাকা পেআউট নেই', stuck === 0, stuck ? `${stuck}টি পেআউট "processing" — ইতিহাস থেকে শেষ করুন` : '');

  // ভেরিফাইড ব্যাজের ফি (মালিকের ১০০%)
  const vq = await db.collection('verifyRequests').where('status', '==', 'approved').limit(1000).get();
  const fees = { BDT: 0, USD: 0 };
  for (const d of vq.docs) {
    const v = d.data();
    if (fees[v.currency] !== undefined) fees[v.currency] += v.amount || 0;
  }

  res.json({
    month,
    partial,
    ok: checks.every((c) => c.ok),
    checks,
    month_totals: Object.fromEntries(CUR.map((c) => [c, { gross: tot[c].gross, creator: tot[c].creator, owner: tot[c].owner, orders: tot[c].orders.size }])),
    liabilities: liab, // unpaid = ক্রিয়েটরদের কাছে আপনার দেনা, paid = এখন পর্যন্ত দেওয়া
    badgeFees: fees,
  });
}));

export default router;
