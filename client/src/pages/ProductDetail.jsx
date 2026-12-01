// FILE: ProductDetail.jsx
// PATH: client/src/pages/ProductDetail.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: প্রোডাক্টের পেজ (/p/:slug ও /product/:slug): কভার, নাম, হেডলাইন, ক্যাপশন, দাম (অফারের কাউন্টডাউনসহ), লাইক/ডিসলাইক (শুধু আসল, লগইন লাগে),
// শেয়ার, "কী জানবেন", বিবরণ, সূচিপত্র, ফরম্যাট, সম্পর্কিত প্রোডাক্ট, আর নিচে আটকানো কেনার বার।
// কেনা থাকলে বার "এখনই পড়ুন" দেখায়; অর্ডার যাচাই চলছে এমন হলে "কনফার্মের অপেক্ষায়"।

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, catalog, content, guest } from '../api.js';
import { useI18n } from '../i18n/index.js';
import { useMarket } from '../context/MarketContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import PriceTag from '../components/PriceTag.jsx';
import ShareButton from '../components/ShareButton.jsx';
import ProductCard from '../components/ProductCard.jsx';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { toast } from '../components/Toast.jsx';
import '../styles/shop.css';

const FORMAT_NAMES = { pdf: 'PDF', epub: 'EPUB' };
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const Svg = ({ d, size = 20 }) => (
  <svg className="ic" width={size} height={size} viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);
const UP = <path d="M7 10v12M15 5.88L14 10h5.83a2 2 0 011.92 2.56l-2.33 8A2 2 0 0117.5 22H4a2 2 0 01-2-2v-8a2 2 0 012-2h2.76a2 2 0 001.79-1.11L12 2a3.13 3.13 0 013 3.88z" />;
const DOWN = <path d="M17 14V2M9 18.12L10 14H4.17a2 2 0 01-1.92-2.56l2.33-8A2 2 0 016.5 2H20a2 2 0 012 2v8a2 2 0 01-2 2h-2.76a2 2 0 00-1.79 1.11L12 22a3.13 3.13 0 01-3-3.88z" />;
const CART = (
  <>
    <path d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.6a2 2 0 002-1.5L20.5 8H6" />
    <circle cx="10" cy="20" r="1.3" />
    <circle cx="17" cy="20" r="1.3" />
  </>
);

// কপিরাইট অভিযোগ (যে কেউ জানাতে পারে): নাম, ইমেইল, বিবরণ, মূল কাজের লিংক (ঐচ্ছিক)
function ReportBox({ productId }) {
  const { t, errMsg } = useI18n();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', email: '', message: '', proof: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await api.post('/api/catalog/product/' + productId + '/report', f);
      setDone(true);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  }
  if (done) return <div className="alert ok small">{t('report.sent')}</div>;
  if (!open) {
    return (
      <button type="button" className="btn btn-sm btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
        {t('report.link')}
      </button>
    );
  }
  return (
    <form className="panel stack" onSubmit={send}>
      <b>{t('report.title')}</b>
      <span className="muted small">{t('report.hint')}</span>
      <div className="field">
        <label htmlFor="rp-n">{t('report.name')}</label>
        <input id="rp-n" className="input" value={f.name} onChange={set('name')} maxLength={80} autoComplete="name" />
      </div>
      <div className="field">
        <label htmlFor="rp-e">{t('report.email')}</label>
        <input id="rp-e" className="input" type="email" value={f.email} onChange={set('email')} maxLength={120} autoComplete="email" />
      </div>
      <div className="field">
        <label htmlFor="rp-m">{t('report.message')}</label>
        <textarea id="rp-m" className="textarea" rows={4} value={f.message} onChange={set('message')} maxLength={2000} />
      </div>
      <div className="field">
        <label htmlFor="rp-p">
          {t('report.proof')} ({t('common.optional')})
        </label>
        <input id="rp-p" className="input" inputMode="url" value={f.proof} onChange={set('proof')} maxLength={400} placeholder="https://…" />
      </div>
      {err && <div className="alert danger small">{err}</div>}
      <div className="row">
        <button type="submit" className="btn btn-primary grow" disabled={busy || f.name.trim().length < 2 || f.message.trim().length < 20 || !f.email.includes('@')}>
          {busy ? t('common.loading') : t('report.send')}
        </button>
        <button type="button" className="btn" onClick={() => setOpen(false)} disabled={busy}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { t, lang, fmtNumber, errMsg } = useI18n();
  const { market, country } = useMarket();
  const { user, ready, loggedIn } = useAuth();
  const cart = useCart();

  const [state, setState] = useState({ loading: true });
  const [mine, setMine] = useState(null); // myReaction
  const [counts, setCounts] = useState({ likes: 0, dislikes: 0 });
  const [owned, setOwned] = useState(false);
  const [busy, setBusy] = useState(false);

  // প্রোডাক্ট আনা (ভাষা/বাজার/লগইন বদলালে আবার; লগইন জানার পরেই, যাতে নিজের লাইক আসে)
  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    setState((s) => (s.data && s.data.product.slug === slug ? s : { loading: true }));
    catalog
      .product(slug)
      .then((r) => {
        if (!live) return;
        setState({ data: r });
        setMine(r.myReaction || null);
        setCounts({ likes: r.product.likes, dislikes: r.product.dislikes });
      })
      .catch((err) => live && setState({ err }));
    return () => {
      live = false;
    };
  }, [slug, lang, market, country, ready, user && user.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = state.data && state.data.product;

  // কেনা আছে কিনা: লগইনে লাইব্রেরি, গেস্টে এই ডিভাইসের অর্ডার
  useEffect(() => {
    if (!p || !ready) return undefined;
    let live = true;
    if (loggedIn) {
      content
        .library()
        .then((r) => live && setOwned((r.items || []).some((i) => i.productId === p.id)))
        .catch(() => {});
    } else {
      setOwned(false);
    }
    return () => {
      live = false;
    };
  }, [p && p.id, ready, loggedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const guestOrder = !loggedIn && p ? guest.orders().find((o) => (o.items || []).some((i) => i.productId === p.id)) : null;
  const guestOwned = !!guestOrder && guestOrder.status === 'confirmed';
  const guestPending = !!guestOrder && guestOrder.status === 'pending';
  const canRead = owned || guestOwned;

  async function react(value) {
    if (!loggedIn) {
      toast(t('product.loginToReact'));
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const r = await catalog.react(p.id, mine === value ? 'none' : value);
      setMine(r.myReaction || null);
      setCounts({ likes: r.likes, dislikes: r.dislikes });
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (state.loading) {
    return (
      <div className="stack">
        <Skeleton h={300} />
        <Skeleton h={26} w="70%" />
        <Skeleton h={18} w="40%" />
        <Skeleton h={90} />
      </div>
    );
  }
  if (state.err) {
    const unavailable = state.err.code === 'not_available_in_market';
    return (
      <div className="empty">
        <b>{unavailable ? t('product.unavailable') : state.err.status === 404 ? t('product.notFound') : errMsg(state.err)}</b>
        <Link to="/" className="btn btn-primary">
          {t('errors.goHome')}
        </Link>
      </div>
    );
  }

  const { related, shareUrl, seller, info } = state.data;
  const inCart = cart.has(p.id);
  const hasToc = Array.isArray(p.toc) && p.toc.length > 0;
  const hasChapters = Array.isArray(p.chapters) && p.chapters.length > 0;

  function buyNow() {
    cart.add(p);
    nav('/checkout');
  }

  const stats = [];
  stats.push(t('card.type.' + p.type));
  if (p.chapterCount > 0) stats.push(t('card.chapters', { n: fmtNumber(p.chapterCount) }));
  if (p.pageCount > 0) stats.push(t('product.pages', { n: fmtNumber(p.pageCount) }));
  if (p.wordCount > 0) stats.push(t('product.words', { n: fmtNumber(p.wordCount) }));
  if (p.soldTier) stats.push(t('card.sold', { n: fmtNumber(p.soldTier) }));

  return (
    <div className="pd wide-page">
      <div className="pd-head">
        <div className="pd-cover">
          {p.coverUrl && <img src={p.coverUrl} alt={p.title} decoding="async" />}
          {p.badges && p.badges.length > 0 && (
            <div className="badges">
              {p.badges.slice(0, 2).map((b) => (
                <span key={b} className={'badge ' + b}>
                  {t('card.badge.' + b)}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="pd-info">
          <h1>{p.title}</h1>
          {seller && (
            <Link to={'/creator/' + seller.username} className="pd-seller">
              <span className="pd-seller-av">{seller.avatar ? <img src={seller.avatar} alt="" /> : <b>{(seller.penName || '?').charAt(0).toUpperCase()}</b>}</span>
              <span className="pd-seller-by">{t('creator.pub.by')}</span>
              <b>{seller.penName}</b>
              {seller.verified && <VerifiedBadge size={16} />}
            </Link>
          )}
          {info && (info.credits.author || info.credits.artist || info.credits.publisher) && (
            <p className="pd-credits small muted">
              {[
                info.credits.author && t('creator.prod.meta.byAuthor', { name: info.credits.author }),
                info.credits.artist && t(p.type === 'manga' ? 'creator.prod.meta.byArtist' : 'creator.prod.meta.byCoAuthor', { name: info.credits.artist }),
                info.credits.publisher && t('creator.prod.meta.byPublisher', { name: info.credits.publisher }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {info && (info.genres.length > 0 || info.contentRating !== 'all' || info.publicationStatus) && (
            <div className="chips">
              {info.genres.map((g) => (
                <span key={g} className="chip">
                  {t('creator.genre.' + g)}
                </span>
              ))}
              {info.contentRating !== 'all' && <span className="chip">{t('creator.prod.meta.rating_' + info.contentRating)}</span>}
              {p.type === 'manga' && info.publicationStatus && <span className="chip">{t('creator.prod.meta.pub_' + info.publicationStatus)}</span>}
            </div>
          )}
          {p.headline && <p className="pd-headline">{p.headline}</p>}
          <PriceTag price={p.price} size="lg" countdown />
          <div className="stats">
            {stats.map((s, i) => (
              <span key={i} className="stat">
                {s}
              </span>
            ))}
          </div>
          <div className="pd-actions">
            <button type="button" className={'btn btn-sm' + (mine === 'like' ? ' btn-primary' : '')} onClick={() => react('like')} disabled={busy}>
              <Svg d={UP} size={17} /> {t('product.like')} {counts.likes > 0 && fmtNumber(counts.likes)}
            </button>
            <button type="button" className={'btn btn-sm' + (mine === 'dislike' ? ' btn-primary' : '')} onClick={() => react('dislike')} disabled={busy}>
              <Svg d={DOWN} size={17} /> {t('product.dislike')} {counts.dislikes > 0 && fmtNumber(counts.dislikes)}
            </button>
            <ShareButton url={shareUrl} title={p.title} text={p.headline || p.caption} className="btn-sm" />
          </div>
          {!loggedIn && <p className="hint">{t('product.loginToReact')}</p>}
        </div>
      </div>

      {p.textReady === false && <div className="alert warn small">{t('card.textNotReady')}</div>}
      {p.caption && <p className="muted">{p.caption}</p>}

      <div className="pd-secs">
        {p.bullets.length > 0 && (
          <section className="pd-sec">
            <h2>{t('product.whatYouLearn')}</h2>
            <ul className="checklist">
              {p.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </section>
        )}

        {(hasToc || hasChapters) && (
          <section className="pd-sec">
            <h2>{t(hasToc ? 'product.toc' : 'product.chapters')}</h2>
            <ol className="toc">
              {hasToc
                ? p.toc.map((x, i) => <li key={i}>{typeof x === 'string' ? x : x && x.title}</li>)
                : p.chapters.map((c) => <li key={c.id}>{c.title || t('reader.chapter', { n: c.number })}</li>)}
            </ol>
          </section>
        )}

        {p.description && (
          <section className="pd-sec full">
            <h2>{t('product.description')}</h2>
            <p>{p.description}</p>
          </section>
        )}

        {p.formats.length > 0 && (
          <section className="pd-sec full">
            <h2>{t('product.formats')}</h2>
            <div className="row wrap">
              {p.formats.map((f) => (
                <span key={f} className="chip">
                  {FORMAT_NAMES[String(f).toLowerCase()] || String(f).toUpperCase()}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>

      <ReportBox productId={p.id} />

      {related && related.length > 0 && (
        <section className="stack">
          <div className="section-head">
            <h2>{t('product.related')}</h2>
          </div>
          <div className="grid">
            {related.slice(0, 6).map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}

      <div className="buybar">
        <div className="buybar-in">
          {canRead ? (
            <>
              <span className="grow muted small">{t('product.inLibrary')}</span>
              <Link to={'/read/' + p.id} className="btn btn-primary btn-lg" style={{ flex: 2 }}>
                {t('product.read')}
              </Link>
            </>
          ) : guestPending ? (
            <>
              <span className="grow muted small">{t('library.waiting')}</span>
              <Link to="/orders" className="btn">
                {t('nav.orders')}
              </Link>
            </>
          ) : (
            <>
              <div className="buy-price">
                <PriceTag price={p.price} size="md" />
              </div>
              <div className="buy-actions">
                {inCart ? (
                  <Link to="/cart" className="btn">
                    <Svg d={CART} />
                    <span className="lbl">{t('product.goToCart')}</span>
                  </Link>
                ) : (
                  <button type="button" className="btn" onClick={() => cart.add(p)} aria-label={t('product.addToCart')}>
                    <Svg d={CART} />
                    <span className="lbl">{t('product.addToCart')}</span>
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={buyNow}>
                  {t('product.buyNow')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
           }
