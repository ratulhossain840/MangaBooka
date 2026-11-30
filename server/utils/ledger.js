// FILE: ledger.js
// PATH: server/utils/ledger.js (রিপোতে server/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: বিক্রির হিসাবের খাতা (ledger)। প্রতিটি কনফার্ম হওয়া অর্ডারের প্রতিটি আইটেমের জন্য একটি লাইন লেখা হয় — ক্রিয়েটরের প্রোডাক্ট হলে ৭০% ক্রিয়েটরের, ৩০% মালিকের; নিজের প্রোডাক্ট হলে ১০০% মালিকের।
// নিয়ম (গোলমাল এড়াতে): সব টাকা পূর্ণসংখ্যায় "ছোট একক"-এ (BDT = পয়সা, USD = সেন্ট), দশমিকের ভুল হয় না। ক্রিয়েটরের অংশ = নিচের দিকে গোল (floor), বাকি সব (ভগ্নাংশসহ) মালিকের।
//   ফলে সবসময়: গ্রস = ক্রিয়েটরের অংশ + মালিকের অংশ (এক পয়সাও এদিক-ওদিক হয় না)।
// লাইনের আইডি = অর্ডারআইডি_প্রোডাক্টআইডি, তাই একই লাইন দুইবার লেখা যায় না (idempotent)। মুছা/বদলানো হয় না — শুধু যোগ হয়।

export const CREATOR_PERCENT = 70;

// দামকে (টাকা বা ডলার, দশমিকসহ) ছোট এককে পূর্ণসংখ্যা করে
export const toMinor = (major) => Math.round(Number(major) * 100);

export function splitMinor(grossMinor, hasSeller) {
  const gross = Math.round(grossMinor);
  if (!hasSeller) return { gross, creator: 0, owner: gross };
  const creator = Math.floor((gross * CREATOR_PERCENT) / 100);
  return { gross, creator, owner: gross - creator };
}

// বাংলাদেশ সময়ে (UTC+6) মাসের চাবি, যেমন 2026-11 (পেআউটের মাস ঠিক করতে)
export const monthKey = (d = new Date()) => new Date(d.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 7);

// একটি অর্ডারের সব আইটেমের লাইন বানায় (লেখা হয় admin.js এর confirm লেনদেনের ভেতরে)
export function ledgerLines(orderId, order, at = new Date()) {
  return (order.items || []).map((it) => {
    const sellerId = it.sellerId || null;
    const s = splitMinor(toMinor(it.price), !!sellerId);
    return {
      id: `${orderId}_${it.productId}`,
      data: {
        orderId,
        orderCode: order.orderCode,
        productId: it.productId,
        title: it.title || '',
        sellerId,
        currency: order.currency,
        gross: s.gross,
        creatorShare: s.creator,
        ownerShare: s.owner,
        month: monthKey(at),
        payoutId: null, // মাসিক পেআউট করলে এখানে পেআউটের আইডি বসবে (M5)
      },
    };
  });
}
