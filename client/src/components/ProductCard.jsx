// FILE: ProductCard.jsx
// PATH: client/src/components/ProductCard.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে)
// কাজ: প্রোডাক্টের কার্ড: কভার (ব্যাজ + নিচে ধরন-ট্যাগ "মাঙ্গা/ই-বুক"), নাম, দাম, বিক্রির ধাপ বা অধ্যায় সংখ্যা।
// স্টাইল global.css এর .pcard*; ধরন-ট্যাগের স্টাইল নিচের TYPE_TAG এ (আলাদা CSS লাগে না)।

import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.js';
import PriceTag from './PriceTag.jsx';

const TYPE_TAG = {
  position: 'absolute',
  left: 6,
  bottom: 6,
  zIndex: 1,
  padding: '2px 8px',
  borderRadius: 999,
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: 0.3,
  color: '#fff',
  background: 'rgba(7, 6, 15, 0.62)',
  border: '1px solid rgba(255, 255, 255, 0.22)',
  WebkitBackdropFilter: 'blur(6px)',
  backdropFilter: 'blur(6px)',
};

export default function ProductCard({ product: p }) {
  const { t, fmtNumber } = useI18n();
  if (!p) return null;

  const meta = p.soldTier
    ? t('card.sold', { n: fmtNumber(p.soldTier) })
    : p.chapterCount > 0
      ? t('card.chapters', { n: fmtNumber(p.chapterCount) })
      : t('card.type.' + p.type);

  return (
    <Link to={'/p/' + p.slug} className="pcard">
      <div className="pcard-cover">
        {p.coverUrl && <img src={p.coverUrl} alt="" loading="lazy" decoding="async" />}
        {p.badges && p.badges.length > 0 && (
          <div className="badges">
            {p.badges.slice(0, 2).map((b) => (
              <span key={b} className={'badge ' + b}>
                {t('card.badge.' + b)}
              </span>
            ))}
          </div>
        )}
        <span style={TYPE_TAG}>{t('card.type.' + p.type)}</span>
      </div>
      <div className="pcard-title">{p.title}</div>
      <PriceTag price={p.price} size="sm" />
      <div className="pcard-meta">{meta}</div>
      {p.textReady === false && <div className="pcard-meta" style={{ color: 'var(--warn)' }}>{t('card.textNotReady')}</div>}
    </Link>
  );
      }
