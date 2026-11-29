// FILE: OrderSuccess.jsx
// PATH: client/src/pages/OrderSuccess.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: অর্ডার জমার পর দেখায়: অর্ডার কোড ও (গেস্টের জন্য) সিক্রেট কোড, সেভ করার সতর্কতা। ডাটা আসে location.state থেকে
// ({ orderCode, secret, total, currency }); রিফ্রেশেও ব্রাউজার হিস্ট্রিতে থাকে। সিক্রেট কোড সার্ভার আর দেখাবে না, তাই কপি করে রাখতে বলা হয়।

import { Link, Navigate, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/index.js';
import { toast } from '../components/Toast.jsx';
import '../styles/shop.css';

async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg, 'ok');
  } catch {
    toast(text);
  }
}

export default function OrderSuccess() {
  const { t, fmtMoney } = useI18n();
  const { state } = useLocation();
  if (!state || !state.orderCode) return <Navigate to="/orders" replace />;
  const { orderCode, secret, total, currency } = state;

  const CopyIcon = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 9h10a2 2 0 012 2v9a2 2 0 01-2 2H9a2 2 0 01-2-2v-9a2 2 0 012-2zM5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );

  return (
    <div className="ok-wrap">
      <div className="ok-hero">
        <div className="ok-ring">
          <svg viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="grad-text">{t('order.successTitle')}</h1>
        <p className="muted">{t('order.successSub')}</p>
        {total != null && currency && <span className="ok-amount">{fmtMoney(total, currency)}</span>}
      </div>

      <div className="glow-panel stack">
        <span className="muted small">{t('order.code')}</span>
        <div className="copy-row">
          <div className="code-box">{orderCode}</div>
          <button type="button" className="btn btn-icon" onClick={() => copy(orderCode, t('common.copied'))} aria-label={t('order.copyCode')} title={t('order.copyCode')}>
            {CopyIcon}
          </button>
        </div>

        {secret && (
          <>
            <div className="divider" />
            <span className="muted small">{t('order.secret')}</span>
            <div className="copy-row">
              <div className="code-box">{secret}</div>
              <button type="button" className="btn btn-icon" onClick={() => copy(secret, t('common.copied'))} aria-label={t('order.copySecret')} title={t('order.copySecret')}>
                {CopyIcon}
              </button>
            </div>
            <div className="alert warn small">{t('order.saveWarn')}</div>
            <span className="hint">{t('order.savedOnDevice')}</span>
          </>
        )}
      </div>

      <Link to="/orders" className="btn btn-primary btn-lg btn-block">
        {t('nav.orders')}
      </Link>
      <Link to="/library" className="btn btn-block">
        {t('order.openLibrary')}
      </Link>
    </div>
  );
}
