// FILE: CreatorProduct.jsx
// PATH: client/src/pages/CreatorProduct.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের প্রোডাক্ট বানানো ও বদলানো (/creator/products/new এবং /creator/products/:id)।
// ধরন (মাঙ্গা/ই-বুক) ও লেখার ভাষা প্রথমবারেই ঠিক হয়, পরে বদলায় না। কভার আপলোড, নাম/বিবরণ, টাকা ও ডলারের দাম (ক্রিয়েটর নিজে ঠিক করে)।
// দামের নিচে দেখায় সে প্রতি বিক্রিতে কত পাবে (৭০%)। শেষে চেকলিস্ট মিললে "যাচাইয়ের জন্য জমা দিন"। অধ্যায়/পেজ আপলোড পরের ব্যাচে (M3c) এই পেজে যোগ হবে।
// নির্মাতা (লেখক/আর্টিস্ট/প্রকাশক), জেনার (সর্বোচ্চ ৩), ট্যাগ, কনটেন্ট রেটিং, প্রকাশের অবস্থা, কপিরাইট ঘোষণা (না দিলে জমা যায় না), প্রিভিউ।
// অটো-সেভ: শুধু "খসড়া/বাতিল" অবস্থার প্রোডাক্টে (লেখা থামার ৪ সেকেন্ড পর)। অনুমোদিত/যাচাইয়ে থাকা প্রোডাক্টে নিজে নিজে সেভ হয় না — সেভ করলে সেটা দোকান থেকে সরে যায়।
// অনুমোদিত প্রোডাক্ট বদলালে আবার যাচাইয়ে যায় — এটা পেজে সতর্কতা হিসেবে দেখানো হয়।

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n, LANGS, LANG_NAMES } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { toast } from '../components/Toast.jsx';
import { uploadCreatorImage } from '../utils/image.js';
import ChapterManager from '../components/ChapterManager.jsx';
import '../styles/shop.css';
import '../styles/account.css';
import '../styles/creator.css';

const COLOR = { draft: 'var(--text-3)', review: 'var(--warn)', approved: 'var(--ok)', rejected: 'var(--danger)' };
const MIN_USD = 3;
const GENRES = {
  manga: ['action', 'adventure', 'romance', 'fantasy', 'comedy', 'drama', 'horror', 'mystery', 'scifi', 'sports', 'slice_of_life', 'historical'],
  ebook: ['business', 'self_dev', 'education', 'tech', 'health', 'religion', 'fiction', 'nonfiction', 'kids', 'romance', 'fantasy', 'mystery', 'scifi', 'historical'],
};
const EMPTY = { type: 'manga', sourceLang: 'en', title: '', headline: '', description: '', bullets: '', priceBDT: '', priceUSD: '', coverUrl: '', author: '', artist: '', publisher: '', genres: [], tags: '', contentRating: 'all', publicationStatus: 'ongoing', rights: false };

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
  const { t, fmtMoney, errMsg } = useI18n();
  const { ready, loggedIn } = useAuth();
  const fileRef = useRef(null);

  const [loading, setLoading] = useState(!isNew);
  const [loadErr, setLoadErr] = useState(null);
  const [me, setMe] = useState(null); // ক্রিয়েটরের প্রোফাইল (মূল ভাষার ডিফল্টের জন্য)
  const [prod, setProd] = useState(null); // সার্ভারের সর্বশেষ কপি
  const [f, setF] = useState(EMPTY);
  const lastSaved = useRef('');
  const saveRef = useRef(null);
  const [savedAt, setSavedAt] = useState(null);
  const [preview, setPreview] = useState(false);
  const [coverState, setCoverState] = useState('idle'); // idle | uploading | failed
  const [coverErr, setCoverErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [touched, setTouched] = useState(false);

  const fill = useCallback((p) => {
    setProd(p);
    const next = {
      type: p.type,
      sourceLang: p.sourceLang,
      title: p.text.title || '',
      headline: p.text.headline || '',
      description: p.text.description || '',
      bullets: (p.text.bullets || []).join('\n'),
      priceBDT: p.priceBDT == null ? '' : String(p.priceBDT),
      priceUSD: p.priceUSD == null ? '' : String(p.priceUSD),
      coverUrl: p.coverUrl || '',
      author: p.meta.author,
      artist: p.meta.artist,
      publisher: p.meta.publisher,
      genres: p.meta.genres || [],
      tags: (p.meta.tags || []).join(', '),
      contentRating: p.meta.contentRating,
      publicationStatus: p.meta.publicationStatus,
      rights: !!p.meta.rights,
    };
    lastSaved.current = JSON.stringify(next);
    setF(next);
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

  // অটো-সেভ (শুধু খসড়া/বাতিল অবস্থায়, লেখা থামার ৪ সেকেন্ড পর)
  useEffect(() => {
    if (isNew || !prod || !(prod.approval === 'draft' || prod.approval === 'rejected')) return undefined;
    if (JSON.stringify(f) === lastSaved.current) return undefined;
    const tm = setTimeout(() => saveRef.current && saveRef.current({ quiet: true, auto: true }), 4000);
    return () => clearTimeout(tm);
  }, [f, prod, isNew]);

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
    ['genre', f.genres.length > 0],
    ['rights', f.rights],
  ];
  const canSubmit = !isNew && checks.every(([, ok]) => ok) && approval !== 'review' && approval !== 'approved';

  const textBody = () => ({
    title: f.title.trim(),
    headline: f.headline.trim(),
    description: f.description.trim(),
    bullets: f.bullets.split('\n').map((s) => s.trim()).filter(Boolean),
  });

  const metaBody = () => ({
    author: f.author.trim(),
    artist: f.artist.trim(),
    publisher: f.publisher.trim(),
    genres: f.genres,
    tags: f.tags.split(',').map((x) => x.trim()).filter(Boolean),
    contentRating: f.contentRating,
    publicationStatus: f.publicationStatus,
    rights: f.rights,
  });
  const toggleGenre = (g) =>
    setF((x) => ({ ...x, genres: x.genres.includes(g) ? x.genres.filter((y) => y !== g) : x.genres.length >= 3 ? x.genres : [...x.genres, g] }));

  async function pickCover(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setCoverState('uploading');
    try {
      const r = await uploadCreatorImage(file, { max: 900, quality: 0.85 });
      setF((x) => ({ ...x, coverUrl: r.url }));
      setCoverState('idle');
    } catch (ex) {
      setCoverErr(errMsg(ex));
      setCoverState('failed');
    }
  }

  // সেভ (নতুন হলে বানায়, থাকলে বদলায়). সফল হলে সর্বশেষ প্রোডাক্ট ফেরত দেয়
  async function save({ quiet = false, auto = false } = {}) {
    if (!auto) setTouched(true);
    if (!auto) setErr('');
    if (!titleOk || !bdtOk || !usdOk) return null;
    if (!auto) setBusy(true);
    const snapshot = JSON.stringify(f);
    try {
      if (isNew) {
        const r = await api.post('/api/creator/products', { type: f.type, sourceLang: f.sourceLang, text: textBody() }, { auth: 'required' });
        // নতুন প্রোডাক্টে বাকি তথ্য (কভার/দাম) সাথে সাথে জমা
        const r2 = await api.put(
          '/api/creator/products/' + r.id,
          { coverUrl: f.coverUrl, priceBDT: f.priceBDT === '' ? null : bdtVal, priceUSD: f.priceUSD === '' ? null : usdVal, text: textBody(), meta: metaBody() },
          { auth: 'required' }
        );
        if (!quiet) toast(t('creator.prod.saved'), 'ok');
        nav('/creator/products/' + r.id, { replace: true });
        return r2.product;
      }
      const r = await api.put(
        '/api/creator/products/' + id,
        { coverUrl: f.coverUrl, priceBDT: f.priceBDT === '' ? null : bdtVal, priceUSD: f.priceUSD === '' ? null : usdVal, text: textBody(), meta: metaBody() },
        { auth: 'required' }
      );
      if (auto) {
        // লিখতে থাকা অবস্থায় ফর্ম বদলাই না (কার্সর লাফাবে); শুধু সর্বশেষ সেভের চিহ্ন রাখি
        setProd(r.product);
        lastSaved.current = snapshot;
        setSavedAt(Date.now());
        return r.product;
      }
      fill(r.product);
      setSavedAt(Date.now());
      if (!quiet) toast(t('creator.prod.saved'), 'ok');
      return r.product;
    } catch (ex) {
      if (!auto) setErr(errMsg(ex));
      return null;
    } finally {
      if (!auto) setBusy(false);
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

  saveRef.current = save;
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
      {approval === 'rejected' && prod && (prod.rejectCode || prod.rejectReason) && (
        <div className="alert danger small">
          {t('creator.reason')}: {prod.rejectCode ? t('creator.reject.' + prod.rejectCode) : ''}
          {prod.rejectCode && prod.rejectReason ? ' — ' : ''}
          {prod.rejectReason}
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
            {coverState === 'failed' && <span className="error-text">{coverErr || t('errors.codes.upload_failed')}</span>}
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
        <b className="step-head">{t('creator.prod.meta.title')}</b>
        <div className="field">
          <label htmlFor="mau">{t('creator.prod.meta.author')}</label>
          <input id="mau" className="input" value={f.author} onChange={set('author')} maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="mar">
            {t(f.type === 'manga' ? 'creator.prod.meta.artist' : 'creator.prod.meta.coAuthor')} ({t('common.optional')})
          </label>
          <input id="mar" className="input" value={f.artist} onChange={set('artist')} maxLength={80} />
          {f.type === 'manga' && <span className="hint">{t('creator.prod.meta.artistHint')}</span>}
        </div>
        <div className="field">
          <label htmlFor="mpu">
            {t('creator.prod.meta.publisher')} ({t('common.optional')})
          </label>
          <input id="mpu" className="input" value={f.publisher} onChange={set('publisher')} maxLength={80} />
        </div>
        <div className="field">
          <label>{t('creator.prod.meta.genres')}</label>
          <div className="chips">
            {GENRES[f.type].map((g) => (
              <button key={g} type="button" className={'chip' + (f.genres.includes(g) ? ' active' : '')} onClick={() => toggleGenre(g)} aria-pressed={f.genres.includes(g)}>
                {t('creator.genre.' + g)}
              </button>
            ))}
          </div>
          <span className="hint">{t('creator.prod.meta.genresHint')}</span>
        </div>
        <div className="field">
          <label htmlFor="mtg">
            {t('creator.prod.meta.tags')} ({t('common.optional')})
          </label>
          <input id="mtg" className="input" value={f.tags} onChange={set('tags')} maxLength={200} placeholder="magic, school, dragon" />
          <span className="hint">{t('creator.prod.meta.tagsHint')}</span>
        </div>
        <div className="field">
          <label>{t('creator.prod.meta.rating')}</label>
          <div className="type-pick">
            {['all', 'teen', 'mature'].map((r) => (
              <button key={r} type="button" className={f.contentRating === r ? 'on' : ''} onClick={() => setF((x) => ({ ...x, contentRating: r }))} aria-pressed={f.contentRating === r}>
                <span>{t('creator.prod.meta.rating_' + r)}</span>
              </button>
            ))}
          </div>
        </div>
        {f.type === 'manga' && (
          <div className="field">
            <label>{t('creator.prod.meta.pubStatus')}</label>
            <div className="type-pick">
              {['ongoing', 'completed'].map((r) => (
                <button key={r} type="button" className={f.publicationStatus === r ? 'on' : ''} onClick={() => setF((x) => ({ ...x, publicationStatus: r }))} aria-pressed={f.publicationStatus === r}>
                  <span>{t('creator.prod.meta.pub_' + r)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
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

      <section className="panel stack">
        <b className="step-head">{t('creator.prod.meta.rightsTitle')}</b>
        <span className="small">{t('creator.prod.meta.rightsText')}</span>
        <label className="row" style={{ gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.rights} onChange={(e) => setF((x) => ({ ...x, rights: e.target.checked }))} style={{ width: 22, height: 22, marginTop: 2, flex: 'none' }} />
          <span className="small">{t('creator.prod.meta.rightsCheck')}</span>
        </label>
      </section>

      {!isNew && prod && <ChapterManager product={prod} onChanged={setProd} />}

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

      {preview && (
        <section className="panel stack prev">
          <div className="row between">
            <b className="step-head">{t('creator.prod.meta.preview')}</b>
            <button type="button" className="btn btn-sm" onClick={() => setPreview(false)}>
              {t('creator.prod.meta.previewClose')}
            </button>
          </div>
          <div className="prev-body">
            <div className="prev-cover">{f.coverUrl ? <img src={f.coverUrl} alt="" /> : <span>{t('creator.prod.noCover')}</span>}</div>
            <div className="stack" style={{ gap: 6, minWidth: 0 }}>
              <b style={{ fontSize: 18, overflowWrap: 'anywhere' }}>{f.title || '—'}</b>
              {f.headline && <span className="muted">{f.headline}</span>}
              <span className="small">
                {[f.author, f.artist, f.publisher].filter(Boolean).join(' · ')}
                {me ? ` · ${me.penName}` : ''}
              </span>
              <div className="chips">
                {f.genres.map((g) => (
                  <span key={g} className="chip">
                    {t('creator.genre.' + g)}
                  </span>
                ))}
                <span className="chip">{t('creator.prod.meta.rating_' + f.contentRating)}</span>
              </div>
              <b>
                {[bdtVal !== null && bdtOk ? fmtMoney(bdtVal, 'BDT') : null, usdVal !== null && usdOk ? fmtMoney(usdVal, 'USD') : null].filter(Boolean).join(' / ') || '—'}
              </b>
            </div>
          </div>
          {f.description && <p className="small" style={{ whiteSpace: 'pre-wrap', margin: 0, overflowWrap: 'anywhere' }}>{f.description}</p>}
          <span className="hint">{t('creator.prod.meta.previewNote')}</span>
        </section>
      )}

      {err && <div className="alert danger small">{err}</div>}

      {savedAt && (prod ? prod.approval === 'draft' || prod.approval === 'rejected' : false) && (
        <span className="hint">{t('creator.prod.meta.autosaved', { time: new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(savedAt)) })}</span>
      )}
      <div className="cr-save">
        <button type="button" className="btn btn-lg" onClick={() => setPreview((v) => !v)}>
          {t('creator.prod.meta.preview')}
        </button>
        <button type="button" className="btn btn-lg" disabled={busy || coverState === 'uploading'} onClick={() => save()}>
          {busy ? t('common.loading') : t('creator.prod.save')}
        </button>
        {!isNew && (
          <button type="button" className="btn btn-primary btn-lg" disabled={busy || !canSubmit || coverState === 'uploading'} onClick={submit}>
            {t('creator.prod.submit')}
          </button>
        )}
      </div>
      {!isNew && (
        <button
          type="button"
          className="btn btn-danger btn-sm"
          style={{ alignSelf: 'flex-start' }}
          disabled={busy}
          onClick={async () => {
            if (!window.confirm(t('creator.prod.deleteConfirm'))) return;
            try {
              await api.del('/api/creator/products/' + id, { auth: 'required' });
              nav('/creator/products', { replace: true });
            } catch (ex) {
              setErr(errMsg(ex));
            }
          }}
        >
          {t('creator.prod.delete')}
        </button>
      )}
      {isNew && <span className="hint">{t('creator.prod.afterCreate')}</span>}
    </div>
  );
    }
