// FILE: Reviews.jsx
// PATH: client/src/admin/pages/Reviews.jsx (রিপোতে client/src/admin/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের জমা দেওয়া প্রোডাক্ট দেখে অনুমোদন (approve) বা কারণসহ বাতিল (reject)। অনুমোদন হলেই প্রোডাক্ট দোকানে আসে।
// অনুমোদনের সাথে চাইলে সব ভাষায় অনুবাদও শুরু হয় (Gemini কী থাকলে)। "খুলে দেখুন" চাপলে সম্পূর্ণ প্রোডাক্ট ও অধ্যায় আপনি প্রোডাক্ট ফর্মে দেখতে পারবেন।

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adm, admErr } from '../adminApi.js';
import HelpHint from '../components/HelpHint.jsx';

const LANG = { bn: 'বাংলা', en: 'English', ja: '日本語', zh: '中文', ms: 'Bahasa Melayu', es: 'Español' };
const TYPE = { manga: 'মাঙ্গা', ebook: 'ই-বুক' };
// বাতিলের কারণ (ক্রিয়েটর নিজের ভাষায় দেখবে)
export const REASONS = [
  ['cover_quality', 'কভারের ছবি ভালো নয়'],
  ['content_quality', 'কনটেন্টের মান ভালো নয়'],
  ['missing_content', 'কনটেন্ট অসম্পূর্ণ'],
  ['wrong_info', 'ভুল/বিভ্রান্তিকর তথ্য'],
  ['price', 'দামে সমস্যা'],
  ['copyright', 'কপিরাইটের সন্দেহ'],
  ['policy', 'সাইটের নিয়মের বিরুদ্ধে'],
  ['other', 'অন্য (নিচে লিখুন)'],
];
const RATING = { all: 'সবার জন্য', teen: 'কিশোর', mature: 'প্রাপ্তবয়স্ক' };
const when = (ms) => (ms ? new Date(ms).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }) : '');

function Card({ x, onDone }) {
  const [mode, setMode] = useState(null); // 'reject'
  const [reason, setReason] = useState('');
  const [code, setCode] = useState('');
  const [translate, setTranslate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');

  async function act(kind) {
    if (busy) return;
    if (kind === 'reject' && !code) {
      setErr('কারণ বাছুন (ক্রিয়েটর দেখবে)');
      return;
    }
    if (kind === 'reject' && code === 'other' && !reason.trim()) {
      setErr('"অন্য" বাছলে কারণ লিখুন');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const r = await adm.post(`/products/${x.id}/${kind}`, kind === 'reject' ? { code, reason: reason.trim() } : { translate });
      if (r.warnings && r.warnings.length) setNote(r.warnings.join(' '));
      onDone(!(r.warnings && r.warnings.length));
    } catch (e) {
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel stack" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        {x.coverUrl && <img src={x.coverUrl} alt="" style={{ width: 84, height: 118, objectFit: 'cover', borderRadius: 10, flex: 'none' }} />}
        <div className="stack grow" style={{ gap: 4, minWidth: 0 }}>
          <b style={{ fontSize: 17, overflowWrap: 'anywhere' }}>{x.title}</b>
          <span className="small muted">
            {TYPE[x.type] || x.type} · লেখার ভাষা: {LANG[x.sourceLang] || x.sourceLang}
          </span>
          <span className="small">ক্রিয়েটর: {x.sellerName || x.sellerId}</span>
          <span className="small">
            দাম: {x.priceBDT != null ? '৳' + x.priceBDT : '—'} / {x.priceUSD != null ? '$' + x.priceUSD : '—'} · অধ্যায় {x.chapterCount} · পেজ {x.pageCount}
          </span>
          <span className="small muted">জমা: {when(x.submittedAt)}</span>
          <span className="small">
            {[x.credits && x.credits.author, x.credits && x.credits.artist, x.credits && x.credits.publisher].filter(Boolean).join(' · ') || 'লেখক: —'}
            {' · '}
            {RATING[x.contentRating] || ''}
          </span>
          <span className="small muted">জেনার: {(x.genres || []).join(', ') || '—'}{x.tags && x.tags.length ? ' · ট্যাগ: ' + x.tags.join(', ') : ''}</span>
          <span className="small" style={{ color: x.rights ? 'var(--ok)' : 'var(--danger)' }}>
            {x.rights ? '✔ কপিরাইট ঘোষণা দিয়েছে' : '✕ কপিরাইট ঘোষণা নেই'}
          </span>
        </div>
      </div>
      {x.headline && <b className="small">{x.headline}</b>}
      {x.description && <span className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.description}</span>}
      <Link to={'/products/' + x.id} className="small">
        খুলে দেখুন (সব অধ্যায়) ↗
      </Link>

      {!mode && (
        <>
          <label className="row small" style={{ gap: 8 }}>
            <input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} />
            <span>অনুমোদনের সাথে সব ভাষায় অনুবাদ শুরু করুন</span>
            <HelpHint>অনুবাদ Gemini দিয়ে হয়, এতে আপনার কোটা খরচ হয়। টিক না দিলে পরে "অনুবাদ" পেজ থেকে আলাদা করে শুরু করতে পারবেন।</HelpHint>
          </label>
          <div className="row">
            <button type="button" className="btn btn-primary grow" disabled={busy} onClick={() => act('approve')}>
              {busy ? '…' : 'অনুমোদন করুন'}
            </button>
            <button type="button" className="btn btn-danger grow" onClick={() => setMode('reject')}>
              বাতিল করুন
            </button>
          </div>
        </>
      )}
      {mode === 'reject' && (
        <div className="stack">
          <div className="chips">
            {REASONS.map(([k, label]) => (
              <button key={k} type="button" className={'chip' + (code === k ? ' active' : '')} onClick={() => setCode(k)} aria-pressed={code === k}>
                {label}
              </button>
            ))}
          </div>
          <input className="input" placeholder={code === 'other' ? 'কারণ লিখুন (বাধ্যতামূলক)' : 'চাইলে আরও কিছু লিখুন (ইংরেজিতে হলে ভালো)'} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <div className="row">
            <button type="button" className="btn btn-danger grow" disabled={busy || !code} onClick={() => act('reject')}>
              {busy ? '…' : 'হ্যাঁ, বাতিল করুন'}
            </button>
            <button type="button" className="btn grow" onClick={() => setMode(null)}>
              না
            </button>
          </div>
        </div>
      )}
      {note && <div className="alert warn small">অনুমোদন হয়েছে। {note}</div>}
      {err && <span className="error-text">{err}</span>}
    </div>
  );
}

export default function Reviews() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    setErr('');
    adm
      .get('/product-reviews')
      .then((r) => setItems(r.items))
      .catch((e) => setErr(admErr(e)));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between">
        <h1>প্রোডাক্ট অনুমোদন</h1>
        <HelpHint title="কীভাবে অনুমোদন করবেন">
          ক্রিয়েটর "জমা দিলে" প্রোডাক্ট এখানে আসে। কভার, নাম, বিবরণ ও দাম দেখুন; "খুলে দেখুন" চেপে অধ্যায়ের ভেতরটাও দেখতে পারবেন। ঠিক থাকলে "অনুমোদন", নইলে কারণসহ "বাতিল"। অনুমোদন না করা পর্যন্ত প্রোডাক্ট দোকানে আসে না।
        </HelpHint>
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
      {items && items.length === 0 && <div className="empty">অপেক্ষায় কোনো প্রোডাক্ট নেই</div>}
      {(items || []).map((x) => (
        <Card key={x.id} x={x} onDone={(reload) => (reload ? load() : setItems((l) => l))} />
      ))}
    </div>
  );
}
