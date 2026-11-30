// FILE: CreatorProduct.jsx
// PATH: client/src/pages/CreatorProduct.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের প্রোডাক্ট বানানো ও বদলানো (/creator/products/new এবং /creator/products/:id)।
// ধরন (মাঙ্গা/ই-বুক) ও লেখার ভাষা প্রথমবারেই ঠিক হয়, পরে বদলায় না। কভার আপলোড, নাম/বিবরণ, টাকা ও ডলারের দাম (ক্রিয়েটর নিজে ঠিক করে)।
// দামের নিচে দেখায় সে প্রতি বিক্রিতে কত পাবে (৭০%)। শেষে চেকলিস্ট মিললে "যাচাইয়ের জন্য জমা দিন"। অধ্যায়/পেজ আপলোড পরের ব্যাচে (M3c) এই পেজে যোগ হবে।
// অনুমোদিত প্রোডাক্ট বদলালে আবার যাচাইয়ে যায় — এটা পেজে সতর্কতা হিসেবে দেখানো হয়।

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n, LANGS, LANG_NAMES } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { toast } from '../components/Toast.jsx';
import { uploadCreatorImage } from '../utils/image.js';
import '../styles/shop.css';
import '../styles/account.css';
import '../styles/creator.css';

const COLOR = { draft: 'var(--text-3)', review: 'var(--warn)', approved: 'var(--ok)', rejected: 'var(--danger)' };
const MIN_USD = 3;

// ক্রিয়েটরের অংশ (৭০%) — সার্ভারের মতোই: ছোট এককে পূর্ণসংখ্যা, নিচের দিকে গোল
const earn = (price) => {
  const n = Number(price);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor((Math.round(n * 100) * 70) / 100) / 100;
};

export default function CreatorProduct() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const { t, lang, fmtMoney, errMsg, fmtNumber } = useI18n();
  const { ready, loggedIn } = useAuth();
  const fileRef = useRef(null);

  const [loading, setLoading] = useState(!isNew);
  const [loadErr, setLoadErr] = useState(null);
  const [me, setMe] = useState(null); // ক্রিয়েটরের প্রোফাইল (মূল ভাষার ডিফল্টের জন্য)
  const [prod, setProd] = useState(null); // সার্ভারের সর্বশেষ কপি
  const [f, setF] = useState({ type: 'manga', sourceLang: 'en', title: '', headline: '', description: '', bullets: '', priceBDT: '', priceUSD: '', coverUrl: '' });
  const [coverState, setCoverState] = useState('idle'); // idle | uploading | failed
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [touched, setTouched] = useState(false);

  const fill = useCallback((p) => {
    setProd(p);
    setF({
      type: p.type,
      sourceLang: p.sourceLang,
      title: p.text.title || '',
      headline: p.text.headline || '',
      description: p.text.description || '',
      bullets: (p.text.bullets || []).join('\n'),
      priceBDT: p.priceBDT == null ? '' : String(p.priceBDT),
      priceUSD: p.priceUSD == null ? '' : String(p.priceUSD),
      coverUrl: p.coverUrl || '',
    });
  }, []);

  useEffect(() => {
    if (!ready || !loggedIn) return;
    let live = true;
    api
      .get('/api/creator/me', { auth: 'required' })
      .then((r) => {
        if (!live) return;
        setMe(r.creator);
        if (isNew && r.creator) setF((x) => ({ ...x, sourceLang: r.creator.contentLang }));
      })
      .catch(() => {});
    if (!isNew) {
      setLoading(true);
      api
        .get('/api/creator/products/' + id, { auth: 'required' })
        .then((r) => live && (fill(r.product), setLoading(false)))
        .catch((e) => live && (setLoadErr(e), setLoading(false)));
    }
    return () => {
      live = false;
    };
  }, [ready, loggedIn, id, isNew, fill]);

  if (!ready) return null;
  if (!loggedIn) {
    return (
      <div className="cr">
        <Link to="/login?next=/creator/products" className="btn btn-primary btn-lg">
          {t('auth.login')}
        </Link>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="page-loading">
        <div className="spinner" />
      </div>
    );
  }
  if (loadErr) {
    return (
      <div className="empty">
        <span>{errMsg(loadErr)}</span>
        <Link to="/creator/products" className="btn">
          {t('common.back')}
        </Link>
      </div>
    );
  }

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const approval = prod ? prod.approval : 'draft';
  const titleOk = f.title.trim().length >= 2;
  const bdtVal = f.priceBDT === '' ? null : Number(f.priceBDT);
  const usdVal = f.priceUSD === '' ? null : Number(f.priceUSD);
  const bdtOk = bdtVal === null || (Number.isInteger(bdtVal) && bdtVal >= 1 && bdtVal <= 100000);
  const usdOk = usdVal === null || (Number.isFinite(usdVal) && usdVal >= MIN_USD && usdVal <= 1000 && Math.abs(Math.round(usdVal * 100) / 100 - usdVal) < 1e-9);
  const hasPrice = bdtVal !== null || usdVal !== null;
  const chapters = prod ? prod.chapterCount : 0;
  const checks = [
    ['title', titleOk],
    ['cover', !!f.coverUrl],
    ['price', hasPrice && bdtOk && usdOk],
    ['chapters', chapters > 0],
  ];
  const canSubmit = !isNew && checks.every(([, ok]) => ok) && approval !== 'review' && approval !== 'approved';

  const textBody = () => ({
    title: f.title.trim(),
    headline: f.headline.trim(),
    description: f.description.trim(),
    bullets: f.bullets.split('\n').map((s) => s.trim()).filter(Boolean),
  });

  async function pickCover(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setCoverState('uploading');
    try {
      const r = await uploadCreatorImage(file, { max: 900, quality: 0.85 });
      setF((x) => ({ ...x, coverUrl: r.url }));
      setCoverState('idle');
    } catch {
      setCoverState('failed');
    }
  }

  // সেভ (নতুন হলে বানায়, থাকলে বদলায়). সফল হলে সর্বশেষ প্রোডাক্ট ফেরত দেয়
  async function save({ quiet = false } = {}) {
    setTouched(true);
    setErr('');
    if (!titleOk || !bdtOk || !usdOk) return null;
    setBusy(true);
    try {
      if (isNew) {
        const r = await api.post('/api/creator/products', { type: f.type, sourceLang: f.sourceLang, text: textBody() }, { auth: 'required' });
        // নতুন প্রোডাক্টে বাকি তথ্য (কভার/দাম) সাথে সাথে জমা
        const r2 = await api.put(
          '/api/creator/products/' + r.id,
          { coverUrl: f.coverUrl, priceBDT: f.priceBDT === '' ? null : bdtVal, priceUSD: f.priceUSD === '' ? null : usdVal, text: textBody() },
          { auth: 'required' }
        );
        if (!quiet) toast(t('creator.prod.saved'), 'ok');
        nav('/creator/products/' + r.id, { replace: true });
        return r2.product;
      }
      const r = await api.put(
        '/api/creator/products/' + id,
        { coverUrl: f.coverUrl, priceBDT: f.priceBDT === '' ? null : bdtVal, priceUSD: f.priceUSD === '' ? null : usdVal, text: textBody() },
        { auth: 'required' }
      );
      fill(r.product);
      if (!quiet) toast(t('creator.prod.saved'), 'ok');
      return r.product;
    } catch (ex) {
      setErr(errMsg(ex));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    const p = await save({ quiet: true });
    if (!p) return;
    setBusy(true);
    try {
      await api.post('/api/creator/products/' + p.id + '/submit', {}, { auth: 'required' });
      toast(t('creator.prod.submitted'), 'ok');
      const r = await api.get('/api/creator/products/' + p.id, { auth: 'required' });
      fill(r.product);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  }

  const eb = earn(bdtVal);
  const eu = earn(usdVal);
  const locked = !isNew;

  return (
    <div className="cr">
      <div className="cr-head">
        <h1 className="grad-text">{t(isNew ? 'creator.prod.newTitle' : 'creator.prod.editTitle')}</h1>
        {!isNew && (
          <span className="ord-st" style={{ '--c': COLOR[approval] }}>
            {t('creator.prod.status.' + approval)}
          </span>
        )}
      </div>
      <Link to="/creator/products" className="small">
        ← {t('creator.prod.myProducts')}
      </Link>

      {!isNew && <div className="alert small">{t('creator.prod.statusHelp.' + approval)}</div>}
      {approval === 'rejected' && prod && prod.rejectReason && (
        <div className="alert danger small">
          {t('creator.reason')}: {prod.rejectReason}
        </div>
      )}
      {approval === 'approved' && <div className="alert warn small">{t('creator.prod.liveWarn')}</div>}

      <section className="panel stack">
        <b className="step-head">{t('creator.prod.type')}</b>
        <div className="type-pick">
          {['manga', 'ebook'].map((ty) => (
            <button key={ty} type="button" className={f.type === ty ? 'on' : ''} disabled={locked} onClick={() => setF((x) => ({ ...x, type: ty }))} aria-pressed={f.type === ty}>
              <span>{t('card.type.' + ty)}</span>
            </button>
          ))}
        </div>
        {locked && <span className="hint">{t('creator.prod.typeLocked')}</span>}
        <div className="field">
          <label htmlFor="sl">{t('creator.prod.srcLang')}</label>
          <select id="sl" className="select" value={f.sourceLang} onChange={set('sourceLang')} disabled={locked}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {LANG_NAMES[l]}
              </option>
            ))}
          </select>
          <span className="hint">{t('creator.prod.srcLangHint')}</span>
        </div>
      </section>

      <section className="panel stack">
        <b className="step-head">{t('creator.prod.cover')}</b>
        <div className="cover-up">
          <div className="cover-box">{f.coverUrl ? <img src={f.coverUrl} alt="" /> : t('creator.prod.noCover')}</div>
          <div className="stack" style={{ gap: 8 }}>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickCover} />
            <button type="button" className="btn" disabled={coverState === 'uploading'} onClick={() => fileRef.current && fileRef.current.click()}>
              {coverState === 'uploading' ? t('creator.prod.uploading') : t(f.coverUrl ? 'creator.prod.changeCover' : 'creator.prod.uploadCover')}
            </button>
            <span className="hint">{t('creator.prod.coverHint')}</span>
            {coverState === 'failed' && <span className="error-text">{t('errors.codes.upload_failed')}</span>}
          </div>
        </div>
      </section>

      <section className="panel stack">
        <b className="step-head">{t('creator.prod.details')}</b>
        <div className="field">
          <label htmlFor="pt">{t('creator.prod.title')}</label>
          <input id="pt" className="input" value={f.title} onChange={set('title')} maxLength={200} />
          {touched && !titleOk && <span className="error-text">{t('errors.codes.title_required')}</span>}
        </div>
        <div className="field">
          <label htmlFor="ph">
            {t('creator.prod.headline')} ({t('common.optional')})
          </label>
          <input id="ph" className="input" value={f.headline} onChange={set('headline')} maxLength={300} />
          <span className="hint">{t('creator.prod.headlineHint')}</span>
        </div>
        <div className="field">
          <label htmlFor="pd">{t('creator.prod.description')}</label>
          <textarea id="pd" className="textarea" rows={6} value={f.description} onChange={set('description')} maxLength={10000} />
        </div>
        <div className="field">
          <label htmlFor="pb">
            {t('creator.prod.bullets')} ({t('common.optional')})
          </label>
          <textarea id="pb" className="textarea" rows={4} value={f.bullets} onChange={set('bullets')} />
          <span className="hint">{t('creator.prod.bulletsHint')}</span>
        </div>
      </section>

      <section className="panel stack">
        <b className="step-head">{t('creator.prod.price')}</b>
        <span className="hint">{t('creator.prod.priceHint')}</span>
        <div className="price-grid">
          <div className="field">
            <label htmlFor="pbdt">{t('creator.prod.priceBDT')}</label>
            <input id="pbdt" className="input" inputMode="numeric" value={f.priceBDT} onChange={set('priceBDT')} placeholder="৳" />
            <span className="hint">{t('creator.prod.priceBDTHint')}</span>
            {!bdtOk && <span className="error-text">{t('errors.codes.price_bdt_invalid')}</span>}
            {eb !== null && bdtOk && <span className="earn">{t('creator.prod.youEarn', { amount: fmtMoney(eb, 'BDT') })}</span>}
          </div>
          <div className="field">
            <label htmlFor="pusd">{t('creator.prod.priceUSD')}</label>
            <input id="pusd" className="input" inputMode="decimal" value={f.priceUSD} onChange={set('priceUSD')} placeholder="$" />
            <span className="hint">{t('creator.prod.priceUSDHint')}</span>
            {!usdOk && <span className="error-text">{t('errors.codes.price_usd_invalid')}</span>}
            {eu !== null && usdOk && <span className="earn">{t('creator.prod.youEarn', { amount: fmtMoney(eu, 'USD') })}</span>}
          </div>
        </div>
      </section>

      {!isNew && (
        <section className="panel stack">
          <b className="step-head">{t('creator.prod.chaptersTitle')}</b>
          {prod && prod.chapters.length === 0 && <span className="muted small">{t('creator.prod.noChapters')}</span>}
          {prod &&
            prod.chapters.map((c) => (
              <div key={c.id} className="row between small">
                <span>
                  {fmtNumber(c.number)}. {c.title || '—'}
                </span>
                <span className="muted">{t('creator.prod.pagesN', { n: fmtNumber(c.pageCount) })}</span>
              </div>
            ))}
        </section>
      )}

      {!isNew && (
        <section className="panel stack">
          <b className="step-head">{t('creator.prod.checklist')}</b>
          <ul className="check">
            {checks.map(([k, ok]) => (
              <li key={k} className={ok ? 'ok' : ''}>
                {t('creator.prod.check.' + k)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {err && <div className="alert danger small">{err}</div>}

      <div className="cr-save">
        <button type="button" className="btn btn-lg" disabled={busy || coverState === 'uploading'} onClick={() => save()}>
          {busy ? t('common.loading') : t('creator.prod.save')}
        </button>
        {!isNew && (
          <button type="button" className="btn btn-primary btn-lg" disabled={busy || !canSubmit || coverState === 'uploading'} onClick={submit}>
            {t('creator.prod.submit')}
          </button>
        )}
      </div>
      {isNew && <span className="hint">{t('creator.prod.afterCreate')}</span>}
    </div>
  );
  }
