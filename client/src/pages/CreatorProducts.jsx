// FILE: CreatorProducts.jsx
// PATH: client/src/pages/CreatorProducts.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ক্রিয়েটরের "আমার প্রোডাক্ট" তালিকা (/creator/products): প্রতিটির কভার, নাম, অবস্থা (খসড়া / যাচাইয়ে / প্রকাশিত / বাতিল), অধ্যায় ও বিক্রি।
// শুধু অনুমোদিত ক্রিয়েটর (সার্ভার না হলে ত্রুটি দেয়)। নতুন প্রোডাক্ট বানাতে /creator/products/new।

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import '../styles/account.css';
import '../styles/creator.css';

const COLOR = { draft: 'var(--text-3)', review: 'var(--warn)', approved: 'var(--ok)', rejected: 'var(--danger)' };

export default function CreatorProducts() {
  const { t, errMsg, fmtNumber } = useI18n();
  const { ready, loggedIn } = useAuth();
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback(() => {
    setErr(null);
    api
      .get('/api/creator/products', { auth: 'required' })
      .then((r) => setItems(r.items))
      .catch((e) => setErr(e));
  }, []);

  useEffect(() => {
    if (ready && loggedIn) load();
  }, [ready, loggedIn, load]);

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

  return (
    <div className="cr">
      <div className="cr-head">
        <h1 className="grad-text">{t('creator.prod.myProducts')}</h1>
        <Link to="/creator/products/new" className="btn btn-primary">
          + {t('creator.prod.newProduct')}
        </Link>
      </div>
      <Link to="/creator" className="small">
        ← {t('creator.title')}
      </Link>

      {err && (
        <div className="empty">
          <span>{errMsg(err)}</span>
          <button type="button" className="btn" onClick={load}>
            {t('common.retry')}
          </button>
        </div>
      )}
      {!items && !err && (
        <div className="page-loading">
          <div className="spinner" />
        </div>
      )}
      {items && items.length === 0 && (
        <div className="empty">
          <b>{t('creator.prod.none')}</b>
          <span>{t('creator.prod.noneSub')}</span>
          <Link to="/creator/products/new" className="btn btn-primary">
            {t('creator.prod.newProduct')}
          </Link>
        </div>
      )}
      {(items || []).map((p) => (
        <Link key={p.id} to={'/creator/products/' + p.id} className="cp-item" style={{ '--c': COLOR[p.approval] }}>
          <div className="cp-cover">{p.coverUrl ? <img src={p.coverUrl} alt="" loading="lazy" /> : t('creator.prod.noCover')}</div>
          <div className="cp-info">
            <b>{p.text.title || '—'}</b>
            <span className="muted small">
              {t('card.type.' + p.type)} · {t('creator.prod.chaptersN', { n: fmtNumber(p.chapterCount) })} · {t('creator.prod.soldN', { n: fmtNumber(p.sold) })}
            </span>
            <span>
              <span className="ord-st" style={{ '--c': COLOR[p.approval] }}>
                {t('creator.prod.status.' + p.approval)}
              </span>
            </span>
            {p.approval === 'rejected' && p.rejectReason && <span className="small" style={{ color: 'var(--danger)' }}>{p.rejectReason}</span>}
          </div>
        </Link>
      ))}
    </div>
  );
}
