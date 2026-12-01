// FILE: creatorPublic.js
// PATH: server/utils/creatorPublic.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের পাবলিক তথ্য (নাম, ছবি, ভেরিফাইড ব্যাজ) পড়া — ৬০ সেকেন্ড মেমোরিতে রাখে, তাই প্রোডাক্ট পেজ খুললেই Firestore রিড বাড়ে না।
// শুধু অনুমোদিত (approved) ক্রিয়েটর দেখায়; বন্ধ/বাতিল হলে null। প্রোফাইল বা ব্যাজ বদলালে dropCreatorCache() ডাকতে হয়।

import { db } from '../firebaseAdmin.js';
import { publicView } from './creators.js';

const TTL = 60 * 1000;
const byUid = new Map(); // uid -> { at, v }
const byName = new Map(); // username -> { at, uid }

export const dropCreatorCache = () => {
  byUid.clear();
  byName.clear();
};

export async function getPublicByUid(uid) {
  if (!uid) return null;
  const hit = byUid.get(uid);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const s = await db.doc('creators/' + uid).get();
  const c = s.exists ? s.data() : null;
  const v = c && c.status === 'approved' && c.username ? { uid, ...publicView(c) } : null;
  byUid.set(uid, { at: Date.now(), v });
  return v;
}

export async function getPublicByUsername(name) {
  const key = String(name || '').toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(key)) return null;
  const hit = byName.get(key);
  let uid;
  if (hit && Date.now() - hit.at < TTL) uid = hit.uid;
  else {
    const u = await db.doc('usernames/' + key).get();
    uid = u.exists ? u.data().uid : null;
    byName.set(key, { at: Date.now(), uid });
  }
  return uid ? getPublicByUid(uid) : null;
    }
