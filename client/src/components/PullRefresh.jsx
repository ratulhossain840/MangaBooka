// FILE: PullRefresh.jsx
// PATH: client/src/components/PullRefresh.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: অ্যাপ হিসেবে (হোম স্ক্রিন থেকে) খুললে ব্রাউজারের রিফ্রেশ বাটন থাকে না। তাই পেজের একদম উপরে থেকে নিচে টানলে রিফ্রেশ হয়।
// পড়ার পেজে (/read/) এবং লেখার ফর্মে (input/textarea) বন্ধ, যাতে পড়া বা লেখা নষ্ট না হয়।
import { useEffect, useRef, useState } from 'react';

const standalone = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
};
const LIMIT = 90;

export default function PullRefresh() {
  const [pull, setPull] = useState(0);
  const [spin, setSpin] = useState(false);
  const st = useRef({ y: 0, on: false, d: 0 });

  useEffect(() => {
    if (!standalone()) return;
    const ok = (e) => !location.pathname.startsWith('/read/') && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.closest?.('[contenteditable],.modal,.sheet');
    const start = (e) => {
      st.current = { y: e.touches[0].clientY, on: (window.scrollY || document.documentElement.scrollTop) <= 0 && ok(e), d: 0 };
    };
    const move = (e) => {
      const s = st.current;
      if (!s.on) return;
      const d = e.touches[0].clientY - s.y;
      if (d <= 0 || (window.scrollY || 0) > 0) {
        s.d = 0;
        setPull(0);
        return;
      }
      s.d = d;
      setPull(Math.min(LIMIT + 20, d * 0.5));
    };
    const end = () => {
      const s = st.current;
      if (s.on && s.d * 0.5 >= LIMIT * 0.7) {
        setSpin(true);
        setTimeout(() => location.reload(), 150);
      }
      st.current = { y: 0, on: false, d: 0 };
      setPull(0);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end, { passive: true });
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
    };
  }, []);

  if (!pull && !spin) return null;
  return (
    <div className="ptr" style={{ transform: `translate(-50%, ${spin ? 24 : pull - 36}px)`, opacity: spin ? 1 : Math.min(1, pull / 50) }} aria-hidden="true">
      <span className={spin ? 'ptr-ic spin' : 'ptr-ic'} style={spin ? undefined : { transform: `rotate(${pull * 4}deg)` }}>
        ↻
      </span>
    </div>
  );
      }
