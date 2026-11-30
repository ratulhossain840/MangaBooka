// FILE: image.js
// PATH: client/src/utils/image.js (রিপোতে client/src/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ছবি ব্রাউজারে ছোট করে (JPEG) সার্ভারের মাধ্যমে imgbb-তে আপলোড। ক্রিয়েটরের কভার ও মাঙ্গার পেজে লাগে।
// ছোট করা না হলে ফোনের বড় ছবি সার্ভারের সীমা পার হয়ে যায়।

import { api } from '../api.js';

// ফাইল -> { base64 (data: ছাড়া), preview (data URL) }। সবচেয়ে বড় দিক max পিক্সেলের বেশি হলে কমায়।
export function shrinkImage(file, { max = 1400, quality = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; // স্বচ্ছ PNG-র পেছনে সাদা
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve({ base64: data.split(',')[1], preview: data });
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad image'));
    };
    img.src = url;
  });
}

// ছোট করে আপলোড করে ছবির লিংক ফেরত দেয় (লগইন করা অনুমোদিত ক্রিয়েটর লাগে)
export async function uploadCreatorImage(file, opts) {
  let { base64, preview } = await shrinkImage(file, opts);
  // সীমা পার হলে আরও ছোট করে আবার চেষ্টা (base64 প্রায় ৩.৫ MB-এর নিচে রাখতে)
  if (base64.length > 3_300_000) ({ base64, preview } = await shrinkImage(file, { max: 1000, quality: 0.72 }));
  const r = await api.post('/api/creator/upload', { image: base64 }, { auth: 'required', timeout: 45000 });
  return { url: r.url, preview };
      }
