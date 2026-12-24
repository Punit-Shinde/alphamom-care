import { defineStrings } from './define';

export const alphiStrings = defineStrings({
  en: {
    vaxAlreadyGiven: '{vaccine} is already marked as given for {child} on {date}.',
    alphiUnavailableSubtitle: 'Not available here',
    voiceOfflineOffer: 'Download this language\'s voice pack so the mic works without internet? It downloads once.',
    voiceOfflineDownload: 'Download',
  },
  hi: {
    vaxAlreadyGiven: '{child} के लिए {vaccine} पहले ही {date} को दिया गया दर्ज है।',
    alphiUnavailableSubtitle: 'यहाँ उपलब्ध नहीं',
    voiceOfflineOffer: 'इस भाषा का वॉइस पैक डाउनलोड करें, ताकि माइक बिना इंटरनेट भी चले? यह एक बार डाउनलोड होता है।',
    voiceOfflineDownload: 'डाउनलोड करें',
  },
  mr: {
    vaxAlreadyGiven: '{child} साठी {vaccine} आधीच {date} रोजी दिल्याची नोंद आहे.',
    alphiUnavailableSubtitle: 'येथे उपलब्ध नाही',
    voiceOfflineOffer: 'या भाषेचा व्हॉइस पॅक डाउनलोड करायचा, म्हणजे माइक इंटरनेटशिवायही चालेल? हे एकदाच डाउनलोड होते.',
    voiceOfflineDownload: 'डाउनलोड करा',
  },
});
