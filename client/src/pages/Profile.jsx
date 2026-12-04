// FILE: Profile.jsx
// PATH: client/src/pages/Profile.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: প্রোফাইল: লগইন/রেজিস্টার বা (লগইনে) ইমেইল + লগআউট; ভাষা ও দেশ; অ্যাপ ইনস্টল; আমার অর্ডার, সাপোর্ট; তথ্যের পেজের লিংক।

import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Link } from 'react-router-dom';
import { useI18n, LANG_NAMES } from '../i18n/index.js';
import { useMarket } from '../context/MarketContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import LanguagePicker from '../components/LanguagePicker.jsx';
import InstallButton from '../components/InstallButton.jsx';
import PushToggle from '../components/PushToggle.jsx';
import '../styles/account.css';

const CH = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);

const INFO = [
  ['/how-to', 'pages.howto.title'],
  ['/faq', 'pages.faq.title'],
  ['/about', 'pages.about.title'],
  ['/terms', 'pages.terms.title'],
  ['/privacy', 'pages.privacy.title'],
  ['/contact', 'pages.contact.title'],
];

export default function Profile() {
  const { t, lang } = useI18n();
  const [cr, setCr] = useState(null); // ক্রিয়েটর হয়ে থাকলে তার অবস্থা
  const { countryKey } = useMarket();
  const { user, loggedIn, ready, logout } = useAuth();
  const [pick, setPick] = useState(false);
  useEffect(() => {
    if (!ready || !loggedIn) return;
    let live = true;
    api.get('/api/creator/me', { auth: 'required' }).then((r) => live && setCr(r.creator || null)).catch(() => {});
    return () => {
      live = false;
    };
  }, [ready, loggedIn]);
  const crState = cr && (cr.status === 'approved' || cr.status === 'pending') ? cr.status : null;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h1 className="grad-text">{t('profile.title')}</h1>

      {!ready ? null : loggedIn ? (
        <div className="pf-card">
          <div className="pf-avatar">{String(user.email || '?').charAt(0).toUpperCase()}</div>
          <div className="pf-info">
            <b>{user.email}</b>
            <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => logout()}>
              {t('nav.logout')}
            </button>
          </div>
        </div>
      ) : (
        <div className="pf-card pf-guest">
          <div className="pf-info">
            <b>{t('profile.loggedOutTitle')}</b>
            <span className="muted small">{t('profile.loggedOutSub')}</span>
          </div>
          <div className="row">
            <Link to="/login" className="btn btn-primary">
              {t('auth.login')}
            </Link>
            <Link to="/register" className="btn">
              {t('auth.register')}
            </Link>
          </div>
        </div>
      )}

      <section className="panel stack">
        <b>{t('profile.settings')}</b>
        <button type="button" className="btn row between" onClick={() => setPick(true)}>
          <span>
            {t('nav.language')}: {LANG_NAMES[lang]}
          </span>
          <span className="muted">{countryKey ? t('market.countries.' + countryKey) : t('nav.country')}</span>
        </button>
        <InstallButton />
        <PushToggle />
      </section>

      <Link to="/creator" className="pf-card" style={{ color: 'inherit' }}>
        <div className="pf-info">
          <b>{t(crState === 'approved' ? 'creator.ctaCenter' : crState === 'pending' ? 'creator.ctaPending' : 'creator.cta')}</b>
          <span className="muted small">{t(crState === 'approved' ? 'creator.ctaCenterSub' : crState === 'pending' ? 'creator.ctaPendingSub' : 'creator.ctaSub')}</span>
        </div>
        {CH}
      </Link>

      <div className="link-list">
        <Link to="/orders" className="link-row">
          <span className="grow">{t('nav.orders')}</span>
          {CH}
        </Link>
        <Link to="/support" className="link-row">
          <span className="grow">{t('nav.support')}</span>
          {CH}
        </Link>
      </div>

      <section className="stack">
        <b>{t('profile.help')}</b>
        <div className="link-list">
          {INFO.map(([to, label]) => (
            <Link key={to} to={to} className="link-row">
              <span className="grow">{t(label)}</span>
              {CH}
            </Link>
          ))}
        </div>
      </section>

      <LanguagePicker open={pick} onClose={() => setPick(false)} />
    </div>
  );
                                   }
