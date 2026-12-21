import { defineStrings } from './define';

export const childrenStrings = defineStrings({
  en: {
    childBirthWeightRange: 'Birth weight must be a number from 0.3 to 10 kg.',
    childBirthHeightRange: 'Birth height must be a number from 20 to 80 cm.',
    childDobOldWarning:
      'This date of birth is over 16 years ago. The vaccine schedule is for children up to 16, so most of its vaccines will show as missed.',
    markNotDoneMsgKeepClinic:
      'The date given is removed and the reminder comes back. The clinic and doctor stay filled in for next time.',
    editDateGiven: 'Edit date given',
    deleteChildProfile: 'Delete child profile',
    deleteChildTitle: 'Delete this child?',
    deleteChildMsg:
      "Their vaccines, growth records and vaccine reminders are deleted. Medicines and dose history stay, with the child's name, and visits stay without the child. This cannot be undone.",
    editMeasurement: 'Edit Measurement',
    deleteMeasurementTitle: 'Delete this reading?',
    deleteMeasurementMsg: 'It is removed from the growth list and the WHO chart.',
  },
  hi: {
    childBirthWeightRange: 'जन्म का वज़न 0.3 से 10 किलो के बीच होना चाहिए।',
    childBirthHeightRange: 'जन्म की लंबाई 20 से 80 सेमी के बीच होनी चाहिए।',
    childDobOldWarning:
      'यह जन्म तिथि 16 साल से ज़्यादा पुरानी है। टीकाकरण सूची 16 साल तक के बच्चों के लिए है, इसलिए ज़्यादातर टीके छूटे हुए दिखेंगे।',
    markNotDoneMsgKeepClinic:
      'दी गई तारीख हट जाएगी और रिमाइंडर फिर से आएगा। क्लिनिक और डॉक्टर की जानकारी अगली बार के लिए रहेगी।',
    editDateGiven: 'दी गई तारीख बदलें',
    deleteChildProfile: 'बच्चे की प्रोफ़ाइल हटाएँ',
    deleteChildTitle: 'इस बच्चे को हटाएँ?',
    deleteChildMsg:
      'इसके टीके, ग्रोथ रिकॉर्ड और टीकों के रिमाइंडर हट जाएँगे। दवाएँ और खुराक का इतिहास बच्चे के नाम के साथ रहेंगे, और विज़िट बिना बच्चे के रहेंगी। इसे वापस नहीं किया जा सकता।',
    editMeasurement: 'माप बदलें',
    deleteMeasurementTitle: 'यह माप हटाएँ?',
    deleteMeasurementMsg: 'यह ग्रोथ सूची और WHO चार्ट से हट जाएगा।',
  },
  mr: {
    childBirthWeightRange: 'जन्मावेळचे वजन 0.3 ते 10 किलो दरम्यान असावे.',
    childBirthHeightRange: 'जन्मावेळची लांबी 20 ते 80 सेमी दरम्यान असावी.',
    childDobOldWarning:
      'ही जन्मतारीख 16 वर्षांपेक्षा जुनी आहे. लसीकरण वेळापत्रक 16 वर्षांपर्यंतच्या मुलांसाठी आहे, त्यामुळे बहुतेक लसी चुकलेल्या दिसतील.',
    markNotDoneMsgKeepClinic:
      'दिलेली तारीख काढली जाईल आणि रिमाइंडर पुन्हा येईल. क्लिनिक आणि डॉक्टरची माहिती पुढच्या वेळेसाठी राहील.',
    editDateGiven: 'दिलेली तारीख बदला',
    deleteChildProfile: 'मुलाची प्रोफाइल हटवा',
    deleteChildTitle: 'या मुलाला हटवायचे?',
    deleteChildMsg:
      'त्याच्या लसी, वाढीच्या नोंदी आणि लसींचे रिमाइंडर हटवले जातील. औषधे आणि डोसचा इतिहास मुलाच्या नावासह राहील, आणि भेटी मुलाशिवाय राहतील. हे पूर्ववत करता येणार नाही.',
    editMeasurement: 'मोजमाप बदला',
    deleteMeasurementTitle: 'हे मोजमाप हटवायचे?',
    deleteMeasurementMsg: 'हे वाढीच्या यादीतून आणि WHO चार्टमधून काढले जाईल.',
  },
});
