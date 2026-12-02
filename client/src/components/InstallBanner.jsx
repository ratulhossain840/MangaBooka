// FILE: InstallBanner.jsx
// PATH: client/src/components/InstallBanner.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ফোনে সাইট খুললে কিছুক্ষণ পর নিচে ছোট "অ্যাপ ইনস্টল করুন" ব্যানার। ইনস্টল না হওয়া ফোনেও (iPhone, ফেসবুক ব্রাউজার, Samsung ইত্যাদি)
// ধাপে ধাপে নির্দেশ দেখায়। ✕ চাপলে ৭ দিন আর দেখায় না। ইনস্টল করা থাকলে বা পড়ার পেজে দেখায় না।
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/index.js';
import InstallButton, { installed } from './InstallButton.jsx';

const KEY = 'mb-install-dismissed';
const read = () => {
  try {
    return Number(localStorage.getItem(KEY) || 0);
  } catch {
    return 0;
  }
};

export default function InstallBanner() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (installed() || Date.now() - read() < 7 * 864e5) return;
    if (!/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '')) return;
    const id = setTimeout(() => setShow(true), 4000);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const done = () => setShow(false);
    window.addEventListener('mb-installed', done);
    return () => window.removeEventListener('mb-installed', done);
  }, []);

  if (!show || pathname.startsWith('/read/') || pathname.startsWith('/creator/products')) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setShow(false);
  };
  return (
    <div className="install-banner" role="dialog" aria-label={t('install.title')}>
      <div className="install-banner-head">
        <img src="/icons/icon-192.png" alt="" width="40" height="40" />
        <div className="grow">
          <b>{t('install.title')}</b>
          <div className="small muted">{t('install.desc')}</div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={close} aria-label={t('common.close')}>
          ✕
        </button>
      </div>
      <InstallButton onDone={close} />
    </div>
  );
}
