import { calculateFertilityEstimates, calculatePregnancyProgress, trimesterForWeek } from '../pregnancyEngine.js';
import type { ContentLang } from './disclaimerI18n.js';

export type { ContentLang } from './disclaimerI18n.js';

/** Same shape as WEEKLY_DEVELOPMENT in pregnancyEngine.ts. */
export interface WeeklyDevelopmentEntry {
  size: string;
  summary: string;
  milestone: string;
}

export type WeeklyDevelopmentTable = Record<number, WeeklyDevelopmentEntry>;

export interface LocalizedWeeklyInfo {
  week: number;
  babySizeComparison: string;
  summary: string;
  milestone: string;
}

/**
 * English comes straight from the engine. WEEKLY_DEVELOPMENT is not exported, so it is read
 * through the exported weeklyTimeline, which lists every entry of the table unchanged.
 */
let enTable: WeeklyDevelopmentTable | null = null;
function getEnglishTable(): WeeklyDevelopmentTable {
  if (!enTable) {
    const table: WeeklyDevelopmentTable = {};
    for (const e of calculatePregnancyProgress('2026-01-01', undefined, undefined, '2026-01-01').weeklyTimeline) {
      table[e.week] = { size: e.babySizeComparison, summary: e.summary, milestone: e.milestone };
    }
    enTable = table;
  }
  return enTable;
}

export const WEEKLY_DEVELOPMENT_HI: WeeklyDevelopmentTable = {
  4: { size: 'खसखस का दाना', summary: 'इम्प्लांटेशन पूरा होता है और गर्भ की शुरुआती थैली (जेस्टेशनल सैक) बनती है।', milestone: 'प्रेग्नेंसी टेस्ट से पुष्टि का समय' },
  5: { size: 'तिल का दाना', summary: 'न्यूरल ट्यूब और खून के बहाव की शुरुआती संरचनाएँ बनने लगती हैं।', milestone: 'hCG का शुरुआती बढ़ना और प्रेग्नेंसी विटामिन' },
  6: { size: 'मसूर का दाना', summary: 'दिल की शुरुआती नली (कार्डियक ट्यूब) काम करना शुरू करती है; चेहरे के शुरुआती हिस्से दिखने लगते हैं।', milestone: 'डॉक्टर कहें तो पहला शुरुआती अल्ट्रासाउंड' },
  8: { size: 'राजमा का दाना', summary: 'हाथ-पैर, उँगलियाँ और मुख्य अंग बनते रहते हैं।', milestone: 'पहला एंटीनेटल चेकअप और बेसिक ब्लड टेस्ट' },
  10: { size: 'स्ट्रॉबेरी', summary: 'एम्ब्रियो की अवस्था से भ्रूण (फ़ीटस) की अवस्था शुरू होती है, हाथ-पैर साफ़ दिखने लगते हैं।', milestone: 'रूटीन प्रेग्नेंसी चेकअप' },
  12: { size: 'छोटा नींबू', summary: 'रिफ़्लेक्स शुरू होते हैं; प्लेसेंटा (आँवल) बच्चे को पोषण देता है।', milestone: 'पहले ट्राइमेस्टर का अंत और NT स्कैन का समय (11–13 हफ़्ते)' },
  14: { size: 'बड़ा नींबू', summary: 'दूसरा ट्राइमेस्टर शुरू होता है; बच्चा हल्की-हल्की हलचल करने लगता है।', milestone: 'दूसरा ट्राइमेस्टर शुरू' },
  16: { size: 'एवोकाडो (लगभग अमरूद जितना)', summary: 'हड्डियाँ मज़बूत होती हैं और सुनने की क्षमता विकसित होने लगती है।', milestone: 'ट्राइमेस्टर के बीच डॉक्टर से जाँच' },
  20: { size: 'केला', summary: 'आधा सफ़र पूरा; बच्चे की हलचल महसूस हो सकती है।', milestone: 'एनॉमली / TIFFA स्कैन का समय (18–22 हफ़्ते)' },
  24: { size: 'भुट्टा', summary: 'फेफड़ों में सर्फ़ेक्टेंट बनाने वाली कोशिकाएँ बनती हैं और सोने-जागने का चक्र शुरू होता है।', milestone: 'ग्लूकोज़ टॉलरेंस टेस्ट (OGTT) का समय' },
  28: { size: 'बैंगन', summary: 'तीसरा ट्राइमेस्टर शुरू होता है; बच्चा आँखें खोल और बंद कर सकता है।', milestone: 'तीसरा ट्राइमेस्टर शुरू और Td/Tdap टीके के बारे में डॉक्टर से बात' },
  32: { size: 'नारियल', summary: 'वज़न तेज़ी से बढ़ता है और दिमाग़ का विकास जारी रहता है।', milestone: 'डॉक्टर कहें तो ग्रोथ और डॉप्लर स्कैन' },
  36: { size: 'पपीता', summary: 'बच्चा पेल्विस में नीचे की ओर आ जाता है; फेफड़े और परिपक्व होते हैं।', milestone: 'हर हफ़्ते के चेकअप शुरू' },
  38: { size: 'पेठा (सफ़ेद कद्दू)', summary: 'फ़ुल-टर्म का समय शुरू; अंग जन्म के लिए तैयार हैं।', milestone: 'अर्ली-टर्म से फ़ुल-टर्म की तैयारी' },
  40: { size: 'तरबूज', summary: 'डिलीवरी की अंदाज़न तारीख आ गई है।', milestone: 'डिलीवरी की अंदाज़न तारीख (EDD)' },
};

export const WEEKLY_DEVELOPMENT_MR: WeeklyDevelopmentTable = {
  4: { size: 'खसखशीचा दाणा', summary: 'इम्प्लांटेशन पूर्ण होते आणि गर्भाची सुरुवातीची पिशवी (जेस्टेशनल सॅक) तयार होते.', milestone: 'प्रेग्नन्सी टेस्टने खात्री करण्याची वेळ' },
  5: { size: 'तिळाचा दाणा', summary: 'न्यूरल ट्यूब आणि रक्ताभिसरणाची सुरुवातीची रचना तयार होऊ लागते.', milestone: 'hCG ची सुरुवातीची वाढ आणि प्रेग्नन्सी व्हिटॅमिन' },
  6: { size: 'मसुरीचा दाणा', summary: 'हृदयाची सुरुवातीची नळी (कार्डियक ट्यूब) काम करू लागते; चेहऱ्याचे सुरुवातीचे भाग दिसू लागतात.', milestone: 'डॉक्टरांनी सांगितल्यास पहिली सुरुवातीची सोनोग्राफी' },
  8: { size: 'राजम्याचा दाणा', summary: 'हात-पाय, बोटे आणि मुख्य अवयव तयार होत राहतात.', milestone: 'पहिली अँटिनेटल तपासणी आणि बेसिक ब्लड टेस्ट' },
  10: { size: 'स्ट्रॉबेरी', summary: 'एम्ब्रियोच्या अवस्थेतून गर्भाची (फीटस) अवस्था सुरू होते, हात-पाय स्पष्ट दिसू लागतात.', milestone: 'नेहमीची प्रेग्नन्सी तपासणी' },
  12: { size: 'लहान लिंबू', summary: 'रिफ्लेक्स सुरू होतात; प्लेसेंटा (वार) बाळाला पोषण देते.', milestone: 'पहिल्या ट्रायमेस्टरचा शेवट आणि NT स्कॅनची वेळ (11–13 आठवडे)' },
  14: { size: 'मोठे लिंबू', summary: 'दुसरा ट्रायमेस्टर सुरू होतो; बाळ हलक्या हालचाली करू लागते.', milestone: 'दुसरा ट्रायमेस्टर सुरू' },
  16: { size: 'एवोकॅडो (साधारण पेरूएवढा)', summary: 'हाडे मजबूत होतात आणि ऐकण्याची क्षमता विकसित होऊ लागते.', milestone: 'ट्रायमेस्टरच्या मध्यात डॉक्टरांकडून तपासणी' },
  20: { size: 'केळे', summary: 'अर्धा प्रवास पूर्ण; बाळाच्या हालचाली जाणवू शकतात.', milestone: 'ॲनॉमली / TIFFA स्कॅनची वेळ (18–22 आठवडे)' },
  24: { size: 'मक्याचे कणीस', summary: 'फुफ्फुसांत सर्फॅक्टंट तयार करणाऱ्या पेशी तयार होतात आणि झोप-जागेचे चक्र सुरू होते.', milestone: 'ग्लुकोज टॉलरन्स टेस्ट (OGTT) ची वेळ' },
  28: { size: 'वांगे', summary: 'तिसरा ट्रायमेस्टर सुरू होतो; बाळ डोळे उघडू आणि मिटू शकते.', milestone: 'तिसरा ट्रायमेस्टर सुरू आणि Td/Tdap लसीबद्दल डॉक्टरांशी बोला' },
  32: { size: 'नारळ', summary: 'वजन झपाट्याने वाढते आणि मेंदूचा विकास सुरू राहतो.', milestone: 'डॉक्टरांनी सांगितल्यास ग्रोथ आणि डॉप्लर स्कॅन' },
  36: { size: 'पपई', summary: 'बाळ ओटीपोटात (पेल्विस) खाली सरकते; फुफ्फुसे अधिक परिपक्व होतात.', milestone: 'दर आठवड्याच्या तपासण्या सुरू' },
  38: { size: 'कोहळा', summary: 'फुल-टर्मचा काळ सुरू; अवयव जन्मासाठी तयार आहेत.', milestone: 'अर्ली-टर्म ते फुल-टर्मची तयारी' },
  40: { size: 'कलिंगड', summary: 'डिलिव्हरीची अंदाजे तारीख आली आहे.', milestone: 'अंदाजे डिलिव्हरी तारीख (EDD)' },
};

/** Whole table for a language; unknown languages get English. */
export function getWeeklyDevelopmentTable(lang?: string | null): WeeklyDevelopmentTable {
  if (lang === 'hi') return WEEKLY_DEVELOPMENT_HI;
  if (lang === 'mr') return WEEKLY_DEVELOPMENT_MR;
  return getEnglishTable();
}

/**
 * Weekly guide for a gestational week, chosen the same way as the engine's weeklyInfo
 * (the latest table week at or before the clamped week). Any missing text falls back to English.
 */
export function getWeeklyDevelopment(week: number, lang?: string | null): LocalizedWeeklyInfo {
  const clamped = Math.min(42, Math.max(1, Number.isFinite(week) ? week : 1));
  const en = getEnglishTable();
  const keys = Object.keys(en)
    .map(Number)
    .sort((a, b) => a - b);
  let chosen = keys[0];
  for (const k of keys) {
    if (k <= clamped) chosen = k;
  }
  const base = en[chosen];
  const local = getWeeklyDevelopmentTable(lang)[chosen];
  return {
    week: clamped,
    babySizeComparison: local?.size || base.size,
    summary: local?.summary || base.summary,
    milestone: local?.milestone || base.milestone,
  };
}

/** The weekly timeline (every table week) in the language, same shape as the engine's weeklyTimeline. */
export function getWeeklyTimeline(lang?: string | null): Array<LocalizedWeeklyInfo & { trimester: 1 | 2 | 3 }> {
  return Object.keys(getEnglishTable())
    .map(Number)
    .sort((a, b) => a - b)
    .map((w) => ({ ...getWeeklyDevelopment(w, lang), trimester: trimesterForWeek(w) }));
}

/** estimateDisclaimer text returned by calculatePregnancyProgress, per language. */
export const PREGNANCY_ESTIMATE_DISCLAIMER_I18N: Record<ContentLang, string> = {
  en: calculatePregnancyProgress('2026-01-01', undefined, undefined, '2026-01-01').estimateDisclaimer,
  hi: 'प्रेग्नेंसी के हफ़्ते, डिलीवरी की अंदाज़न तारीख (EDD) और हर हफ़्ते के विकास के नोट्स आम जानकारी वाले अंदाज़े हैं। सही तारीख और देखभाल के लिए हमेशा अपने स्त्री रोग विशेषज्ञ (गायनेकोलॉजिस्ट) की सलाह मानें।',
  mr: 'प्रेग्नन्सीचे आठवडे, अंदाजे डिलिव्हरी तारीख (EDD) आणि दर आठवड्याच्या विकासाच्या नोंदी फक्त सर्वसाधारण अंदाज आहेत. योग्य तारीख आणि काळजीसाठी नेहमी तुमच्या स्त्रीरोगतज्ज्ञांचा (गायनॅकॉलॉजिस्ट) सल्ला घ्या.',
};

/** estimateDisclaimer text returned by calculateFertilityEstimates, per language. */
export const FERTILITY_ESTIMATE_DISCLAIMER_I18N: Record<ContentLang, string> = {
  en: calculateFertilityEstimates('2026-01-01').estimateDisclaimer,
  hi: 'फ़र्टाइल दिन, ओव्यूलेशन और अगले पीरियड की तारीखें सिर्फ़ प्लानिंग के लिए आँकड़ों पर आधारित अंदाज़े हैं, मेडिकल पुष्टि नहीं। जाँच के लिए अपनी गायनेकोलॉजिस्ट से सलाह लें।',
  mr: 'फर्टाइल दिवस, ओव्ह्युलेशन आणि पुढच्या पाळीच्या तारखा फक्त नियोजनासाठी आकडेवारीवर आधारित अंदाज आहेत, वैद्यकीय खात्री नाही. तपासणीसाठी तुमच्या गायनॅकॉलॉजिस्टचा सल्ला घ्या.',
};

export function getPregnancyEstimateDisclaimer(lang?: string | null): string {
  return PREGNANCY_ESTIMATE_DISCLAIMER_I18N[lang === 'hi' || lang === 'mr' ? lang : 'en'];
}

export function getFertilityEstimateDisclaimer(lang?: string | null): string {
  return FERTILITY_ESTIMATE_DISCLAIMER_I18N[lang === 'hi' || lang === 'mr' ? lang : 'en'];
}
