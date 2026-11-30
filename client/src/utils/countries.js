// FILE: countries.js
// PATH: client/src/utils/countries.js (রিপোতে client/src/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: পৃথিবীর সব দেশের ISO কোড; নাম ব্যবহারকারীর ভাষায় (ব্রাউজারের Intl.DisplayNames) দেখায়। ক্রিয়েটরের দেশ বাছাইয়ে লাগে।

export const ALL_COUNTRIES =
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');

const LOCALES = { bn: 'bn', en: 'en', ja: 'ja', zh: 'zh', ms: 'ms', es: 'es' };

export function countryName(code, lang = 'en') {
  try {
    const dn = new Intl.DisplayNames([LOCALES[lang] || 'en'], { type: 'region' });
    return dn.of(code) || code;
  } catch {
    return code;
  }
}

// দেশের নাম অনুযায়ী সাজানো তালিকা [{code, name}]
export function countryList(lang = 'en') {
  let collator;
  try {
    collator = new Intl.Collator(LOCALES[lang] || 'en');
  } catch {
    collator = { compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0) };
  }
  return ALL_COUNTRIES.map((code) => ({ code, name: countryName(code, lang) })).sort((a, b) => collator.compare(a.name, b.name));
}
