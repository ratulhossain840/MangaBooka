// FILE: MangaShop.jsx
// PATH: client/src/pages/MangaShop.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: মাঙ্গা শপ। একই শপ পেজের কাঠামো (ShopPage) এখানে, EbookShop.jsx সেটা নিয়ে ই-বুকের জন্য চালায়।
// ShopPage: শিরোনাম + মোট সংখ্যা, স্ক্রলে আটকে থাকা কাচের ফিল্টার বার (খোঁজা, সাজানো, ক্যাটাগরি চিপ), গ্রিড (ইনফিনিট স্ক্রল)।

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n/index.js';
import { useMarket } from '../context/MarketContext.jsx';
import ProductGrid, { useProductList } from '../components/ProductGrid.jsx';
import '../styles/home.css';

const SORTS = ['default', 'new', 'popular', 'price_asc', 'price_desc'];

export function ShopPage({ type }) {
  const { t, fmtNumber } = useI18n();
  const { config } = useMarket();
  const [sp] = useSearchParams(); // হোম থেকে ?q= দিয়ে এলে সরাসরি খোঁজা
  const [text, setText] = useState(sp.get('q') || '');
  const [q, setQ] = useState((sp.get('q') || '').trim());
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState(SORTS.includes(sp.get('sort')) ? sp.get('sort') : 'default');

  // টাইপ করা শেষ হওয়ার একটু পরে খোঁজা
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);

  // ভাষা বদলালেও ক্যাটাগরির key একই থাকে, তাই বাছাই ঠিক থাকে
  const cats = ((config && config.categories) || []).filter((c) => c.type === type);

  const params = { type };
  if (q) params.q = q;
  if (category) params.category = category;
  if (sort !== 'default') params.sort = sort;
  const list = useProductList(params);

  return (
    <div className="stack wide-page" style={{ gap: 16 }}>
      <div className="shop-head">
        <h1 className="grad-text">{t(type === 'manga' ? 'shop.mangaTitle' : 'shop.ebookTitle')}</h1>
        <span className="shop-count">{list.started && !list.error ? t(list.total === 1 ? 'shop.count1' : 'shop.count', { n: fmtNumber(list.total) }) : ''}</span>
      </div>

      <div className="shop-bar">
        <div className="shop-line">
          <div className="search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input className="input" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('common.searchPlaceholder')} aria-label={t('common.search')} />
          </div>
          <select className="select sort-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('shop.sortBy')}>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t('shop.sort.' + s)}
              </option>
            ))}
          </select>
        </div>

        {cats.length > 0 && (
          <div className="chips">
            <button type="button" className={'chip' + (!category ? ' active' : '')} onClick={() => setCategory('')}>
              {t('shop.all')}
            </button>
            {cats.map((c) => (
              <button key={c.key} type="button" className={'chip' + (category === c.key ? ' active' : '')} onClick={() => setCategory(c.key)}>
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <ProductGrid {...list} onLoadMore={list.loadMore} onRetry={list.retry} />
    </div>
  );
}

export default function MangaShop() {
  return <ShopPage type="manga" />;
                                             }
