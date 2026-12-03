// FILE: Creator.jsx
// PATH: client/src/pages/Creator.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটর হওয়ার আবেদন + অবস্থা (/creator). লগইন না থাকলে লগইনের কথা বলে; আবেদন না থাকলে ফর্ম; অপেক্ষায় থাকলে স্ট্যাটাস;
// বাতিল হলে কারণ ও আবার আবেদন; অনুমোদিত হলে প্রোফাইল ও পেআউট তথ্য বদলের ফর্ম। সব দেশের জন্য: দেশ বাছলে পেআউট পদ্ধতি নিজে ঠিক হয়
// (বাংলাদেশ: bKash/Nagad/USDT, অন্য সব দেশ: USDT BEP20/ERC20)। ভাষা ৬টির যেকোনোটি। আয়ের ড্যাশবোর্ড আলাদা পেজে (/creator/dashboard), এখান থেকে লিঙ্ক।

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n, LANGS, LANG_NAMES } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMarket } from '../context/MarketContext.jsx';
import { toast } from '../components/Toast.jsx';
import { countryList } from '../utils/countries.js';
import { uploadCreatorImage } from '../utils/image.js';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import '../styles/shop.css';
import '../styles/account.css';

const NETWORK = { usdt_bep20: 'BEP20', usdt_erc20: 'ERC20' };
const STATUS_COLOR = { pending: 'var(--warn)', approved: 'var(--ok)', rejected: 'var(--danger)', suspended: 'var(--text-3)' };
const MIN = { BDT: 1300, USD: 10 };

const mobileOk = (v) => /^01[3-9]\d{8}$/.test(String(v || '').replace(/[\s\-()]/g, '').replace(/^\+?880/, '0'));
const walletOk = (v) => /^0x[a-fA-F0-9]{40}$/.test(String(v || '').trim());
const methodsFor = (country) => (country === 'BD' ? ['bkash', 'nagad', 'usdt_bep20', 'usdt_erc20'] : ['usdt_bep20', 'usdt_erc20']);

const c_username = (c) => !!(c && c.username);

function Form({ initial, isApply, onDone, canMedia = false }) {
  const { t, lang, fmtMoney, errMsg } = useI18n();
  const { country: detected } = useMarket();
  const countries = useMemo(() => countryList(lang), [lang]);
  const guess = detected && /^[A-Z]{2}$/.test(detected) && detected !== 'XX' ? detected : '';

  const [f, setF] = useState(() => ({
    penName: initial ? initial.penName : '',
    country: initial ? initial.country : guess,
    contentLang: initial ? initial.contentLang : LANGS.includes(lang) ? lang : 'en',
    bio: initial ? initial.bio : '',
    username: initial ? initial.username || '' : '',
    avatar: initial ? initial.avatar || '' : '',
    banner: initial ? initial.banner || '' : '',
    social: { website: '', instagram: '', x: '', youtube: '', ...(initial && initial.social ? initial.social : {}) },
    method: initial && initial.payout ? initial.payout.method : '',
    account: initial && initial.payout ? initial.payout.account : '',
    agree: false,
  }));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const allowed = f.country ? methodsFor(f.country) : [];
  const method = allowed.includes(f.method) ? f.method : allowed[0] || '';
  const isMobile = method === 'bkash' || method === 'nagad';
  const accOk = isMobile ? mobileOk(f.account) : walletOk(f.account);
  const nameOk = f.penName.trim().length >= 2;
  const userOk = /^[a-z0-9_]{3,20}$/.test(f.username.replace(/^@/, '').toLowerCase());
  const socialOk = ['website', 'instagram', 'x', 'youtube'].every((k) => !f.social[k] || /^https:\/\/\S{3,300}$/i.test(f.social[k].trim()));
  const [upBusy, setUpBusy] = useState('');
  const valid = nameOk && userOk && socialOk && !upBusy && f.country && method && accOk && (!isApply || f.agree);
  const cur = f.country === 'BD' ? 'BDT' : 'USD';

  async function submit(e) {
    e.preventDefault();
    setTouched(true);
    setErr('');
    if (!valid || busy) return;
    setBusy(true);
    try {
      const body = {
        penName: f.penName.trim(),
        country: f.country,
        contentLang: f.contentLang,
        bio: f.bio.trim(),
        username: f.username.replace(/^@/, '').trim().toLowerCase(),
        payout: { method, account: f.account.trim() },
      };
      if (canMedia) {
        body.avatar = f.avatar;
        body.banner = f.banner;
        body.social = Object.fromEntries(Object.entries(f.social).map(([k, v]) => [k, String(v || '').trim()]));
      }
      const r = isApply
        ? await api.post('/api/creator/apply', { ...body, agree: true }, { auth: 'required' })
        : await api.put('/api/creator/me', body, { auth: 'required' });
      toast(t(isApply ? 'creator.sent' : 'creator.saved'), 'ok');
      onDone(r.creator);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  }

  async function pickImage(kind, e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setUpBusy(kind);
    setErr('');
    try {
      const r = await uploadCreatorImage(file, kind === 'avatar' ? { max: 600, quality: 0.85 } : { max: 1600, quality: 0.82 });
      setF((x) => ({ ...x, [kind]: r.url }));
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setUpBusy('');
    }
  }
  const setSocial = (k) => (e) => setF((x) => ({ ...x, social: { ...x.social, [k]: e.target.value } }));

  return (
    <form className="stack" style={{ gap: 14 }} onSubmit={submit}>
      <section className="panel stack">
        <b className="step-head">{t('creator.profileTitle')}</b>
        <div className="field">
          <label htmlFor="cn">{t('creator.penName')}</label>
          <input id="cn" className="input" value={f.penName} onChange={set('penName')} maxLength={40} autoComplete="off" />
          <span className="hint">{t('creator.penNameHint')}</span>
          {touched && !nameOk && <span className="error-text">{t('creator.penName')}</span>}
        </div>
        <div className="field">
          <label htmlFor="cu">{t('creator.username')}</label>
          <input id="cu" className="input" value={f.username} onChange={set('username')} maxLength={21} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="moonstudio" />
          <span className="hint">{t('creator.usernameHint', { url: '/creator/' + (f.username.replace(/^@/, '').toLowerCase() || 'moonstudio') })}</span>
          {touched && !userOk && <span className="error-text">{t('errors.codes.username_invalid')}</span>}
        </div>
        <div className="field">
          <label htmlFor="cc">{t('creator.country')}</label>
          <select id="cc" className="select" value={f.country} onChange={set('country')}>
            <option value="">—</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          {touched && !f.country && <span className="error-text">{t('creator.country')}</span>}
        </div>
        <div className="field">
          <label htmlFor="cl">{t('creator.contentLang')}</label>
          <select id="cl" className="select" value={f.contentLang} onChange={set('contentLang')}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {LANG_NAMES[l]}
              </option>
            ))}
          </select>
          <span className="hint">{t('creator.contentLangHint')}</span>
        </div>
        <div className="field">
          <label htmlFor="cb">
            {t('creator.bio')} ({t('common.optional')})
          </label>
          <textarea id="cb" className="textarea" value={f.bio} onChange={set('bio')} maxLength={300} />
        </div>
      </section>

      {canMedia && (
        <section className="panel stack">
          <b className="step-head">{t('creator.publicTitle')}</b>
          {initial && initial.verified && (
            <span className="row" style={{ gap: 6, alignItems: 'center' }}>
              <VerifiedBadge /> <b className="small">{t('creator.verified')}</b>
            </span>
          )}
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <div className="cprof-av sm">{f.avatar ? <img src={f.avatar} alt="" /> : <span>{(f.penName || '?').trim().charAt(0).toUpperCase()}</span>}</div>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              {upBusy === 'avatar' ? t('common.loading') : t('creator.avatar')}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => pickImage('avatar', e)} disabled={!!upBusy} />
            </label>
            {f.avatar && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setF((x) => ({ ...x, avatar: '' }))}>
                {t('common.remove')}
              </button>
            )}
          </div>
          <div className="cprof-banner sm" style={f.banner ? { backgroundImage: `url(${f.banner})` } : undefined} />
          <div className="row" style={{ gap: 8 }}>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              {upBusy === 'banner' ? t('common.loading') : t('creator.banner')}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => pickImage('banner', e)} disabled={!!upBusy} />
            </label>
            {f.banner && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setF((x) => ({ ...x, banner: '' }))}>
                {t('common.remove')}
              </button>
            )}
          </div>
          <span className="hint">{t('creator.bannerHint')}</span>
          {['website', 'instagram', 'x', 'youtube'].map((k) => (
            <div className="field" key={k}>
              <label htmlFor={'so' + k}>
                {t('creator.social.' + k)} ({t('common.optional')})
              </label>
              <input id={'so' + k} className="input" inputMode="url" autoCapitalize="off" spellCheck={false} value={f.social[k]} onChange={setSocial(k)} placeholder="https://…" maxLength={300} />
            </div>
          ))}
          {!socialOk && <span className="error-text">{t('errors.codes.url_invalid')}</span>}
          {c_username(initial) && (
            <Link to={'/creator/' + initial.username} className="btn btn-sm">
              {t('creator.viewPublic')}
            </Link>
          )}
        </section>
      )}

      <section className="panel stack">
        <b className="step-head">{t('creator.payoutTitle')}</b>
        {!f.country ? (
          <span className="muted small">{t('creator.pickCountryFirst')}</span>
        ) : (
          <>
            <div className="methods">
              {allowed.map((m) => (
                <button key={m} type="button" className={'method ' + m + (m === method ? ' on' : '')} onClick={() => setF((x) => ({ ...x, method: m }))} aria-pressed={m === method}>
                  <span className="m-ic">{{ bkash: 'bK', nagad: 'N', usdt_bep20: '₮', usdt_erc20: '₮' }[m]}</span>
                  <span>{t('checkout.method.' + m)}</span>
                </button>
              ))}
            </div>
            <div className="field">
              <label htmlFor="ca">{isMobile ? t('creator.mobileLabel', { method: t('checkout.method.' + method) }) : t('creator.walletLabel')}</label>
              <input
                id="ca"
                className="input"
                value={f.account}
                onChange={set('account')}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                inputMode={isMobile ? 'tel' : 'text'}
                placeholder={isMobile ? '01XXXXXXXXX' : '0x…'}
                style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
              />
              {!isMobile && <span className="hint">{t('creator.walletHint', { network: NETWORK[method] })}</span>}
              {touched && !accOk && <span className="error-text">{isMobile ? t('creator.mobileInvalid') : t('creator.walletInvalid')}</span>}
            </div>
            <div className="alert warn small">{t('creator.payoutWarn')}</div>
            <span className="hint">{t('creator.payoutRule', { amount: fmtMoney(MIN[cur], cur) })}</span>
          </>
        )}
      </section>

      {isApply && (
        <label className="panel row" style={{ gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.agree} onChange={set('agree')} style={{ width: 22, height: 22, marginTop: 2, flex: 'none' }} />
          <span className="small">{t('creator.agree')}</span>
        </label>
      )}
      {touched && isApply && !f.agree && <span className="error-text">{t('creator.agreeNeeded')}</span>}
      {err && <div className="alert danger small">{err}</div>}

      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? t('common.loading') : t(isApply ? 'creator.submit' : 'creator.saveChanges')}
      </button>
    </form>
  );
}

export default function Creator() {
  const { t, errMsg } = useI18n();
  const { ready, loggedIn } = useAuth();
  const [state, setState] = useState({ loading: true, creator: null, err: null });
  const [reapply, setReapply] = useState(false);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, err: null }));
    try {
      const r = await api.get('/api/creator/me', { auth: 'required' });
      setState({ loading: false, creator: r.creator, err: null });
    } catch (e) {
      setState({ loading: false, creator: null, err: e });
    }
  }, []);

  useEffect(() => {
    if (ready && loggedIn) load();
  }, [ready, loggedIn, load]);

  if (!ready) return null;
  if (!loggedIn) {
    return (
      <div className="auth">
        <div className="auth-brand">
          <h1 className="grad-text">{t('creator.applyTitle')}</h1>
          <p className="muted">{t('creator.applySub')}</p>
        </div>
        <div className="auth-card">
          <span className="small">{t('creator.loginFirst')}</span>
          <Link to="/login?next=/creator" className="btn btn-primary btn-lg btn-block">
            {t('auth.login')}
          </Link>
          <Link to="/register?next=/creator" className="btn btn-block">
            {t('auth.register')}
          </Link>
        </div>
      </div>
    );
  }
  if (state.loading) {
    return (
      <div className="page-loading">
        <div className="spinner" />
      </div>
    );
  }
  if (state.err) {
    return (
      <div className="empty">
        <span>{errMsg(state.err)}</span>
        <button type="button" className="btn" onClick={load}>
          {t('common.retry')}
        </button>
      </div>
    );
  }

  const c = state.creator;
  const done = (cr) => {
    setReapply(false);
    setState({ loading: false, creator: cr, err: null });
  };

  return (
    <div className="sup" style={{ maxWidth: 640 }}>
      <h1 className="grad-text">{c ? t('creator.title') : t('creator.applyTitle')}</h1>

      {!c && (
        <>
          <div className="glow-panel stack">
            <p>{t('creator.applySub')}</p>
          </div>
          <Form isApply onDone={done} />
        </>
      )}

      {c && (
        <>
          <div className="ord" style={{ '--c': STATUS_COLOR[c.status] }}>
            <div className="ord-head">
              <b className="row" style={{ gap: 6, alignItems: 'center' }}>
                {c.penName}
                {c.verified && <VerifiedBadge />}
              </b>
              <span className="ord-st">{t('creator.status.' + c.status)}</span>
            </div>
            <span className="muted small">{t('creator.statusHelp.' + c.status)}</span>
            {c.rejectReason && (c.status === 'rejected' || c.status === 'suspended') && (
              <div className="alert danger small">
                {t('creator.reason')}: {c.rejectReason}
              </div>
            )}
          </div>

          {c.status === 'approved' && (
            <div className="stack">
              <Link to="/creator/dashboard" className="btn btn-primary btn-lg">
                {t('creator.dash.title')}
              </Link>
              <Link to="/creator/products" className="btn btn-lg">
                {t('creator.prod.myProducts')}
              </Link>
              {!c.verified && (
                <Link to="/creator/verify" className="btn btn-lg">
                  <VerifiedBadge size={18} /> {t('creator.vf.get')}
                </Link>
              )}
            </div>
          )}

          {c.status === 'rejected' && !reapply && (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setReapply(true)}>
              {t('creator.reapply')}
            </button>
          )}
          {c.status === 'rejected' && reapply && <Form isApply initial={c} onDone={done} />}
          {(c.status === 'pending' || c.status === 'approved') && <Form initial={c} onDone={done} canMedia={c.status === 'approved'} />}
        </>
      )}
      <div className="row wrap" style={{ gap: 8, marginTop: 16 }}>
        <Link to="/creator-help" className="chip">
          {t('pages.creatorHelp.title')}
        </Link>
        <Link to="/creator-terms" className="chip">
          {t('pages.creatorTerms.title')}
        </Link>
      </div>
    </div>
  );
  }
