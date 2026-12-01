// FILE: creators.js
// PATH: server/routes/creators.js (রিপোতে server/routes ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের পাবলিক প্রোফাইল (লগইন ছাড়াই): GET /api/creators/:username -> প্রোফাইল (ভেরিফাইড ব্যাজসহ) + তার অনুমোদিত সব প্রোডাক্ট।
// শুধু অনুমোদিত ক্রিয়েটর দেখা যায়। পেআউট, ইমেইল, আয় কখনোই এখানে আসে না।

import { Router } from 'express';
import { withContext, asyncHandler, httpError } from '../middleware/auth.js';
import { getCatalog, getSettings } from '../utils/cache.js';
import { toCard } from '../utils/pricing.js';
import { getPublicByUsername } from '../utils/creatorPublic.js';

const router = Router();
router.use(withContext);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, max-age=30');
  next();
});

router.get(
  '/:username',
  asyncHandler(async (req, res) => {
    const c = await getPublicByUsername(req.params.username);
    if (!c) throw httpError(404, 'not_found');
    const [catalog, settings] = await Promise.all([getCatalog(), getSettings()]);
    const now = Date.now();
    const items = catalog.list
      .filter((p) => p.sellerId === c.uid)
      .sort((a, b) => (Number(b.stats?.sold) || 0) - (Number(a.stats?.sold) || 0))
      .map((p) => toCard(p, req.ctx, settings, now))
      .filter(Boolean);
    const { uid, ...creator } = c;
    res.json({ ok: true, creator, items, market: req.ctx.market });
  })
);

export default router;
