// FILE: InstallButton.jsx
// PATH: client/src/components/InstallButton.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে)
// কাজ: "অ্যাপ ইনস্টল করুন" বাটন। Android/Chrome-এ সরাসরি ইনস্টল পপআপ (main.jsx যে প্রম্পট ধরে রেখেছে তা ব্যবহার করে);
// iPhone-এ পপআপ নেই, তাই ছোট নির্দেশ (Share > Add to Home Screen) দেখায়; ইনস্টল করা থাকলে বা সুযোগ না থাকলে কিছুই আঁকে না।
// ব্যবহার: <InstallButton />  (হোম ও প্রোফাইলে)

import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.js';

const isStandalone = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
};
const UA = () => navigator.userAgent || '';
const isIOS = () => (/iphone|ipad|ipod/i.test(UA()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !window.MSStream;
// কোন ব্রাউজারে আছে: inapp (ফেসবুক/মেসেঞ্জার/ইনস্টাগ্রাম/ওয়েবভিউ — এখানে ইনস্টল হয় না), ios-safari, ios-other, samsung, firefox, chrome
export function installEnv() {
  const ua = UA();
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|TikTok|Snapchat|; wv\)|WebView/i.test(ua)) return 'inapp';
  if (isIOS()) return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) ? 'ios_other' : 'ios_safari';
  if (/SamsungBrowser/i.test(ua)) return 'samsung';
  if (/Firefox/i.test(ua)) return 'firefox';
  return 'chrome';
}
export const installed = isStandalone;

export default function InstallButton({ className = '', onDone }) {
  const { t } = useI18n();
  const [can, setCan] = useState(!!window.__installPrompt);
  const [done, setDone] = useState(isStandalone());
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    const ready = () => setCan(!!window.__installPrompt);
    const installed = () => {
      setDone(true);
      setCan(false);
    };
    window.addEventListener('mb-install-ready', ready);
    window.addEventListener('mb-installed', installed);
    return () => {
      window.removeEventListener('mb-install-ready', ready);
      window.removeEventListener('mb-installed', installed);
    };
  }, []);

  if (done) return null;
  const ios = isIOS();
  const mobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');
  if (!can && !ios && !mobile) return null;

  async function onClick() {
    if (can && window.__installPrompt) {
      const p = window.__installPrompt;
      window.__installPrompt = null;
      setCan(false);
      try {
        await p.prompt();
        await p.userChoice;
        if (onDone) onDone();
      } catch {
        /* ignore */
      }
      return;
    }
    setShowIos((v) => !v);
  }

  return (
    <div className={'stack ' + className} style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary btn-block" onClick={onClick}>
        {t('install.button')}
      </button>
      {showIos && <p className="alert small">{t('install.env.' + installEnv())}</p>}
    </div>
  );
    }
