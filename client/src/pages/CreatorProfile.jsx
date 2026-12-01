// FILE: CreatorProfile.jsx
// PATH: client/src/pages/CreatorProfile.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের পাবলিক প্রোফাইল (/creator/<username>), লগইন ছাড়াই দেখা যায়: ব্যানার, ছবি, নাম + ভেরিফাইড ব্যাজ, বায়ো, দেশ, লেখার ভাষা,
// সোশ্যাল লিংক ও তার সব অনুমোদিত মাঙ্গা/ই-বুক। পেআউট বা আয়ের কোনো তথ্য এখানে আসে না।

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n, LANG_NAMES } from '../i18n/index.js';
import { useMarket } from '../context/MarketContext.jsx';
import { countryName } from '../utils/countries.js';
import ProductGrid from '../components/ProductGrid.jsx';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import ShareButton from '../components/ShareButton.jsx';
import '../styles/shop.css';
import '../styles/creator.css';

const SOCIAL = [
  ['website', '🌐'],
  ['instagram', '📷'],
  ['x', '✕'],
  ['youtube', '▶'],
];

export default function CreatorProfile() {
  const { username } = useParams();
  const { t, lang, errMsg } = useI18n();
  const { market, country } = useMarket();
  const [st, setSt] = useState({ loading: true });

  useEffect(() => {
    let live = true;
    setSt({ loading: true });
    api
      .get('/api/creators/' + encodeURIComponent(username))
      .then((r) => live && setSt({ data: r }))
      .catch((e) => live && setSt({ err: e }));
    return () => {
      live = false;
    };
  }, [username, lang, market, country]);

  if (st.loading) {
    return (
      <div className="page-loading">
        <div className="spinner" />
      </div>
    );
  }
  if (st.err) {
    return (
      <div className="empty">
        <b>{st.err.status === 404 ? t('creator.pub.notFound') : errMsg(st.err)}</b>
        <Link to="/" className="btn btn-primary">
          {t('nav.home')}
        </Link>
      </div>
    );
  }

  const { creator: c, items } = st.data;
  const links = SOCIAL.filter(([k]) => c.social && c.social[k]);
  const initial = (c.penName || '?').trim().charAt(0).toUpperCase();
  const url = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="cprof">
      <div className="cprof-banner" style={c.banner ? { backgroundImage: `url(${c.banner})` } : undefined} />
      <div className="cprof-head">
        <div className="cprof-av">{c.avatar ? <img src={c.avatar} alt="" /> : <span>{initial}</span>}</div>
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <h1 className="cprof-name">
            <span>{c.penName}</span>
            {c.verified && <VerifiedBadge size={22} />}
          </h1>
          <span className="muted small">@{c.username}</span>
          <span className="muted small">
            {countryName(c.country, lang)} · {t('creator.pub.writesIn', { lang: LANG_NAMES[c.contentLang] || c.contentLang })}
          </span>
        </div>
      </div>

      {c.bio && <p className="cprof-bio">{c.bio}</p>}
      <div className="row wrap" style={{ gap: 8 }}>
        {links.map(([k, ic]) => (
          <a key={k} className="btn btn-sm" href={c.social[k]} target="_blank" rel="noopener noreferrer nofollow">
            {ic} {t('creator.social.' + k)}
          </a>
        ))}
        <ShareButton url={url} title={c.penName} text={c.bio} className="btn-sm" />
      </div>

      <h2 className="cprof-h2">{t('creator.pub.works', { n: items.length })}</h2>
      <ProductGrid items={items} loading={false} hasMore={false} started emptyText={t('creator.pub.noWorks')} showEnd={false} />
    </div>
  );
}
