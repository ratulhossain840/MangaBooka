// FILE: VerifiedBadge.jsx
// PATH: client/src/components/VerifiedBadge.jsx (রিপোতে client/src/components ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ভেরিফাইড ক্রিয়েটরের নীল-গোলাপি টিক ব্যাজ। প্রোফাইল ও প্রোডাক্ট পেজে নামের পাশে বসে। ব্যাজ শুধু মালিক অ্যাডমিন থেকে দেন।

import { useI18n } from '../i18n/index.js';

export default function VerifiedBadge({ size = 18 }) {
  const { t } = useI18n();
  return (
    <span className="vbadge" title={t('creator.verified')} role="img" aria-label={t('creator.verified')} style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id="vbg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5cc8ff" />
            <stop offset="1" stopColor="#c46bff" />
          </linearGradient>
        </defs>
        <path
          fill="url(#vbg)"
          d="M12 1.8l2.6 1.9 3.2-.1 1 3 2.6 1.9-1 3 1 3-2.6 1.9-1 3-3.2-.1L12 22.2l-2.6-1.9-3.2.1-1-3-2.6-1.9 1-3-1-3 2.6-1.9 1-3 3.2.1z"
        />
        <path d="M8 12.3l2.7 2.7 5.3-5.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
    }
