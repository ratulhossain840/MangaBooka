// FILE: image.js
// PATH: client/src/utils/image.js (রিপোতে client/src/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ছবি ব্রাউজারে ছোট করে (JPEG) সার্ভারের মাধ্যমে imgbb-তে আপলোড। ক্রিয়েটরের কভার ও মাঙ্গার পেজে লাগে।
// ছোট করা না হলে ফোনের বড় ছবি সার্ভারের সীমা পার হয়ে যায়।

import { api, ApiError } from '../api.js';

const bad = (code) => new ApiError(400, code, code);

// ছবি খোলা: আগে createImageBitmap (EXIF ঘোরানো মানে), না পারলে <img>। দুটোই ব্যর্থ হলে (যেমন HEIC) স্পষ্ট ত্রুটি।
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { src: b, w: b.width, h: b.height, done: () => b.close && b.close() };
    } catch {
      /* নিচে <img> দিয়ে চেষ্টা */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ src: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height, done: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(bad('image_unreadable'));
    };
    img.src = url;
  });
}

// ফাইল -> { base64 (data: ছাড়া), preview (data URL) }। সবচেয়ে বড় দিক max পিক্সেলের বেশি হলে কমায়।
export async function shrinkImage(file, { max = 1400, quality = 0.85 } = {}) {
  if (!file || (file.type && !/^image\//i.test(file.type))) throw bad('image_unreadable');
  const d = await decode(file);
  try {
    if (!d.w || !d.h) throw bad('image_unreadable');
    const k = Math.min(1, max / Math.max(d.w, d.h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(d.w * k));
    c.height = Math.max(1, Math.round(d.h * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; // স্বচ্ছ PNG-র পেছনে সাদা
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(d.src, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', quality);
    if (!data.startsWith('data:image/jpeg')) throw bad('image_unreadable');
    return { base64: data.split(',')[1], preview: data };
  } finally {
    d.done();
  }
}

// base64 সীমার (~৩.৫ MB) নিচে না আসা পর্যন্ত ধাপে ধাপে ছোট করে
async function fit(file, opts) {
  let r = await shrinkImage(file, opts);
  const steps = [{ max: 1100, quality: 0.75 }, { max: 800, quality: 0.65 }];
  for (const s of steps) {
    if (r.base64.length <= 3_300_000) break;
    r = await shrinkImage(file, s);
  }
  return r;
}

// ছোট করে সার্ভারে আপলোড করে ছবির লিংক ফেরত দেয় (লগইন করা ক্রিয়েটর)। মোবাইল নেট ধীর হলে একবার আবার চেষ্টা।
// opts.path দিলে অন্য রুটে (অ্যাডমিন: '/api/admin/upload')
export async function uploadCreatorImage(file, opts = {}) {
  const { path = '/api/creator/upload', ...rest } = opts;
  const { base64, preview } = await fit(file, rest);
  let last;
  for (let a = 0; a < 2; a++) {
    try {
      const r = await api.post(path, { image: base64 }, { auth: 'required', timeout: 60000 });
      return { url: r.url, preview };
    } catch (e) {
      last = e;
      if (!(e && (e.code === 'network' || e.code === 'timeout' || e.status >= 500)) || (e && e.code === 'upload_key_invalid') || (e && e.code === 'upload_off')) break;
    }
  }
  throw last;
                     }
