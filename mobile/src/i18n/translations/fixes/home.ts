import { defineStrings } from './define';

export const homeStrings = defineStrings({
  en: {
    apptForChild: 'For {name}',
    apptPastWarning: 'This date and time has already passed. Check them before saving.',
    apptNoReminder: 'No reminder',
    vitalsBpLabel: 'Blood Pressure',
    confirmDeleteNote: 'Delete this note?',
    confirmDeleteVitals: 'Delete the health record of {date}?',
    confirmDeleteDoctor: 'Delete Dr. {name} from your doctors?',
    editHealthRecord: 'Edit Health Record',
  },
  hi: {
    apptForChild: '{name} के लिए',
    apptPastWarning: 'यह तारीख और समय बीत चुका है। सेव करने से पहले इन्हें जाँच लें।',
    apptNoReminder: 'कोई रिमाइंडर नहीं',
    vitalsBpLabel: 'BP',
    confirmDeleteNote: 'यह नोट डिलीट करें?',
    confirmDeleteVitals: '{date} का हेल्थ रिकॉर्ड डिलीट करें?',
    confirmDeleteDoctor: 'Dr. {name} को आपके डॉक्टरों से डिलीट करें?',
    editHealthRecord: 'हेल्थ रिकॉर्ड बदलें',
  },
  mr: {
    apptForChild: '{name} साठी',
    apptPastWarning: 'ही तारीख आणि वेळ निघून गेली आहे. सेव्ह करण्यापूर्वी ती तपासा.',
    apptNoReminder: 'रिमाइंडर नाही',
    vitalsBpLabel: 'BP',
    confirmDeleteNote: 'ही नोंद डिलीट करायची?',
    confirmDeleteVitals: '{date} चा हेल्थ रेकॉर्ड डिलीट करायचा?',
    confirmDeleteDoctor: 'Dr. {name} यांना तुमच्या डॉक्टरांमधून डिलीट करायचे?',
    editHealthRecord: 'हेल्थ रेकॉर्ड बदला',
  },
});
