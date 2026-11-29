// FILE: Ambient.jsx
// PATH: client/src/components/Ambient.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ব্যাকগ্রাউন্ডের লাইভ অ্যানিমেশন (পাপড়ি + আলো) চালু করে, পেজ দেখানোর পর ফাঁকা সময়ে। utils/ambient.js কাজ করে।
// "হালকা মোড" (html এ class="lite"): ফোন ধীর হলে নিজে চালু হয় (শুধু এই ভিজিটের জন্য), অথবা "Reduce motion"/"Data saver" চালু থাকলে।
// ম্যানুয়ালি: ঠিকানার শেষে ?lite=1 (হালকা চালু), ?lite=0 (বন্ধ), ?perf=1 (FPS দেখাও)।

import { useEffect, useRef } from 'react';
import { startAmbient } from '../utils/ambient.js';

const store = {
  get: (k) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      sessionStorage.setItem(k, v);
    } catch {
      /* বাদ */
    }
  },
  del: (k) => {
    try {
      sessionStorage.removeItem(k);
    } catch {
      /* বাদ */
    }
  },
};

export default function Ambient() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const html = document.documentElement;
    const q = new URLSearchParams(window.location.search);
    if (q.get('lite') === '1') store.set('mb-lite', '1');
    if (q.get('lite') === '0') store.del('mb-lite');

    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    if (reduce || saveData || store.get('mb-lite') === '1') {
      html.classList.add('lite');
      return undefined;
    }
    html.classList.remove('lite');

    const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    const debug = q.get('perf') === '1';
    let handle = null;
    const start = () => {
      handle = startAmbient(el, {
        lowEnd: !!lowEnd,
        debug,
        onLite: () => {
          store.set('mb-lite', '1');
          html.classList.add('lite');
        },
      });
    };

    let cancel;
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(start, { timeout: 2500 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(start, 900);
      cancel = () => clearTimeout(id);
    }
    return () => {
      cancel();
      if (handle) handle.stop();
    };
  }, []);

  return <canvas ref={ref} className="ambient" aria-hidden="true" />;
  }
