// FILE: CreatorVerify.jsx
// PATH: client/src/pages/CreatorVerify.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ভেরিফাইড ব্যাজ কেনা (/creator/verify)। ক্রিয়েটর ফি (বাংলাদেশ ৳২৬৩ / অন্য দেশ $৩) মালিকের নম্বর/ওয়ালেটে পাঠিয়ে TrxID/TXID জমা দেয়;
// মালিক যাচাই করে ব্যাজ দেন। অবস্থা: অপেক্ষায় / বাতিল (কারণসহ, আবার জমা দেওয়া যায়) / ভেরিফাইড। এককালীন ফি, ফেরত নেই।

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { toast } from '../components/Toast.jsx';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import '../styles/shop.css';
import '../styles/account.css';
import '../styles/creator.css';

const NETWORK = { usdt_bep20: 'BEP20', usdt_erc20: 'ERC20' };

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function CreatorVerify() {
  const { t, errMsg, fmtMoney } = useI18n();
  const { ready, loggedIn } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [method, setMethod] = useState('');
  const [trx, setTrx] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await api.get('/api/creator/verify', { auth: 'required' });
      setD(r);
      const avail = Object.keys(r.methods).filter((k) => r.methods[k]);
      setMethod((m) => (avail.includes(m) ? m : avail[0] || ''));
    } catch (e) {
      setErr(e);
    }
  }, []);

  useEffect(() => {
    if (ready && loggedIn) load();
  }, [ready, loggedIn, load]);

  if (!ready) return null;
  if (!loggedIn) {
    return (
      <div className="empty">
        <span>{t('creator.loginFirst')}</span>
        <Link to="/login?next=/creator/verify" className="btn btn-primary">
          {t('auth.login')}
        </Link>
      </div>
    );
  }
  if (err && !d) {
    return (
      <div className="empty">
        <span>{errMsg(err)}</span>
        <button type="button" className="btn" onClick={load}>
          {t('common.retry')}
        </button>
      </div>
    );
  }
  if (!d) {
    return (
      <div className="page-loading">
        <div className="spinner" />
      </div>
    );
  }

  const fee = fmtMoney(d.fee.amount / 100, d.fee.currency);
  const isBD = d.fee.currency === 'BDT';
  const avail = Object.keys(d.methods).filter((k) => d.methods[k]);
  const pending = d.latest && d.latest.status === 'pending';
  const rejected = d.latest && d.latest.status === 'rejected';

  async function submit(e) {
    e.preventDefault();
    setFormErr('');
    if (busy || !method || trx.trim().length < 6) return;
    setBusy(true);
    try {
      await api.post('/api/creator/verify', { method, trxId: trx.trim() }, { auth: 'required' });
      toast(t('creator.vf.sent'), 'ok');
      setTrx('');
      await load();
    } catch (ex) {
      setFormErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cr stack" style={{ maxWidth: 560 }}>
      <h1 className="grad-text row" style={{ gap: 8, alignItems: 'center' }}>
        <VerifiedBadge size={26} /> {t('creator.vf.title')}
      </h1>

      {d.verified ? (
        <div className="glow-panel stack">
          <b>{t('creator.vf.done')}</b>
          <span className="muted small">{t('creator.vf.doneText')}</span>
          <Link to="/creator" className="btn btn-primary">
            {t('creator.title')}
          </Link>
        </div>
      ) : (
        <>
          <div className="glow-panel stack">
            <p style={{ margin: 0 }}>{t('creator.vf.about')}</p>
            <b style={{ fontSize: 22 }}>{fee}</b>
            <span className="muted small">{t('creator.vf.rules')}</span>
          </div>

          {pending && (
            <div className="alert warn small">
              {t('creator.vf.pending')} <b>{d.latest.trxId}</b>
            </div>
          )}
          {rejected && (
            <div className="alert danger small">
              {t('creator.vf.rejected')}: {d.latest.rejectReason}
            </div>
          )}

          {!pending && (
            <form className="panel stack" onSubmit={submit}>
              {avail.length === 0 ? (
                <span className="muted small">{t('checkout.noMethod')}</span>
              ) : (
                <>
                  <b className="step-head">{t('creator.vf.step1', { amount: fee })}</b>
                  <div className="methods">
                    {avail.map((m) => (
                      <button key={m} type="button" className={'method ' + m + (m === method ? ' on' : '')} onClick={() => setMethod(m)} aria-pressed={m === method}>
                        <span className="m-ic">{{ bkash: 'bK', nagad: 'N', usdt_bep20: '₮', usdt_erc20: '₮' }[m]}</span>
                        <span>{t('checkout.method.' + m)}</span>
                      </button>
                    ))}
                  </div>
                  {method && (
                    <div className="row" style={{ gap: 8 }}>
                      <div className="code-box grow" style={{ userSelect: 'all', overflowWrap: 'anywhere' }}>
                        {d.methods[method]}
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => toast((await copy(d.methods[method])) ? t('common.copied') : t('common.copy'), 'ok')}
                      >
                        {t('common.copy')}
                      </button>
                    </div>
                  )}
                  {!isBD && method && <div className="alert warn small">{t('checkout.networkWarn', { network: NETWORK[method] })}</div>}
                  <span className="muted small">
                    {isBD ? t('checkout.bdHow', { method: t('checkout.method.' + method) }) : t('checkout.intHow', { amount: fee, network: NETWORK[method] || '' })}
                  </span>
                  {d.note && <span className="muted small">{d.note}</span>}

                  <b className="step-head">{t('creator.vf.step2')}</b>
                  <div className="field">
                    <label htmlFor="vt">{isBD ? t('checkout.trxBD') : t('checkout.trxINT')}</label>
                    <input
                      id="vt"
                      className="input"
                      value={trx}
                      onChange={(e) => setTrx(e.target.value)}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                      placeholder={isBD ? '8N7A6D5E4C' : '0x…'}
                    />
                  </div>
                  {formErr && <div className="alert danger small">{formErr}</div>}
                  <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy || trx.trim().length < 6}>
                    {busy ? t('common.loading') : t('creator.vf.submit')}
                  </button>
                </>
              )}
            </form>
          )}
        </>
      )}
    </div>
  );
         }
