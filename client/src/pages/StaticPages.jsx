// FILE: StaticPages.jsx
// PATH: client/src/pages/StaticPages.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: তথ্যের পেজ: কীভাবে কিনবেন, আমাদের সম্পর্কে, প্রশ্নোত্তর, শর্ত, গোপনীয়তা, টাকা ফেরত, যোগাযোগ।
// লেখা সব i18n ফাইলের pages.* থেকে আসে (৬ ভাষায়)। App.jsx প্রতিটি রুটে page="howto|about|faq|terms|privacy|refund|contact" দেয়।
// শর্ত/গোপনীয়তা/ফেরতের লেখা ডিফল্ট খসড়া, মালিককে দেখে ঠিক করতে হবে (ভাষা ফাইলে)।

import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.js';
import NotFound from './NotFound.jsx';
import '../styles/account.css';

const PAGES = ['howto', 'about', 'faq', 'terms', 'privacy', 'refund', 'creatorTerms', 'creatorHelp', 'contact'];
const PATHS = { howto: '/how-to', about: '/about', faq: '/faq', terms: '/terms', privacy: '/privacy', refund: '/refund', creatorTerms: '/creator-terms', creatorHelp: '/creator-help', contact: '/contact' };
const asList = (v) => (Array.isArray(v) ? v : []);

export default function StaticPages({ page }) {
  const { t } = useI18n();
  if (!PAGES.includes(page)) return <NotFound />;
  const key = 'pages.' + page;

  let body;
  if (page === 'howto') {
    body = (
      <ol className="info-steps">
        {asList(t(key + '.steps')).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    );
  } else if (page === 'faq' || page === 'creatorHelp') {
    body = (
      <div className="stack">
        {asList(t(key + '.items')).map((it, i) => (
          <details key={i} className="faq-item">
            <summary>{it.q}</summary>
            <p className="muted">{it.a}</p>
          </details>
        ))}
      </div>
    );
  } else if (page === 'terms' || page === 'privacy' || page === 'refund' || page === 'creatorTerms') {
    body = (
      <ul className="info-list">
        {asList(t(key + '.items')).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    );
  } else {
    body = (
      <div className="stack">
        <p>{t(key + '.body')}</p>
        {page === 'contact' && (
          <Link to="/support" className="btn btn-primary">
            {t('nav.support')}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="info">
      <h1 className="grad-text">{t(key + '.title')}</h1>
      {body}
      {page === 'terms' && (
        <p className="muted small">
          {t('pages.terms.creatorNote')} <Link to="/creator-terms">{t('pages.creatorTerms.title')}</Link>
        </p>
      )}
      {page === 'creatorHelp' && (
        <Link to="/support" className="btn">
          {t('nav.support')}
        </Link>
      )}
      <div className="divider" />
      <div className="row wrap">
        {PAGES.filter((p) => p !== page).map((p) => (
          <Link key={p} to={PATHS[p]} className="chip">
            {t('pages.' + p + '.title')}
          </Link>
        ))}
      </div>
    </div>
  );
    }
