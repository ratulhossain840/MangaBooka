// FILE: Creators.jsx
// PATH: client/src/admin/pages/Creators.jsx (রিপোতে client/src/admin/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের আবেদন দেখা, অনুমোদন (approve), বাতিল (reject, কারণসহ), অনুমোদিতকে বন্ধ (suspend) ও আবার চালু।
// প্রতিটি কার্ডে নাম, দেশ, ভাষা ও পেআউট নম্বর/ঠিকানা দেখায়। ঠিকানা কপি করা যায়। শুধু মালিক (অ্যাডমিন) এটা দেখতে পায়।

import { useCallback, useEffect, useState } from 'react';
import { adm, admErr } from '../adminApi.js';
import HelpHint from '../components/HelpHint.jsx';
import { countryName } from '../../utils/countries.js';

const FILTERS = [
  ['pending', 'অপেক্ষায়'],
  ['approved', 'অনুমোদিত'],
  ['rejected', 'বাতিল'],
  ['suspended', 'বন্ধ'],
  ['', 'সব'],
  ['verify', '✔ ব্যাজ আবেদন'],
];
const STATUS = { pending: ['অপেক্ষায়', 'var(--warn)'], approved: ['অনুমোদিত', 'var(--ok)'], rejected: ['বাতিল', 'var(--danger)'], suspended: ['বন্ধ', 'var(--text-3)'] };
const METHOD = { bkash: 'bKash', nagad: 'Nagad', usdt_bep20: 'USDT (BEP20)', usdt_erc20: 'USDT (ERC20)' };
const LANG = { bn: 'বাংলা', en: 'English', ja: '日本語', zh: '中文', ms: 'Bahasa Melayu', es: 'Español' };
const when = (ms) => (ms ? new Date(ms).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* ignore */
  }
}

function CreatorCard({ c, onDone }) {
  const [mode, setMode] = useState(null); // 'reject' | 'suspend'
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [st, color] = STATUS[c.status] || [c.status, 'var(--accent)'];

  async function act(kind) {
    if (busy) return;
    if ((kind === 'reject' || kind === 'suspend') && !reason.trim()) {
      setErr('কারণ লিখুন (ক্রিয়েটর দেখতে পাবে)');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await adm.post(`/creators/${c.uid}/${kind}`, { reason: reason.trim() });
      setMode(null);
      setReason('');
      onDone();
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify(on) {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await adm.post(`/creators/${c.uid}/verify`, { verified: on });
      onDone();
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel stack" style={{ gap: 8 }}>
      <div className="row between">
        <b style={{ fontSize: 17 }}>{c.penName}</b>
        <span className="badge" style={{ background: color }}>
          {st}
        </span>
      </div>
      <span className="small muted">
        {c.email}
        {c.username ? ` · @${c.username}` : ''}
      </span>
      {c.verified && <span className="small" style={{ color: 'var(--accent)' }}>✔ ভেরিফাইড ব্যাজ দেওয়া আছে</span>}
      <span className="small">
        {countryName(c.country, 'en')} ({c.country}) · লেখার ভাষা: {LANG[c.contentLang] || c.contentLang} · পেআউট মুদ্রা: {c.currency === 'BDT' ? '৳ টাকা' : '$ ডলার'}
      </span>
      {c.bio && <span className="small" style={{ whiteSpace: 'pre-wrap' }}>{c.bio}</span>}

      {c.payout && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="small muted">{METHOD[c.payout.method] || c.payout.method}</span>
          <div className="row" style={{ gap: 8 }}>
            <div className="code-box grow small" style={{ userSelect: 'all' }}>
              {c.payout.account}
            </div>
            <button type="button" className="btn btn-sm" onClick={() => copy(c.payout.account)}>
              কপি
            </button>
          </div>
        </div>
      )}
      <span className="small muted">আবেদন: {when(c.createdAt)}{c.reviewedAt ? ' · সিদ্ধান্ত: ' + when(c.reviewedAt) : ''}</span>
      {c.rejectReason && <div className="alert danger small">কারণ: {c.rejectReason}</div>}

      {!mode && (
        <div className="row wrap">
          {(c.status === 'pending' || c.status === 'rejected' || c.status === 'suspended') && (
            <button type="button" className="btn btn-primary grow" disabled={busy} onClick={() => act('approve')}>
              {busy ? '…' : c.status === 'suspended' ? 'আবার চালু করুন' : 'অনুমোদন করুন'}
            </button>
          )}
          {c.status === 'pending' && (
            <button type="button" className="btn btn-danger grow" onClick={() => setMode('reject')}>
              বাতিল করুন
            </button>
          )}
          {c.status === 'approved' && (
            <button type="button" className="btn grow" disabled={busy} onClick={() => verify(!c.verified)}>
              {c.verified ? 'ব্যাজ সরান' : '✔ ভেরিফাইড ব্যাজ দিন'}
            </button>
          )}
          {c.status === 'approved' && (
            <button type="button" className="btn btn-danger grow" onClick={() => setMode('suspend')}>
              বন্ধ করুন
            </button>
          )}
        </div>
      )}
      {mode && (
        <div className="stack">
          <input className="input" placeholder="কারণ (ক্রিয়েটর দেখবে, বাধ্যতামূলক)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <div className="row">
            <button type="button" className="btn btn-danger grow" disabled={busy} onClick={() => act(mode)}>
              {busy ? '…' : mode === 'reject' ? 'হ্যাঁ, বাতিল করুন' : 'হ্যাঁ, বন্ধ করুন'}
            </button>
            <button type="button" className="btn grow" onClick={() => setMode(null)}>
              না
            </button>
          </div>
        </div>
      )}
      {err && <span className="error-text">{err}</span>}
    </div>
  );
}

// ভেরিফাইড ব্যাজের আবেদন: ফি পাঠানো হয়েছে কি না নিজের bKash/Nagad/ওয়ালেটে মিলিয়ে অনুমোদন করুন
function VerifyList() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');
  const [rej, setRej] = useState(null); // { id, reason }
  const load = useCallback(() => {
    setErr('');
    adm.get('/verify-requests?status=pending').then((r) => setItems(r.items)).catch((e) => setErr(admErr(e)));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function act(id, kind, reason) {
    setBusyId(id);
    setErr('');
    try {
      await adm.post(`/verify-requests/${id}/${kind}`, { reason });
      setRej(null);
      load();
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusyId('');
    }
  }
  if (!items && !err) return <div className="page-loading" style={{ minHeight: 120 }}><div className="spinner" /></div>;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="alert small">ফি: বাংলাদেশ ৳২৬৩, অন্য দেশ $৩। আপনার নম্বর/ওয়ালেটে টাকা এসেছে কি না TrxID মিলিয়ে দেখুন, তারপর অনুমোদন করুন।</div>
      {err && <span className="error-text">{err}</span>}
      {items && items.length === 0 && <div className="empty">কোনো আবেদন নেই</div>}
      {(items || []).map((v) => (
        <div key={v.id} className="panel stack" style={{ gap: 8 }}>
          <div className="row between">
            <b>{v.penName}</b>
            <b>{v.currency === 'BDT' ? '৳' + v.amount / 100 : '$' + v.amount / 100}</b>
          </div>
          <span className="small muted">
            {METHOD[v.method] || v.method} · {when(v.createdAt)}
          </span>
          <div className="row" style={{ gap: 8 }}>
            <div className="code-box grow small" style={{ userSelect: 'all', overflowWrap: 'anywhere' }}>
              {v.trxId}
            </div>
            <button type="button" className="btn btn-sm" onClick={() => copy(v.trxId)}>
              কপি
            </button>
          </div>
          {rej && rej.id === v.id ? (
            <div className="stack">
              <input className="input" placeholder="কারণ (ক্রিয়েটর দেখবে, বাধ্যতামূলক)" value={rej.reason} onChange={(e) => setRej({ id: v.id, reason: e.target.value })} maxLength={300} />
              <div className="row">
                <button type="button" className="btn btn-danger grow" disabled={busyId === v.id || !rej.reason.trim()} onClick={() => act(v.id, 'reject', rej.reason.trim())}>
                  হ্যাঁ, বাতিল করুন
                </button>
                <button type="button" className="btn grow" onClick={() => setRej(null)}>
                  না
                </button>
              </div>
            </div>
          ) : (
            <div className="row">
              <button type="button" className="btn btn-primary grow" disabled={busyId === v.id} onClick={() => act(v.id, 'approve')}>
                {busyId === v.id ? '…' : '✔ টাকা পেয়েছি, ব্যাজ দিন'}
              </button>
              <button type="button" className="btn btn-danger grow" onClick={() => setRej({ id: v.id, reason: '' })}>
                বাতিল
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Creators() {
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const [pv, setPv] = useState(0); // অপেক্ষায় ব্যাজ আবেদন

  useEffect(() => {
    adm
      .get('/dashboard')
      .then((d) => {
        setPv(d.pendingVerify || 0);
        if (!d.pendingCreators && d.pendingVerify) setStatus('verify'); // ক্রিয়েটর আবেদন নেই, ব্যাজ আবেদন আছে — সরাসরি দেখাই
      })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    if (status === 'verify') return;
    setErr('');
    adm
      .get('/creators' + (status ? '?status=' + status : ''))
      .then((r) => setItems(r.items))
      .catch((e) => setErr(admErr(e)));
  }, [status]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between">
        <h1>ক্রিয়েটর</h1>
        <HelpHint title="আবেদন কীভাবে দেখবেন">
          কেউ ক্রিয়েটর হতে চাইলে এখানে "অপেক্ষায়" তালিকায় আসে। নাম, দেশ ও পেআউট নম্বর/ঠিকানা দেখে "অনুমোদন" বা কারণসহ "বাতিল" করুন। অনুমোদন পেলে তবেই সে প্রোডাক্ট জমা দিতে পারবে (পরের ধাপে আসছে)। অনুমোদিত কাউকে পরে দরকারে "বন্ধ" করতে পারেন।
        </HelpHint>
      </div>

      <div className="chips">
        {FILTERS.map(([k, label]) => (
          <button key={k || 'all'} type="button" className={'chip' + (status === k ? ' active' : '')} onClick={() => setStatus(k)}>
            {label}
            {k === 'verify' && pv > 0 ? ` (${pv})` : ''}
          </button>
        ))}
      </div>

      {status === 'verify' && <VerifyList />}
      {status !== 'verify' && err && !items && (
        <div className="empty">
          <span>{err}</span>
          <button type="button" className="btn" onClick={load}>
            আবার চেষ্টা করুন
          </button>
        </div>
      )}
      {status !== 'verify' && !items && !err && (
        <div className="page-loading" style={{ minHeight: 120 }}>
          <div className="spinner" />
        </div>
      )}
      {status !== 'verify' && items && items.length === 0 && <div className="empty">কেউ নেই</div>}
      {status !== 'verify' && (items || []).map((c) => (
        <CreatorCard key={c.uid} c={c} onDone={load} />
      ))}
    </div>
  );
             }
