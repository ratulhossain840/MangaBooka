// FILE: CreatorDashboard.jsx
// PATH: client/src/pages/CreatorDashboard.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের আয়ের ড্যাশবোর্ড (/creator/dashboard): মোট আয়, এই মাসের আয়, পেআউটের অপেক্ষায় থাকা টাকা, পেআউট হয়ে যাওয়া টাকা,
// ৬ মাসের বার-চার্ট, সেরা বই, সাম্প্রতিক বিক্রি, পেআউট ইতিহাস ও CSV ডাউনলোড। সব সংখ্যা সার্ভারের হিসাবের খাতা থেকে; ক্রিয়েটর শুধু নিজের বিক্রি দেখে।
// একাধিক মুদ্রায় বিক্রি হলে (BDT ও USD) প্রতিটির আলাদা ব্লক। টাকা সার্ভারে পয়সা/সেন্টে, এখানে ÷১০০ করে দেখানো হয়।

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import '../styles/shop.css';
import '../styles/account.css';
import '../styles/creator.css';

const csvCell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';

function Block({ c, nextPayout, hasPayout, wBusy, onWithdraw }) {
  const { t, fmtMoney, fmtNumber, lang } = useI18n();
  const m = (minor) => fmtMoney(minor / 100, c.currency);
  const max = Math.max(1, ...c.series.map((s) => s.earned));
  const monthName = (k) => {
    const [y, mo] = k.split('-').map(Number);
    try {
      return new Intl.DateTimeFormat(lang, { month: 'short' }).format(new Date(Date.UTC(y, mo - 1, 15)));
    } catch {
      return k;
    }
  };
  const date = (() => {
    try {
      return new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(nextPayout + 'T00:00:00Z'));
    } catch {
      return nextPayout;
    }
  })();

  return (
    <section className="panel stack dash-block">
      <b className="step-head">{t('creator.dash.in', { cur: c.currency })}</b>
      <div className="dash-cards">
        <div className="dash-card dash-main">
          <span className="muted small">{t('creator.dash.total')}</span>
          <b>{m(c.total)}</b>
        </div>
        <div className="dash-card">
          <span className="muted small">{t('creator.dash.thisMonth')}</span>
          <b>{m(c.thisMonth)}</b>
        </div>
        <div className="dash-card">
          <span className="muted small">{t('creator.dash.pending')}</span>
          <b>{m(c.pending)}</b>
        </div>
        <div className="dash-card">
          <span className="muted small">{t('creator.dash.paid')}</span>
          <b>{m(c.paid)}</b>
        </div>
      </div>
      <span className="muted small">{t('creator.dash.salesN', { n: fmtNumber(c.sales) })}</span>

      {c.reserved > 0 && <div className="alert warn small">{t('creator.dash.reservedNote', { amount: m(c.reserved) })}</div>}
      <div className="alert small">{t('creator.dash.wdNote', { date })}</div>
      {hasPayout ? (
        <button type="button" className="btn btn-primary btn-block" disabled={c.pending <= 0 || wBusy} onClick={() => onWithdraw(c.currency, m(c.pending))}>
          {wBusy ? t('common.loading') : t('creator.dash.withdraw', { amount: m(c.pending) })}
        </button>
      ) : (
        <Link to="/creator" className="btn btn-block">
          {t('creator.dash.needPayout')}
        </Link>
      )}

      <div className="dash-bars" role="img" aria-label={t('creator.dash.chart')}>
        {c.series.map((s) => (
          <div key={s.month} className="dash-bar">
            <span className="dash-bar-v">{s.earned ? fmtNumber(Math.round(s.earned / 100)) : ''}</span>
            <i style={{ height: Math.max(4, Math.round((s.earned / max) * 100)) + '%' }} className={s.earned ? 'on' : ''} />
            <span className="dash-bar-m">{monthName(s.month)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function CreatorDashboard() {
  const { t, errMsg, fmtMoney, fmtNumber, lang } = useI18n();
  const { ready, loggedIn } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [wBusy, setWBusy] = useState(false);
  const [okMsg, setOkMsg] = useState('');

  const load = useCallback(async () => {
    setErr(null);
    try {
      setD(await api.get('/api/creator/stats', { auth: 'required' }));
    } catch (e) {
      setErr(e);
    }
  }, []);

  useEffect(() => {
    if (ready && loggedIn) load();
  }, [ready, loggedIn, load]);

  const [form, setForm] = useState(null); // { currency, amountText, method, account, note }

  function openForm(currency, amountText) {
    const bd = currency === 'BDT';
    const pm = d && d.payout && d.payout.method;
    const okM = pm && (bd ? pm !== 'usdt' : pm === 'usdt');
    setForm({ currency, amountText, method: okM ? pm : bd ? 'bkash' : 'usdt', account: okM ? d.payout.account : '', note: '' });
  }

  async function sendForm(e) {
    e.preventDefault();
    if (wBusy || !form) return;
    setWBusy(true);
    setErr(null);
    setOkMsg('');
    try {
      await api.post('/api/creator/withdraw', { currency: form.currency, method: form.method, account: form.account.trim(), note: form.note.trim() }, { auth: 'required' });
      setForm(null);
      setOkMsg(t('creator.dash.wdSent'));
      await load();
    } catch (ex) {
      setErr(ex);
    } finally {
      setWBusy(false);
    }
  }

  async function download() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.get('/api/creator/sales', { auth: 'required' });
      const head = ['Date', 'Order', 'Title', 'Currency', 'Price', 'Your share', 'Status'];
      const lines = [head.map(csvCell).join(',')];
      for (const x of r.rows) {
        lines.push(
          [
            x.at ? new Date(x.at).toISOString().slice(0, 10) : '',
            x.orderCode,
            x.title,
            x.currency,
            (x.gross / 100).toFixed(2),
            (x.earned / 100).toFixed(2),
            x.paid ? 'paid' : 'pending',
          ]
            .map(csvCell)
            .join(',')
        );
      }
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mangabooka-sales.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  }

  const fdate = (ms) => {
    try {
      return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(ms));
    } catch {
      return '';
    }
  };

  if (!ready) return null;
  if (!loggedIn) {
    return (
      <div className="empty">
        <span>{t('creator.loginFirst')}</span>
        <Link to="/login?next=/creator/dashboard" className="btn btn-primary">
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

  return (
    <div className="cr stack" style={{ maxWidth: 760 }}>
      <div className="row between">
        <h1 className="grad-text">{t('creator.dash.title')}</h1>
        <Link to="/creator/products" className="btn btn-sm">
          {t('creator.prod.myProducts')}
        </Link>
      </div>
      {err && <div className="alert danger small">{errMsg(err)}</div>}
      {okMsg && <div className="alert ok small">{okMsg}</div>}
      {form && (
        <div className="modal-back" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && !wBusy && setForm(null)}>
          <form className="modal-card stack" onSubmit={sendForm}>
            <h2>{t('creator.dash.wf.title')}</h2>
            <label className="field">
              <span>{t('creator.dash.wf.amount')}</span>
              <input className="input" value={form.amountText} readOnly />
            </label>
            <label className="field">
              <span>{t('creator.dash.wf.method')}</span>
              <select className="select" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                {(form.currency === 'BDT' ? ['bkash', 'nagad'] : ['usdt']).map((m) => (
                  <option key={m} value={m}>
                    {m === 'bkash' ? 'bKash' : m === 'nagad' ? 'Nagad' : 'USDT'}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('creator.dash.wf.account')}</span>
              <input className="input" required value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })} placeholder={form.currency === 'BDT' ? t('creator.dash.wf.accountBX') : t('creator.dash.wf.accountUS')} inputMode={form.currency === 'BDT' ? 'tel' : 'text'} autoCapitalize="off" autoComplete="off" spellCheck={false} />
            </label>
            <label className="field">
              <span>{t('creator.dash.wf.note')}</span>
              <input className="input" value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </label>
            <span className="hint">{t('creator.dash.wf.hint')}</span>
            <div className="row">
              <button type="button" className="btn grow" disabled={wBusy} onClick={() => setForm(null)}>
                {t('creator.dash.wf.cancel')}
              </button>
              <button type="submit" className="btn btn-primary grow" disabled={wBusy || !form.account.trim()}>
                {wBusy ? t('common.loading') : t('creator.dash.wf.send')}
              </button>
            </div>
          </form>
        </div>
      )}

      {d.currencies.length === 0 ? (
        <div className="glow-panel stack">
          <b>{t('creator.dash.emptyTitle')}</b>
          <span className="muted small">{t('creator.dash.emptyText')}</span>
          <Link to="/creator/products" className="btn btn-primary">
            {t('creator.prod.myProducts')}
          </Link>
        </div>
      ) : (
        <>
          {d.currencies.map((c) => (
            <Block key={c.currency} c={c} nextPayout={d.nextPayout} hasPayout={d.hasPayout} wBusy={wBusy} onWithdraw={openForm} />
          ))}

          {d.top.length > 0 && (
            <section className="panel stack">
              <b className="step-head">{t('creator.dash.top')}</b>
              {d.top.map((p, i) => (
                <div key={p.productId + p.currency} className="ch-row">
                  <span className="dash-rank">{fmtNumber(i + 1)}</span>
                  <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    {p.title || '—'}
                    <span className="muted small"> · {t('creator.dash.salesN', { n: fmtNumber(p.sales) })}</span>
                  </span>
                  <b>{fmtMoney(p.earned / 100, p.currency)}</b>
                </div>
              ))}
            </section>
          )}

          <section className="panel stack">
            <div className="row between">
              <b className="step-head">{t('creator.dash.recent')}</b>
              <button type="button" className="btn btn-sm" onClick={download} disabled={busy}>
                {busy ? t('common.loading') : t('creator.dash.csv')}
              </button>
            </div>
            {d.recent.map((r) => (
              <div key={r.orderCode + r.productId} className="ch-row">
                <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {r.title || '—'}
                  <span className="muted small">
                    {' '}
                    · {r.at ? fdate(r.at) : ''} · {r.orderCode}
                  </span>
                </span>
                <span style={{ textAlign: 'right' }}>
                  <b>{fmtMoney(r.earned / 100, r.currency)}</b>
                  <br />
                  <span className="muted small">{t(r.paid ? 'creator.dash.paidTag' : 'creator.dash.pendingTag')}</span>
                </span>
              </div>
            ))}
            {d.truncated && <span className="muted small">{t('creator.dash.truncated')}</span>}
          </section>
        </>
      )}

      {d.withdrawals && d.withdrawals.length > 0 && (
        <section className="panel stack">
          <b className="step-head">{t('creator.dash.wdHist')}</b>
          {d.withdrawals.map((w) => (
            <div key={w.id} className="ch-row">
              <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {w.at ? fdate(w.at) : '—'}
                <span className="muted small"> · {t('creator.dash.wd.' + w.status)}</span>
                {w.status === 'rejected' && w.rejectReason ? <span className="small" style={{ color: 'var(--danger)' }}> — {w.rejectReason}</span> : null}
              </span>
              <b>{fmtMoney(w.amount / 100, w.currency)}</b>
            </div>
          ))}
        </section>
      )}

      <section className="panel stack">
        <b className="step-head">{t('creator.dash.history')}</b>
        {d.payouts.length === 0 && <span className="muted small">{t('creator.dash.noPayouts')}</span>}
        {d.payouts.map((p) => (
          <div key={p.id} className="ch-row">
            <span className="grow">
              {p.month || (p.at ? fdate(p.at) : '—')}
              <span className="muted small"> · {p.method}</span>
            </span>
            <b>{fmtMoney(p.amount / 100, p.currency)}</b>
          </div>
        ))}
        <span className="muted small">{t('creator.dash.rule')}</span>
      </section>
    </div>
  );
    }
