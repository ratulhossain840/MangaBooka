// FILE: Copyright.jsx
// PATH: client/src/admin/pages/Copyright.jsx (রিপোতে client/src/admin/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রেতা/যে কেউ প্রোডাক্ট পেজ থেকে কপিরাইট অভিযোগ জানালে এখানে আসে। মালিক অভিযোগকারীর নাম/ইমেইল/প্রমাণ দেখে
// "প্রোডাক্ট সরান" (দোকান থেকে নামে, ক্রিয়েটর কারণ দেখে) অথবা "অভিযোগ ঠিক নয়" বেছে নেন। ক্রিয়েটর বন্ধ করতে চাইলে "ক্রিয়েটর" পেজ থেকে করুন।

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adm, admErr } from '../adminApi.js';
import HelpHint from '../components/HelpHint.jsx';

const when = (ms) => (ms ? new Date(ms).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const TABS = [
  ['open', 'নতুন'],
  ['actioned', 'প্রোডাক্ট সরানো হয়েছে'],
  ['dismissed', 'ঠিক নয় বলে বাদ'],
];

function Card({ r, onDone }) {
  const [mode, setMode] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function act(action) {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await adm.post(`/copyright/${r.id}/resolve`, { action, reason: reason.trim() });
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
        <b style={{ overflowWrap: 'anywhere' }}>{r.title}</b>
        <span className="small muted">{when(r.createdAt)}</span>
      </div>
      <span className="small">ক্রিয়েটর: {r.sellerName || r.sellerId}</span>
      <span className="small">
        অভিযোগকারী: {r.name} · <a href={'mailto:' + r.email}>{r.email}</a>
      </span>
      <span className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {r.message}
      </span>
      {r.proof && (
        <a className="small" href={r.proof} target="_blank" rel="noopener noreferrer nofollow">
          মূল কাজের লিংক ↗
        </a>
      )}
      <Link to={'/products/' + r.productId} className="small">
        প্রোডাক্ট খুলে দেখুন ↗
      </Link>

      {r.status === 'open' && !mode && (
        <div className="row">
          <button type="button" className="btn btn-danger grow" onClick={() => setMode('takedown')}>
            প্রোডাক্ট সরান
          </button>
          <button type="button" className="btn grow" disabled={busy} onClick={() => act('dismiss')}>
            অভিযোগ ঠিক নয়
          </button>
        </div>
      )}
      {mode === 'takedown' && (
        <div className="stack">
          <input className="input" placeholder="ক্রিয়েটরকে জানাতে নোট (ঐচ্ছিক, ইংরেজিতে হলে ভালো)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <div className="row">
            <button type="button" className="btn btn-danger grow" disabled={busy} onClick={() => act('takedown')}>
              {busy ? '…' : 'হ্যাঁ, সরিয়ে দিন'}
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

export default function Copyright() {
  const [status, setStatus] = useState('open');
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    setErr('');
    adm
      .get('/copyright?status=' + status)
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
        <h1>কপিরাইট রিপোর্ট</h1>
        <HelpHint title="কীভাবে সিদ্ধান্ত নেবেন">
          কেউ প্রোডাক্টে কপিরাইট ভাঙার অভিযোগ জানালে এখানে আসে। অভিযোগকারীর প্রমাণ দেখুন, দরকারে ইমেইলে যোগাযোগ করুন। সত্যি মনে হলে "প্রোডাক্ট সরান", ভুল মনে হলে "অভিযোগ ঠিক নয়"। যারা আগে কিনেছে তাদের লাইব্রেরিতে বইটা থেকে যায়।
        </HelpHint>
      </div>
      <div className="chips">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={'chip' + (status === k ? ' active' : '')} onClick={() => setStatus(k)}>
            {label}
          </button>
        ))}
      </div>
      {err && !items && (
        <div className="empty">
          <span>{err}</span>
          <button type="button" className="btn" onClick={load}>
            আবার চেষ্টা করুন
          </button>
        </div>
      )}
      {!items && !err && (
        <div className="page-loading" style={{ minHeight: 120 }}>
          <div className="spinner" />
        </div>
      )}
      {items && items.length === 0 && <div className="empty">কোনো রিপোর্ট নেই</div>}
      {(items || []).map((r) => (
        <Card key={r.id} r={r} onDone={load} />
      ))}
    </div>
  );
}
