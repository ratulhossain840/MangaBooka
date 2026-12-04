// FILE: Payouts.jsx
// PATH: client/src/admin/pages/Payouts.jsx (রিপোতে client/src/admin/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরদের মাসিক পেআউট (প্রতি মাসের ৫ তারিখে গত মাসের পাওনা)। ধাপ: ১) ক্রিয়েটরের bKash/Nagad/USDT নম্বর কপি করুন, ২) নিজে টাকা পাঠান,
// ৩) পাঠানোর লেনদেনের কোড লিখে "পাঠিয়েছি" চাপুন — তখন খাতায় চিহ্ন বসে ও ক্রিয়েটর নোটিফিকেশন পায়। কোনো ন্যূনতম নেই। ক্রিয়েটর "টাকা তুলুন" চাপলে অনুরোধ আসে — আপনি টাকা পাঠিয়ে approve বা কারণসহ reject করেন।
// অঙ্ক সার্ভার নিজে খাতা থেকে হিসাব করে; এই পেজ শুধু দেখায়।

import { useCallback, useEffect, useState } from 'react';
import { adm, admErr } from '../adminApi.js';
import HelpHint from '../components/HelpHint.jsx';

export const money = (minor, cur) => (cur === 'BDT' ? '৳' : '$') + (minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const METHOD = { bkash: 'bKash', nagad: 'Nagad', usdt_bep20: 'USDT (BEP20)', usdt_erc20: 'USDT (ERC20)' };
const when = (ms) => (ms ? new Date(ms).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const copy = async (t) => {
  try {
    await navigator.clipboard.writeText(t);
  } catch {
    /* ignore */
  }
};

function Row({ r, cutoff, onDone }) {
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function pay() {
    if (busy || ref.trim().length < 4) return;
    setBusy(true);
    setErr('');
    try {
      await adm.post('/finance/payouts/pay', { uid: r.uid, currency: r.currency, cutoff, ref: ref.trim() });
      onDone();
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  }
  const m = r.payout ? METHOD[r.payout.method] || r.payout.method : '—';
  return (
    <div className="panel stack" style={{ gap: 8, opacity: r.eligible ? 1 : 0.8 }}>
      <div className="row between">
        <b>{r.penName}</b>
        <b style={{ fontSize: 18 }}>{money(r.amount, r.currency)}</b>
      </div>
      <span className="small muted">
        {r.country} · {r.count}টি বিক্রি{r.status === 'suspended' ? ' · ⚠ ক্রিয়েটর বন্ধ করা' : ''}
      </span>
      {r.reserved > 0 && <span className="small" style={{ color: 'var(--warn)' }}>আরও {money(r.reserved, r.currency)} "তোলার অনুরোধে" আছে (আলাদা ট্যাবে)</span>}
      {r.state === 'processing' ? (
        <div className="alert warn small">এই পেআউট মাঝপথে আটকে আছে — "ইতিহাস" ট্যাব থেকে শেষ করুন।</div>
      ) : r.state === 'paid' ? (
        <div className="alert ok small">এই মাসের পেআউট দেওয়া হয়ে গেছে।</div>
      ) : (
        <>
          <span className="small">
            {m}: <b style={{ overflowWrap: 'anywhere' }}>{r.payout ? r.payout.account : 'তথ্য নেই'}</b>{' '}
            {r.payout && (
              <button type="button" className="btn btn-sm" onClick={() => copy(r.payout.account)}>
                কপি
              </button>
            )}
          </span>
          {!open ? (
            <button type="button" className="btn btn-primary" onClick={() => setOpen(true)} disabled={!r.payout}>
              পাঠিয়েছি — চিহ্ন দিন
            </button>
          ) : (
            <div className="stack">
              <div className="alert small">আগে ওই নম্বরে {money(r.amount, r.currency)} নিজে পাঠান, তারপর লেনদেনের কোড (TrxID/TXID) এখানে লিখুন।</div>
              <input className="input" placeholder="আপনার পাঠানো লেনদেনের কোড" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} autoCapitalize="off" spellCheck={false} />
              <div className="row">
                <button type="button" className="btn btn-primary grow" disabled={busy || ref.trim().length < 4} onClick={pay}>
                  {busy ? '…' : 'নিশ্চিত — পেআউট দেওয়া হয়েছে'}
                </button>
                <button type="button" className="btn grow" onClick={() => setOpen(false)} disabled={busy}>
                  না
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {err && <span className="error-text">{err}</span>}
    </div>
  );
}

function Withdrawals({ onChange }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState('');
  const [mode, setMode] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setErr('');
    adm.get('/finance/withdrawals?status=pending').then((r) => setItems(r.items)).catch((e) => setErr(admErr(e)));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function act(id) {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await adm.post(`/finance/withdrawals/${id}/${mode}`, mode === 'approve' ? { ref: text.trim() } : { reason: text.trim() });
      setOpenId('');
      setText('');
      setMode('');
      load();
      if (onChange) onChange();
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  }
  if (!items && !err) return <div className="page-loading" style={{ minHeight: 100 }}><div className="spinner" /></div>;
  return (
    <div className="stack" style={{ gap: 12 }}>
      {err && <div className="alert danger small">{err}</div>}
      {items && items.length === 0 && <div className="empty">কোনো তোলার অনুরোধ নেই</div>}
      {(items || []).map((w) => (
        <div key={w.id} className="panel stack" style={{ gap: 8 }}>
          <div className="row between">
            <b>{w.penName}</b>
            <b style={{ fontSize: 18 }}>{money(w.amount, w.currency)}</b>
          </div>
          <span className="small muted">
            {w.country} · {w.lines}টি বিক্রি · {when(w.at)}
          </span>
          <span className="small">
            {METHOD[w.method] || w.method}: <b style={{ overflowWrap: 'anywhere' }}>{w.account}</b>{' '}
            <button type="button" className="btn btn-sm" onClick={() => copy(w.account)}>
              কপি
            </button>
          </span>
          {w.note && <span className="small" style={{ overflowWrap: 'anywhere' }}>নোট: {w.note}</span>}
          {openId !== w.id ? (
            <div className="row">
              <button type="button" className="btn btn-primary grow" onClick={() => { setOpenId(w.id); setMode('approve'); setText(''); }}>
                ✔ Approve
              </button>
              <button type="button" className="btn btn-danger grow" onClick={() => { setOpenId(w.id); setMode('reject'); setText(''); }}>
                ✖ Reject
              </button>
            </div>
          ) : (
            <div className="stack">
              <div className="alert small">
                {mode === 'approve' ? `আগে ওই নম্বরে ${money(w.amount, w.currency)} নিজে পাঠান, তারপর লেনদেনের কোড লিখে নিশ্চিত করুন।` : 'কারণ লিখুন — ক্রিয়েটর দেখবে। টাকা আবার তার জমায় ফিরে যাবে।'}
              </div>
              <input className="input" placeholder={mode === 'approve' ? 'আপনার পাঠানো লেনদেনের কোড' : 'বাতিলের কারণ'} value={text} onChange={(e) => setText(e.target.value)} maxLength={mode === 'approve' ? 120 : 300} autoCapitalize="off" spellCheck={false} />
              <div className="row">
                <button type="button" className={'btn grow ' + (mode === 'approve' ? 'btn-primary' : 'btn-danger')} disabled={busy || text.trim().length < (mode === 'approve' ? 4 : 1)} onClick={() => act(w.id)}>
                  {busy ? '…' : mode === 'approve' ? 'নিশ্চিত — পাঠিয়েছি' : 'হ্যাঁ, বাতিল করুন'}
                </button>
                <button type="button" className="btn grow" disabled={busy} onClick={() => setOpenId('')}>
                  না
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Payouts() {
  const [tab, setTab] = useState('req');
  const [cutoff, setCutoff] = useState('');
  const [due, setDue] = useState(null);
  const [hist, setHist] = useState(null);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(() => {
    setErr('');
    if (tab === 'req') return;
    if (tab === 'due') {
      adm
        .get('/finance/payouts/due' + (cutoff ? '?cutoff=' + cutoff : ''))
        .then((r) => {
          setDue(r);
          if (!cutoff) setCutoff(r.cutoff);
        })
        .catch((e) => setErr(admErr(e)));
    } else {
      adm
        .get('/finance/payouts')
        .then((r) => setHist(r.items))
        .catch((e) => setErr(admErr(e)));
    }
  }, [tab, cutoff]);
  useEffect(() => {
    load();
  }, [load]);

  async function resume(id) {
    setBusyId(id);
    try {
      await adm.post(`/finance/payouts/${id}/resume`, {});
      load();
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between">
        <h1>ক্রিয়েটর পেআউট</h1>
        <HelpHint title="প্রতি মাসের ৫ তারিখে কী করবেন">
          "তোলার অনুরোধ": ক্রিয়েটর টাকা তুলতে চাইলে এখানে আসে। নম্বরে টাকা পাঠিয়ে কোড লিখে Approve করুন, বা কারণসহ Reject করুন। "সবার ব্যালেন্স": ৫ তারিখে সবার জমা টাকা এখান থেকে দিন। কোনো ন্যূনতম নেই। অঙ্ক সার্ভার নিজে খাতা থেকে বের করে — আপনি কিছু টাইপ করবেন না।
        </HelpHint>
      </div>
      <div className="chips">
        <button type="button" className={'chip' + (tab === 'req' ? ' active' : '')} onClick={() => setTab('req')}>
          তোলার অনুরোধ
        </button>
        <button type="button" className={'chip' + (tab === 'due' ? ' active' : '')} onClick={() => setTab('due')}>
          সবার ব্যালেন্স
        </button>
        <button type="button" className={'chip' + (tab === 'hist' ? ' active' : '')} onClick={() => setTab('hist')}>
          ইতিহাস
        </button>
      </div>

      {err && <div className="alert danger small">{err}</div>}

      {tab === 'req' && <Withdrawals />}

      {tab === 'due' && (
        <>
          <div className="field">
            <label htmlFor="co">কোন মাস পর্যন্তের পাওনা</label>
            <input id="co" className="input" type="month" value={cutoff} onChange={(e) => setCutoff(e.target.value)} />
            <span className="hint">ডিফল্ট: চলতি মাস পর্যন্ত সব জমা টাকা। ৫ তারিখে সবাইকে এখান থেকে দিন।</span>
          </div>
          {due && due.totals && Object.keys(due.totals).length > 0 && (
            <div className="panel stack" style={{ gap: 4 }}>
              <b>সব ক্রিয়েটরের মোট জমা (আপনার দেনা)</b>
              {Object.entries(due.totals).map(([cur, t]) => (
                <span key={cur} className="small">
                  {cur}: <b>{money(t.amount, cur)}</b> ({t.people} জন){t.reserved > 0 ? ` + তোলার অনুরোধে ${money(t.reserved, cur)}` : ''}
                </span>
              ))}
            </div>
          )}
          {!due && !err && (
            <div className="page-loading" style={{ minHeight: 100 }}>
              <div className="spinner" />
            </div>
          )}
          {due && due.rows.length === 0 && <div className="empty">এই মাস পর্যন্ত কোনো পাওনা নেই</div>}
          {due && due.rows.map((r) => <Row key={r.payoutId} r={r} cutoff={due.cutoff} onDone={load} />)}
        </>
      )}

      {tab === 'hist' && (
        <>
          {!hist && !err && (
            <div className="page-loading" style={{ minHeight: 100 }}>
              <div className="spinner" />
            </div>
          )}
          {hist && hist.length === 0 && <div className="empty">এখনো কোনো পেআউট হয়নি</div>}
          {(hist || []).map((p) => (
            <div key={p.id} className="panel stack" style={{ gap: 6 }}>
              <div className="row between">
                <b>{p.penName}</b>
                <b>{money(p.amount, p.currency)}</b>
              </div>
              <span className="small muted">
                {p.month} পর্যন্ত · {p.lines}টি বিক্রি · {METHOD[p.method] || p.method} · {when(p.at)}
              </span>
              <span className="small" style={{ overflowWrap: 'anywhere' }}>
                {p.account} · কোড: {p.ref}
              </span>
              {p.status === 'processing' ? (
                <button type="button" className="btn btn-primary" disabled={busyId === p.id} onClick={() => resume(p.id)}>
                  মাঝপথে আটকে আছে — শেষ করুন
                </button>
              ) : (
                <span className="small" style={{ color: 'var(--ok)' }}>
                  ✔ দেওয়া হয়েছে
                </span>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
                                                       }
