// FILE: Reconcile.jsx
// PATH: client/src/admin/pages/Reconcile.jsx (রিপোতে client/src/admin/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: হিসাব মেলানো। বেছে নেওয়া মাসের খাতা (ledger) বনাম অর্ডার, দৈনিক আয়, ক্রিয়েটরের জমা-গণনা ও দেওয়া পেআউট — সব ✔/✘ দিয়ে দেখায়।
// সাথে: মাসের মোট বিক্রি (গ্রস) = ক্রিয়েটরদের ৭০% + আপনার ৩০%, ক্রিয়েটরদের কাছে এখনো কত দেনা, ব্যাজ-ফি থেকে আয়।
// ✘ দেখালে কারণ লেখা থাকে — কিছু ঠিক করার আগে স্ক্রিনশট রাখুন।

import { useCallback, useEffect, useState } from 'react';
import { adm, admErr } from '../adminApi.js';
import HelpHint from '../components/HelpHint.jsx';
import { money } from './Payouts.jsx';

export default function Reconcile() {
  const [month, setMonth] = useState('');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    setErr('');
    setD(null);
    adm
      .get('/finance/reconcile' + (month ? '?month=' + month : ''))
      .then((r) => {
        setD(r);
        if (!month) setMonth(r.month);
      })
      .catch((e) => setErr(admErr(e)));
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between">
        <h1>হিসাব মেলান</h1>
        <HelpHint title="এই পাতা কী করে">
          প্রতিটি বিক্রি তিনটি আলাদা জায়গায় লেখা হয় (খাতা, অর্ডার, দৈনিক আয়)। এই পাতা সেগুলো মিলিয়ে দেখে। সব ✔ হলে হিসাবে এক পয়সাও গরমিল নেই। ✘ থাকলে নিচের কারণ দেখে আমাকে জানান। নতুন সিস্টেম চালুর আগের মাসে (খাতা ছিল না) দৈনিক আয়ে ✘ আসা স্বাভাবিক।
        </HelpHint>
      </div>
      <div className="field">
        <label htmlFor="rm">মাস</label>
        <input id="rm" className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      {err && <div className="alert danger small">{err}</div>}
      {!d && !err && (
        <div className="page-loading" style={{ minHeight: 120 }}>
          <div className="spinner" />
        </div>
      )}
      {d && (
        <>
          <div className={'alert ' + (d.ok ? 'ok' : 'danger')}>{d.ok ? '✔ সব হিসাব মিলেছে' : '✘ গরমিল পাওয়া গেছে — নিচে দেখুন'}</div>
          {d.partial && <div className="alert warn small">এই মাসে ৫০০০-এর বেশি লাইন, তাই পুরোটা যাচাই হয়নি।</div>}

          <section className="panel stack">
            <b>{d.month} মাসের বিক্রি</b>
            {['BDT', 'USD'].map((c) => {
              const t = d.month_totals[c];
              return (
                <div key={c} className="stack" style={{ gap: 2 }}>
                  <span className="small muted">
                    {c} · {t.orders}টি অর্ডার
                  </span>
                  <span>
                    মোট <b>{money(t.gross, c)}</b> = ক্রিয়েটর <b>{money(t.creator, c)}</b> + আপনার <b>{money(t.owner, c)}</b>
                  </span>
                </div>
              );
            })}
          </section>

          <section className="panel stack">
            <b>ক্রিয়েটরদের কাছে দেনা (সব সময়)</b>
            {['BDT', 'USD'].map((c) => (
              <span key={c}>
                {c}: এখনো দেননি <b>{money(d.liabilities[c].unpaid, c)}</b> · এ পর্যন্ত দিয়েছেন <b>{money(d.liabilities[c].paid, c)}</b>
              </span>
            ))}
            <span className="small muted">
              ব্যাজ ফি থেকে আয়: {money(d.badgeFees.BDT, 'BDT')} · {money(d.badgeFees.USD, 'USD')}
            </span>
          </section>

          <section className="panel stack">
            <b>পরীক্ষা</b>
            {d.checks.map((c, i) => (
              <div key={i} className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                <b style={{ color: c.ok ? 'var(--ok)' : 'var(--danger)' }}>{c.ok ? '✔' : '✘'}</b>
                <span className="small" style={{ overflowWrap: 'anywhere' }}>
                  {c.name}
                  {c.detail ? <span className="muted"> — {c.detail}</span> : null}
                </span>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
