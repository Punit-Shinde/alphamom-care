import { defineStrings } from './define';

export const alphiStrings = defineStrings({
  en: {
    vaxAlreadyGiven: '{vaccine} is already marked as given for {child} on {date}.',
    alphiUnavailableSubtitle: 'Not available here',
  },
  hi: {
    vaxAlreadyGiven: '{child} के लिए {vaccine} पहले ही {date} को दिया गया दर्ज है।',
    alphiUnavailableSubtitle: 'यहाँ उपलब्ध नहीं',
  },
  mr: {
    vaxAlreadyGiven: '{child} साठी {vaccine} आधीच {date} रोजी दिल्याची नोंद आहे.',
    alphiUnavailableSubtitle: 'येथे उपलब्ध नाही',
  },
});
