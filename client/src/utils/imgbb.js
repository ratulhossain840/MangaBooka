// FILE: imgbb.js
// PATH: client/src/utils/imgbb.js (রিপোতে client/src/utils ফোল্ডারের ভেতরে)
// কাজ: অ্যাডমিনের ছবি imgbb তে আপলোড। ছবি আগে ছোট (JPEG) করা হয়, তারপর ব্রাউজার থেকে সরাসরি imgbb তে যায়; imgbb এর চাবি সার্ভার থেকে (শুধু অ্যাডমিন) আসে।
// ব্যবহার: const url = await uploadImage(file, { maxW: 800 });
//         const urls = await uploadMany(files, { maxW: 1600, onProgress: (done,total)=>{} });  // ক্রম ঠিক থাকে

import { admErr } from '../admin/adminApi.js';
import { uploadCreatorImage } from './image.js';

// সার্ভারের মাধ্যমে আপলোড (imgbb কী ব্রাউজারে আসে না; ফোনেও একই পথ কাজ করে)
export async function uploadImage(file, { maxW = 1600, quality = 0.85 } = {}) {
  try {
    const r = await uploadCreatorImage(file, { path: '/api/admin/upload', max: maxW, quality });
    return r.url;
  } catch (e) {
    throw new Error(UP_MSG[e && e.code] || admErr(e));
  }
}

const UP_MSG = {
  upload_off: 'Render এ IMGBB_KEY দেওয়া নেই',
  upload_key_invalid: 'IMGBB_KEY ভুল — imgbb থেকে নতুন API key নিয়ে Render এ বসান',
  image_unreadable: 'ছবিটি পড়া যায়নি (HEIC হলে JPG/PNG করে দিন)',
  image_invalid: 'ছবিটি ঠিক নেই বা অনেক বড়',
  upload_failed: 'imgbb তে আপলোড হয়নি, আবার চেষ্টা করুন',
};

// একসাথে ৩টি করে; ফলাফলের ক্রম ফাইলের ক্রমেই। কোনোটা ব্যর্থ হলে একবার আবার চেষ্টা
export async function uploadMany(files, { maxW = 1600, quality = 0.85, onProgress } = {}) {
  const out = new Array(files.length);
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < files.length) {
      const i = next++;
      let err;
      for (let a = 0; a < 2; a++) {
        try {
          out[i] = await uploadImage(files[i], { maxW, quality });
          err = null;
          break;
        } catch (e) {
          err = e;
        }
      }
      if (err) throw new Error(`${i + 1} নং ছবি: ${err.message}`);
      done++;
      if (onProgress) onProgress(done, files.length);
    }
  }
  await Promise.all([worker(), worker(), worker()].slice(0, Math.min(3, files.length)));
  return out;
}

export const sortFiles = (files) => [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
