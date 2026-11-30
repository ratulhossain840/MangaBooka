// FILE: creator.js
// PATH: server/routes/creator.js (রিপোতে server/routes ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের নিজের API (লগইন লাগবে):
//   GET  /api/creator/me      নিজের আবেদন/প্রোফাইল (না থাকলে creator: null)
//   POST /api/creator/apply   ক্রিয়েটর হওয়ার আবেদন (শর্তে সম্মতিসহ). বাতিল হলে আবার আবেদন করা যায়
//   PUT  /api/creator/me      প্রোফাইল ও পেআউট তথ্য বদল (অনুমোদিত বা অপেক্ষায় থাকলে)
// অনুমোদন/বাতিল শুধু মালিক অ্যাডমিন প্যানেল থেকে করে (admin.js)। পেআউট বদলের প্রতিটি ইতিহাস জমা থাকে (হিসাবের জন্য)।

import { Router } from 'express';
import { db, FieldValue } from '../firebaseAdmin.js';
import { requireAuth, limiter, asyncHandler, httpError } from '../middleware/auth.js';
import { cleanProfile, cleanPayout, creatorView } from '../utils/creators.js';

const router = Router();
router.use(requireAuth);

const refOf = (uid) => db.doc('creators/' + uid);

async function logPayout(uid, payout) {
  await db.collection(`creators/${uid}/payoutLog`).add({ ...payout, at: FieldValue.serverTimestamp() });
}

router.get('/me', asyncHandler(async (req, res) => {
  const s = await refOf(req.user.uid).get();
  res.set('Cache-Control', 'no-store');
  res.json({ creator: s.exists ? creatorView(s.id, s.data()) : null });
}));

router.post('/apply', limiter(8, 10), asyncHandler(async (req, res) => {
  const b = req.body || {};
  if (b.agree !== true) throw httpError(400, 'শর্তে সম্মতি দিতে হবে');
  const profile = cleanProfile(b);
  const payout = cleanPayout(b.payout, profile.country);
  const ref = refOf(req.user.uid);

  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (s.exists && s.data().status !== 'rejected') throw httpError(409, 'আপনার আবেদন আগেই জমা আছে');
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
    if (!s.exists) throw httpError(404, 'আগে আবেদন করুন');
    const c = s.data();
    if (c.status === 'suspended') throw httpError(403, 'আপনার ক্রিয়েটর অ্যাকাউন্ট বন্ধ আছে');
    const upd = cleanProfile(b, { partial: true });
    const country = upd.country || c.country;
    if (b.payout !== undefined || upd.country) {
      const p = cleanPayout(b.payout !== undefined ? b.payout : c.payout, country);
      if (!c.payout || c.payout.method !== p.method || c.payout.account !== p.account) newPayout = p;
      upd.payout = p;
    }
    tx.update(ref, { ...upd, updatedAt: FieldValue.serverTimestamp() });
  });
  if (newPayout) await logPayout(req.user.uid, newPayout);
  const s = await ref.get();
  res.json({ creator: creatorView(s.id, s.data()) });
}));

export default router;
