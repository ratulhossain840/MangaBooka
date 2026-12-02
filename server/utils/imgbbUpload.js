// FILE: imgbbUpload.js
// PATH: server/utils/imgbbUpload.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ছবি imgbb-তে আপলোডের একটাই জায়গা (ক্রিয়েটর ও অ্যাডমিন দুজনেই এটা ব্যবহার করে)।
// ব্যর্থ হলে কারণ আলাদা কোডে: upload_off (কী নেই), upload_key_invalid (কী ভুল), image_invalid, upload_failed (imgbb/নেট সমস্যা)।
import { httpError } from '../middleware/auth.js';

export const imgbbKey = () => String(process.env.IMGBB_KEY || '').trim().replace(/^["']+|["']+$/g, '');

export function cleanBase64(v) {
  const image = String(v || '').replace(/^data:image\/[a-z+.-]+;base64,/i, '').replace(/\s+/g, '');
  if (!image || image.length > 4_000_000 || !/^[A-Za-z0-9+/=]+$/.test(image)) throw httpError(400, 'image_invalid');
  return image;
}

export async function uploadToImgbb(base64, tag = 'upload') {
  const key = imgbbKey();
  if (!key) throw httpError(503, 'upload_off');
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const fd = new FormData();
      fd.append('image', base64);
      const r = await fetch('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(key), { method: 'POST', body: fd, signal: ctl.signal });
      const json = await r.json().catch(() => null);
      const msg = (json && json.error && json.error.message) || '';
      if (r.ok && json && json.success) {
        const url = json.data && (json.data.display_url || json.data.url);
        if (url) return url;
      }
      console.error(`[${tag}] imgbb ${r.status} ${msg}`);
      if (r.status === 400 && /api|key/i.test(msg)) throw httpError(502, 'upload_key_invalid');
      if (r.status === 400) throw httpError(400, 'image_invalid');
      // 5xx / সীমা: একবার আবার চেষ্টা
    } catch (e) {
      if (e && e.status) throw e;
      console.error(`[${tag}] fetch failed: ${e && e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw httpError(502, 'upload_failed');
    }
