// FILE: ChapterManager.jsx
// PATH: client/src/components/ChapterManager.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের প্রোডাক্টের অধ্যায় (chapter) যোগ/বদল/মোছা। মাঙ্গা: একসাথে অনেক পেজ-ছবি বাছলে নামের ক্রমে একটার পর একটা আপলোড হয়, ↑↓ দিয়ে ক্রম বদলানো ও ✕ দিয়ে বাদ দেওয়া যায়।
// ই-বুক: পুরো লেখা এক ঘরে লিখুন/পেস্ট করুন (অনুচ্ছেদের মাঝে ফাঁকা লাইন), পেজ নিজে ভাগ হয়ে যায়। লেখা শুধু প্রোডাক্টের মূল ভাষায়; অন্য ভাষা অনুবাদে আসে।
// সার্ভার: /api/creator/products/:id/chapters (অনুমোদিত ক্রিয়েটর)। অধ্যায় বদলালে অনুমোদিত প্রোডাক্ট আবার যাচাইয়ে ফেরে।

import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { toast } from './Toast.jsx';
import { uploadCreatorImage } from '../utils/image.js';

const PAGE_CHARS = 1500;

// লেখাকে পেজে ভাগ: অনুচ্ছেদ ধরে ভরে, লম্বা অনুচ্ছেদ ফাঁকা জায়গায় কাটে
export function splitPages(text, limit = PAGE_CHARS) {
  const paras = String(text || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  let cur = '';
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
  };
  for (let p of paras) {
    while (p.length > limit) {
      let cut = p.lastIndexOf(' ', limit);
      if (cut < limit * 0.5) cut = limit;
      if (cur) push();
      out.push(p.slice(0, cut).trim());
      p = p.slice(cut).trim();
    }
    if (!p) continue;
    if (cur && cur.length + p.length + 2 > limit) push();
    cur = cur ? cur + '\n\n' + p : p;
  }
  push();
  return out;
}

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

function Editor({ product, chapterId, nextNumber, onClose, onSaved }) {
  const { t, errMsg, fmtNumber } = useI18n();
  const isManga = product.type === 'manga';
  const fileRef = useRef(null);
  const [loading, setLoading] = useState(!!chapterId);
  const [number, setNumber] = useState(String(nextNumber));
  const [title, setTitle] = useState('');
  const [pages, setPages] = useState([]); // মাঙ্গা: ছবির লিংক
  const [text, setText] = useState(''); // ই-বুক
  const [up, setUp] = useState(null); // { done, total, failed }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!chapterId) return;
    let live = true;
    api
      .get(`/api/creator/products/${product.id}/chapters/${chapterId}`, { auth: 'required' })
      .then((c) => {
        if (!live) return;
        setNumber(String(c.number || 1));
        setTitle(c.title || '');
        setPages(c.pages || []);
        setText((c.texts || []).join('\n\n'));
        setLoading(false);
      })
      .catch((e) => {
        if (!live) return;
        setErr(errMsg(e));
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [chapterId, product.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pickFiles(e) {
    const files = Array.from(e.target.files || []).sort(byName);
    e.target.value = '';
    if (!files.length) return;
    const room = 500 - pages.length;
    const list = files.slice(0, Math.max(0, room));
    setUp({ done: 0, total: list.length, failed: 0 });
    let failed = 0;
    let lastErr = '';
    const got = [];
    for (let i = 0; i < list.length; i++) {
      try {
        const r = await uploadCreatorImage(list[i], { max: 1600, quality: 0.82 });
        got.push(r.url);
      } catch (ex) {
        failed++;
        lastErr = errMsg(ex);
      }
      setUp({ done: i + 1, total: list.length, failed });
    }
    setPages((p) => [...p, ...got]);
    setUp(failed ? { done: list.length, total: list.length, failed, why: lastErr } : null);
  }

  const move = (i, d) =>
    setPages((p) => {
      const j = i + d;
      if (j < 0 || j >= p.length) return p;
      const q = p.slice();
      [q[i], q[j]] = [q[j], q[i]];
      return q;
    });

  const numVal = Number(number);
  const numOk = Number.isInteger(numVal) && numVal >= 1 && numVal <= 9999;
  const est = isManga ? pages.length : splitPages(text).length;
  const hasBody = est > 0;
  const uploading = !!(up && up.done < up.total);

  async function save() {
    setErr('');
    if (!numOk || !hasBody || busy || uploading) return;
    setBusy(true);
    try {
      const body = { number: numVal, title: title.trim() };
      if (isManga) body.pages = pages;
      else body.texts = splitPages(text);
      const base = `/api/creator/products/${product.id}/chapters`;
      if (chapterId) await api.put(`${base}/${chapterId}`, body, { auth: 'required' });
      else await api.post(base, body, { auth: 'required' });
      toast(t('creator.prod.ch.saved'), 'ok');
      onSaved();
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="page-loading" style={{ minHeight: 100 }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="ch-edit stack">
      <div className="row" style={{ gap: 10, alignItems: 'flex-end' }}>
        <div className="field" style={{ width: 96, flex: 'none' }}>
          <label htmlFor="chn">{t('creator.prod.ch.number')}</label>
          <input id="chn" className="input" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} />
        </div>
        <div className="field grow">
          <label htmlFor="cht">
            {t('creator.prod.ch.title')} ({t('common.optional')})
          </label>
          <input id="cht" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </div>
      </div>
      {!numOk && <span className="error-text">{t('creator.prod.ch.number')}: 1–9999</span>}

      {isManga ? (
        <>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={pickFiles} />
          <button type="button" className="btn" disabled={uploading || pages.length >= 500} onClick={() => fileRef.current && fileRef.current.click()}>
            {uploading ? t('creator.prod.ch.uploadingN', { done: fmtNumber(up.done), total: fmtNumber(up.total) }) : t('creator.prod.ch.addPages')}
          </button>
          <span className="hint">{t('creator.prod.ch.pagesHint')}</span>
          {up && !uploading && up.failed > 0 && <span className="error-text">{t('creator.prod.ch.failedN', { n: fmtNumber(up.failed) })}{up.why ? ' — ' + up.why : ''}</span>}
          {pages.length === 0 && !uploading && <span className="muted small">{t('creator.prod.ch.noPages')}</span>}
          <div className="pg-grid">
            {pages.map((u, i) => (
              <div key={u + i} className="pg">
                <img src={u} alt="" loading="lazy" />
                <span className="pg-n">{fmtNumber(i + 1)}</span>
                <div className="pg-act">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('creator.prod.ch.moveUp')}>
                    ↑
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === pages.length - 1} aria-label={t('creator.prod.ch.moveDown')}>
                    ↓
                  </button>
                  <button type="button" onClick={() => setPages((p) => p.filter((_, k) => k !== i))} aria-label={t('creator.prod.ch.removePage')}>
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="field">
          <label htmlFor="cbody">{t('creator.prod.ch.text')}</label>
          <textarea id="cbody" className="textarea" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="hint">{t('creator.prod.ch.textHint')}</span>
        </div>
      )}
      <span className="muted small">{t('creator.prod.pagesN', { n: fmtNumber(est) })}</span>

      {err && <div className="alert danger small">{err}</div>}
      <div className="row">
        <button type="button" className="btn btn-primary grow" disabled={busy || uploading || !numOk || !hasBody} onClick={save}>
          {busy ? t('common.loading') : t('creator.prod.ch.save')}
        </button>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}

export default function ChapterManager({ product, onChanged }) {
  const { t, errMsg, fmtNumber } = useI18n();
  const [editing, setEditing] = useState(null); // null | { id: string|null }
  const [err, setErr] = useState('');
  const chapters = product.chapters || [];
  const nextNumber = chapters.reduce((m, c) => Math.max(m, c.number || 0), 0) + 1;

  async function reload() {
    try {
      const r = await api.get('/api/creator/products/' + product.id, { auth: 'required' });
      onChanged(r.product);
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  async function remove(c) {
    if (!window.confirm(t('creator.prod.ch.confirmDelete'))) return;
    setErr('');
    try {
      await api.del(`/api/creator/products/${product.id}/chapters/${c.id}`, { auth: 'required' });
      await reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  return (
    <section className="panel stack">
      <div className="row between">
        <b className="step-head">{t('creator.prod.chaptersTitle')}</b>
        {!editing && (
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing({ id: null })}>
            + {t('creator.prod.ch.add')}
          </button>
        )}
      </div>

      {editing ? (
        <Editor
          key={editing.id || 'new'}
          product={product}
          chapterId={editing.id}
          nextNumber={nextNumber}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      ) : (
        <>
          {chapters.length === 0 && <span className="muted small">{t('creator.prod.noChapters')}</span>}
          {chapters.map((c) => (
            <div key={c.id} className="ch-row">
              <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <b>{fmtNumber(c.number)}.</b> {c.title || '—'}
                <span className="muted small"> · {t('creator.prod.pagesN', { n: fmtNumber(c.pageCount) })}</span>
              </span>
              <button type="button" className="btn btn-sm" onClick={() => setEditing({ id: c.id })}>
                {t('creator.prod.ch.edit')}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => remove(c)}>
                {t('common.remove')}
              </button>
            </div>
          ))}
        </>
      )}
      {err && <span className="error-text">{err}</span>}
    </section>
  );
}
