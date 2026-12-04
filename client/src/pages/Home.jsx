// FILE: Home.jsx
// PATH: client/src/pages/Home.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: হোম পেজ: ঘোষণা, স্বয়ংক্রিয় ব্যানার ক্যারোসেল (ডট সহ), কাচের হিরো (শিরোনাম + মাঙ্গা/ই-বুক টাইল), ইনস্টল বাটন,
// এবং প্রোডাক্টের সারি: বাছাই করা, নতুন, জনপ্রিয়, অফারে। স্টাইল: styles/home.css

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { catalog } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { useMarket } from '../context/MarketContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import InstallButton from '../components/InstallButton.jsx';
import { SkeletonGrid } from '../components/Skeleton.jsx';
import '../styles/home.css';

const SECTIONS = [
  ['featured', 'home.featured'],
  ['new', 'home.new'],
  ['trending', 'home.trending'],
  ['sale', 'home.sale'],
];

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };

// হোমের খোঁজা: লিখে মাঙ্গা বা ই-বুক বেছে খুঁজুন (শপ পেজ খুলে সেখানে ফলাফল দেখায়)
function HomeSearch() {
  const { t } = useI18n();
  const nav = useNavigate();
  const [text, setText] = useState('');
  const [type, setType] = useState('manga');
  const go = (e) => {
    e.preventDefault();
    nav(`/${type}` + (text.trim() ? '?q=' + encodeURIComponent(text.trim()) : ''));
  };
  return (
    <form className="home-search" onSubmit={go} role="search">
      <svg width="18" height="18" viewBox="0 0 24 24" {...S} aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input className="input" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('common.searchPlaceholder')} aria-label={t('common.search')} enterKeyHint="search" />
      <select className="select" value={type} onChange={(e) => setType(e.target.value)} aria-label={t('home.searchIn')}>
        <option value="manga">{t('nav.manga')}</option>
        <option value="ebook">{t('nav.ebook')}</option>
      </select>
      <button type="submit" className="btn btn-primary btn-sm">
        {t('common.search')}
      </button>
    </form>
  );
}

function Arrow() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...S} aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function BannerLink({ to, children }) {
  if (!to) return <div className="banner-in">{children}</div>;
  if (/^https?:\/\//i.test(to)) {
    return (
      <a href={to} className="banner-in" target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link to={to} className="banner-in">
      {children}
    </Link>
  );
}

// ব্যানার: স্লাইড, নিচে ডট, ৫.৫ সেকেন্ডে নিজে পাল্টায় (আঙুল/মাউস রাখলে থামে; "Reduce motion" থাকলে নিজে পাল্টায় না)
function Banners({ banners }) {
  const ref = useRef(null);
  const hold = useRef(false);
  const [idx, setIdx] = useState(0);

  const go = useCallback((n) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
  }, []);

  const onScroll = () => {
    const el = ref.current;
    if (el && el.clientWidth) setIdx(Math.round(el.scrollLeft / el.clientWidth));
  };

  useEffect(() => {
    if (banners.length < 2) return undefined;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setInterval(() => {
      const el = ref.current;
      if (!el || hold.current || document.hidden || !el.clientWidth) return;
      go((Math.round(el.scrollLeft / el.clientWidth) + 1) % banners.length);
    }, 5500);
    return () => clearInterval(id);
  }, [banners.length, go]);

  const stop = () => {
    hold.current = true;
  };
  const resume = () => {
    hold.current = false;
  };

  return (
    <div className="banners">
      <div
        className="banner-track"
        ref={ref}
        onScroll={onScroll}
        onPointerDown={stop}
        onPointerUp={resume}
        onPointerCancel={resume}
        onMouseEnter={stop}
        onMouseLeave={resume}
      >
        {banners.map((b) => (
          <div key={b.id} className="banner-slide">
            <BannerLink to={b.link}>
              <img src={b.image} alt={b.title || ''} loading="lazy" decoding="async" />
              {(b.title || b.subtitle || b.cta) && (
                <div className="banner-cap">
                  {b.title && <b>{b.title}</b>}
                  {b.subtitle && <span className="sub">{b.subtitle}</span>}
                  {b.cta && <span className="banner-cta">{b.cta}</span>}
                </div>
              )}
            </BannerLink>
          </div>
        ))}
      </div>
      {banners.length > 1 && (
        <div className="banner-dots" aria-hidden="true">
          {banners.map((b, i) => (
            <i key={b.id} className={i === idx ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const { t, lang, errMsg } = useI18n();
  const { config, market, country } = useMarket();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [tick, setTick] = useState(0);

  // গতি: আগের বার দেখা তালিকা সঙ্গে সঙ্গে দেখায় (সার্ভার ঘুমিয়ে থাকলেও), পেছনে নতুনটা এনে বদলে দেয়
  useEffect(() => {
    let live = true;
    const key = `mb-home:${lang}:${market}:${country}`;
    setErr(null);
    try {
      const old = JSON.parse(localStorage.getItem(key) || 'null');
      setData(old && old.sections ? old.sections : null);
    } catch {
      setData(null);
    }
    catalog
      .home()
      .then((r) => {
        if (!live) return;
        setData(r.sections);
        try {
          localStorage.setItem(key, JSON.stringify({ sections: r.sections, at: Date.now() }));
        } catch {
          /* জায়গা না থাকলে বাদ */
        }
      })
      .catch((e) => live && setErr(e));
    return () => {
      live = false;
    };
  }, [lang, market, country, tick]);

  const banners = (config && config.banners) || [];
  const ann = config && config.announcement;
  const anyItems = data && SECTIONS.some(([k]) => (data[k] || []).length > 0);

  return (
    <div className="stack wide-page" style={{ gap: 22 }}>
      {ann && ann.text && (
        <div className="announce">
          <svg width="18" height="18" viewBox="0 0 24 24" {...S} aria-hidden="true">
            <path d="M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15 9a4 4 0 010 6M18 6a8 8 0 010 12" />
          </svg>
          {ann.link ? <a href={ann.link}>{ann.text}</a> : <span>{ann.text}</span>}
        </div>
      )}

      {banners.length > 0 && <Banners banners={banners} />}

      <section className="hero">
        <div className="hero-copy">
          <h1 className="grad-text">{t('home.heroTitle')}</h1>
          <p className="hero-sub">{t('home.heroSub')}</p>
          <HomeSearch />
        </div>
        <div className="hero-tiles">
          <Link to="/manga" className="tile manga">
            <span className="tile-ic">
              <svg width="24" height="24" viewBox="0 0 24 24" {...S} aria-hidden="true">
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <path d="M9 3v18M13 8h4M13 12h4" />
              </svg>
            </span>
            <span className="tile-go">
              {t('home.shopManga')}
              <Arrow />
            </span>
          </Link>
          <Link to="/ebook" className="tile ebook">
            <span className="tile-ic">
              <svg width="24" height="24" viewBox="0 0 24 24" {...S} aria-hidden="true">
                <path d="M4 4.5A2.5 2.5 0 016.5 2H20v17H6.5A2.5 2.5 0 004 21.5z" />
                <path d="M4 21.5V4.5M9 7h7" />
              </svg>
            </span>
            <span className="tile-go">
              {t('home.shopEbook')}
              <Arrow />
            </span>
          </Link>
        </div>
      </section>

      <InstallButton />

      {err && !data && (
        <div className="empty">
          <span>{errMsg(err)}</span>
          <button type="button" className="btn" onClick={() => setTick((n) => n + 1)}>
            {t('common.retry')}
          </button>
        </div>
      )}
      {!data && !err && <SkeletonGrid count={6} />}
      {data && !anyItems && <div className="empty">{t('home.empty')}</div>}

      {data &&
        SECTIONS.map(([key, label]) => {
          const list = data[key] || [];
          if (!list.length) return null;
          return (
            <section key={key} className="stack">
              <div className="section-head">
                <h2>{t(label)}</h2>
              </div>
              <div className="rail">
                {list.map((p) => (
                  <div key={p.id}>
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            </section>
          );
        })}
    </div>
  );
      }
