// FILE: withdraw.js
// PATH: server/utils/withdraw.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: টাকা তোলার অনুরোধে খাতার লাইন "আটকে রাখা" (reqId বসানো) ও ছেড়ে দেওয়া।
// আটকানো লাইন আর কোনো অনুরোধ বা মাসিক পেআউটে ঢোকে না — তাই একই টাকা দুইবার দেওয়ার সুযোগ নেই।
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../firebaseAdmin.js';
import { httpError } from '../middleware/auth.js';

const CH = 200;

export async function releaseLines(wid, ids) {
  for (let i = 0; i < ids.length; i += CH) {
    const part = ids.slice(i, i + CH);
    await db.runTransaction(async (tx) => {
      const snaps = await Promise.all(part.map((id) => tx.get(db.doc('ledger/' + id))));
      for (const s of snaps) if (s.exists && s.data().reqId === wid && !s.data().payoutId) tx.update(s.ref, { reqId: FieldValue.delete() });
    });
  }
}

export async function reserveLines(wid, uid, ids) {
  const done = [];
  try {
    for (let i = 0; i < ids.length; i += CH) {
      const part = ids.slice(i, i + CH);
      await db.runTransaction(async (tx) => {
        const snaps = await Promise.all(part.map((id) => tx.get(db.doc('ledger/' + id))));
        for (const s of snaps) {
          const x = s.exists ? s.data() : null;
          if (!x || x.sellerId !== uid || x.payoutId || x.reqId) throw httpError(409, 'withdraw_conflict');
        }
        for (const s of snaps) tx.update(s.ref, { reqId: wid });
      });
      done.push(...part);
    }
  } catch (e) {
    await releaseLines(wid, done).catch(() => {});
    throw e;
  }
    }
