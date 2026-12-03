// FILE: Cart.jsx
// PATH: client/src/pages/Cart.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: কার্ট পেজ: প্রোডাক্টের তালিকা, সরানো, মোট দাম, চেকআউটে যাওয়া। দেশ/ভাষা বদলে দাম বদলালে সতর্কতা দেখায়।
// যেটা আগে থেকেই লাইব্রেরিতে আছে তাতে "আপনার লাইব্রেরিতে আগেই আছে" লেখা আসে (কিনতে হবে না, সরিয়ে দিন)।

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { content, guest } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import PriceTag from '../components/PriceTag.jsx';
import '../styles/shop.css';

export default function Cart() {
  const { t, fmtMoney, fmtNumber } = useI18n();
  const { ready, loggedIn } = useAuth();
  const cart = useCart();
  const [ownedIds, setOwnedIds] = useState([]);

  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    if (loggedIn) {
      content
        .library()
        .then((r) => live && setOwnedIds((r.items || []).map((i) => i.productId)))
        .catch(() => {});
    } else {
      setOwnedIds(
        guest
          .orders()
          .filter((o) => o.status === 'confirmed')
          .flatMap((o) => (o.items || []).map((i) => i.productId))
      );
    }
    return () => {
      live = false;
    };
  }, [ready, loggedIn]);

  if (cart.count === 0) {
    return (
      <div className="empty">
        <h2>{t('cart.empty')}</h2>
        <span>{t('cart.emptySub')}</span>
        <div className="row">
          <Link to="/manga" className="btn btn-primary">
            {t('nav.manga')}
          </Link>
          <Link to="/ebook" className="btn">
            {t('nav.ebook')}
          </Link>
        </div>
      </div>
    );
  }

  const hasOwned = cart.items.some((i) => ownedIds.includes(i.id));
  const sale = cart.baseTotal > cart.total;

  return (
    <div className="stack wide-page">
      <h1 className="page-title">
        <span className="grad-text">{t('cart.title')}</span> <span className="muted small">({t(cart.count === 1 ? 'cart.items1' : 'cart.items', { n: fmtNumber(cart.count) })})</span>
      </h1>

      {cart.notice === 'marketChanged' && (
        <div className="alert warn row between">
          <span>{t('cart.marketChanged')}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={cart.dismissNotice}>
            {t('common.ok')}
          </button>
        </div>
      )}

      <div className="cart-layout">
        <div className="cart-list">
          {cart.items.map((i) => (
            <div key={i.id} className="cart-item">
              <Link to={'/p/' + i.slug} className="pcard-cover">
                {i.coverUrl && <img src={i.coverUrl} alt="" loading="lazy" />}
              </Link>
              <div className="cart-info">
                <Link to={'/p/' + i.slug} className="t">
                  {i.title}
                </Link>
                <span className="muted small">{t('card.type.' + i.type)}</span>
                <PriceTag price={i.price} size="md" />
                {ownedIds.includes(i.id) && <span className="small" style={{ color: 'var(--warn)' }}>{t('cart.alreadyOwned')}</span>}
              </div>
              <button type="button" className="cart-rm" onClick={() => cart.remove(i.id)} aria-label={t('cart.remove')} title={t('cart.remove')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M6 6l1 14a2 2 0 002 2h6a2 2 0 002-2l1-14M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        <div className="summary-wrap stack">
          <div className="glow-panel summary">
            <div className="total">
              <b>{t('cart.total')}</b>
              <span className="price">
                {sale && <span className="old">{fmtMoney(cart.baseTotal, cart.currency)}</span>}
                <span>{fmtMoney(cart.total, cart.currency)}</span>
              </span>
            </div>
            <span className="hint">{t('cart.digitalNote')}</span>
            {hasOwned ? (
              <div className="alert warn small">{t('cart.alreadyOwned')}</div>
            ) : (
              <Link to="/checkout" className={'btn btn-primary btn-lg btn-block' + (cart.syncing ? ' hidden' : '')}>
                {t('cart.checkout')}
              </Link>
            )}
            {cart.syncing && <div className="spinner" style={{ alignSelf: 'center' }} />}
          </div>
          <Link to="/manga" className="btn btn-ghost btn-block">
            {t('cart.keepShopping')}
          </Link>
        </div>
      </div>
    </div>
  );
      }
