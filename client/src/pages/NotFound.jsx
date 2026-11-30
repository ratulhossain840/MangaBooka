// FILE: NotFound.jsx
// PATH: client/src/pages/NotFound.jsx (রিপোতে client/src/pages ফোল্ডারের ভেতরে)
// কাজ: ভুল লিংকে "এই পেজটি নেই" দেখায়।

import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.js';
import '../styles/account.css';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="nf">
      <div className="nf-code">404</div>
      <b style={{ fontSize: 20 }}>{t('errors.pageNotFound')}</b>
      <Link to="/" className="btn btn-primary btn-lg">
        {t('errors.goHome')}
      </Link>
    </div>
  );
}
