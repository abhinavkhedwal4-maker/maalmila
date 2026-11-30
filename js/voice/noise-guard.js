export const PROMPTS = {
  hi: {
    NO_SPEECH: 'Mujhe kuch sunai nahi diya, ek baar phir boliye.',
    LOW_CONFIDENCE: 'Thoda shor hai, ek baar phir bolo.',
    MIC_DENIED: 'Mic band hai. Browser permission dein ya neeche type karein.',
    NETWORK: 'Chrome voice ke liye internet chahiye. Aap neeche type bhi kar sakte hain.',
    UNSUPPORTED: 'Is browser mein voice support nahi hai. Kripya neeche type karein.',
    ERROR: 'Aawaz samajh nahi aayi. Ek baar phir koshish karein ya type karein.',
    FALLBACK_HINT: 'Do baar dikkat aayi — upar se bhasha badlein ya neeche typed box mein likhein.'
  },
  en: {
    NO_SPEECH: 'I did not hear anything. Please speak again.',
    LOW_CONFIDENCE: 'There is background noise. Please say that once more.',
    MIC_DENIED: 'Microphone permission denied. Enable mic or use the typed box below.',
    NETWORK: 'Chrome speech recognition requires internet. You can type below instead.',
    UNSUPPORTED: 'Voice is not supported in this browser. Please use the typed box below.',
    ERROR: 'Could not capture voice clearly. Please retry or type below.',
    FALLBACK_HINT: 'Multiple retries failed — try switching language or typing in the box below.'
  },
  kn: {
    NO_SPEECH: 'ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ, ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.',
    LOW_CONFIDENCE: 'ಸ್ವಲ್ಪ ಶಬ್ದ ಇದೆ, ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ.',
    MIC_DENIED: 'ಮೈಕ್ ಅನುಮತಿ ಇಲ್ಲ. ಅನುಮತಿ ಕೊಡಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    NETWORK: 'ವಾಯ್ಸ್‌ಗೆ ಇಂಟರ್ನೆಟ್ ಬೇಕು. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಬಹುದು.',
    UNSUPPORTED: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ವಾಯ್ಸ್ ಇಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    ERROR: 'ಧ್ವನಿ ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    FALLBACK_HINT: 'ಭಾಷೆ ಬದಲಿಸಿ ಅಥವಾ ಕೆಳಗಿನ ಬಾಕ್ಸ್‌ನಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ.'
  },
  te: {
    NO_SPEECH: 'ఏమీ వినిపించలేదు, దయచేసి మళ్ళీ చెప్పండి.',
    LOW_CONFIDENCE: 'కొంచెం శబ్దం ఉంది, మళ్ళీ చెప్పండి.',
    MIC_DENIED: 'మైక్ అనుమతి లేదు. అనుమతి ఇవ్వండి లేదా క్రింద టైప్ చేయండి.',
    NETWORK: 'వాయిస్ కోసం ఇంటర్నెట్ అవసరం. క్రింద టైప్ చేయవచ్చు.',
    UNSUPPORTED: 'ఈ బ్రౌజర్‌లో వాయిస్ లేదు. క్రింద టైప్ చేయండి.',
    ERROR: 'మాట స్పష్టంగా లేదు, మళ్ళీ ప్రయత్నించండి లేదా టైప్ చేయండి.',
    FALLBACK_HINT: 'భాష మార్చండి లేదా క్రింద టైప్ చేయండి.'
  },
  ta: {
    NO_SPEECH: 'ஒன்றும் கேட்கவில்லை, தயவுசெய்து மீண்டும் சொல்லுங்கள்.',
    LOW_CONFIDENCE: 'சற்று சத்தம் உள்ளது, மீண்டும் சொல்லுங்கள்.',
    MIC_DENIED: 'மைக் அனுமதி இல்லை. அனுமதி தரவும் அல்லது கீழே தட்டச்சு செய்யவும்.',
    NETWORK: 'குரலுக்கு இணையம் தேவை. கீழே தட்டச்சு செய்யலாம்.',
    UNSUPPORTED: 'இந்த உலாவியில் குரல் ஆதரவு இல்லை. கீழே தட்டச்சு செய்யவும்.',
    ERROR: 'குரல் தெளிவாக இல்லை, மீண்டும் முயற்சிக்கவும் அல்லது தட்டச்சு செய்யவும்.',
    FALLBACK_HINT: 'மொழியை மாற்றவும் அல்லது கீழே தட்டச்சு செய்யவும்.'
  },
  mr: {
    NO_SPEECH: 'काहीही ऐकू आले नाही, कृपया पुन्हा बोला.',
    LOW_CONFIDENCE: 'थोडा आवाज आहे, पुन्हा एकदा बोला.',
    MIC_DENIED: 'माइक परवानगी नाही. परवानगी द्या किंवा खाली टाइप करा.',
    NETWORK: 'व्हॉइससाठी इंटरनेट लागते. खाली टाइप करू शकता.',
    UNSUPPORTED: 'या ब्राउझरमध्ये व्हॉइस नाही. कृपया खाली टाइप करा.',
    ERROR: 'आवाज नीट समजला नाही, पुन्हा प्रयत्न करा किंवा टाइप करा.',
    FALLBACK_HINT: 'भाषा बदला किंवा खालील बॉक्समध्ये टाइप करा.'
  },
  bn: {
    NO_SPEECH: 'কিছু শোনা যায়নি, দয়া করে আবার বলুন।',
    LOW_CONFIDENCE: 'একটু শব্দ হচ্ছে, আরেকবার বলুন।',
    MIC_DENIED: 'মাইক অনুমতি নেই। অনুমতি দিন বা নিচে টাইপ করুন।',
    NETWORK: 'ভয়েসের জন্য ইন্টারনেট দরকার। নিচে টাইপ করতে পারেন।',
    UNSUPPORTED: 'এই ব্রাউজারে ভয়েস নেই। অনুগ্রহ করে নিচে টাইপ করুন।',
    ERROR: 'কথা স্পষ্ট শোনা যায়নি, আবার চেষ্টা করুন বা টাইপ করুন।',
    FALLBACK_HINT: 'ভাষা বদলান অথবা নিচের বক্সে টাইপ করুন।'
  },
  gu: {
    NO_SPEECH: 'કંઈ સંભળાયું નહીં, મહેરબાની કરીને ફરી બોલો.',
    LOW_CONFIDENCE: 'થોડો અવાજ છે, ફરીથી બોલો.',
    MIC_DENIED: 'માઇકની મંજૂરી નથી. મંજૂરી આપો અથવા નીચે ટાઇપ કરો.',
    NETWORK: 'વોઇસ માટે ઇન્ટરનેટ જરૂરી છે. નીચે ટાઇપ કરી શકો છો.',
    UNSUPPORTED: 'આ બ્રાઉઝરમાં વોઇસ સપોર્ટ નથી. નીચે ટાઇપ કરો.',
    ERROR: 'અવાજ સ્પષ્ટ સમજાયો નહીં, ફરી પ્રયાસ કરો અથવા ટાઇપ કરો.',
    FALLBACK_HINT: 'ભાષા બદલો અથવા નીચે ટાઇપ કરો.'
  }
};

/**
 * Map a recognizer error code to a user-friendly prompt in the active language and fallback suggestion.
 * @param {string} code
 * @param {{ lang?: string, failures?: number, text?: string }} [opts]
 * @returns {{ code: string, message: string, suggestFallback: boolean, switchToTyped: boolean, partialText: string }}
 */
export function mapVoiceError(code, { lang = 'hi', failures = 1, text = '' } = {}) {
  const eff = lang === 'auto' ? 'hi' : lang;
  const pack = PROMPTS[eff] || PROMPTS.hi;
  const base = pack[code] || pack.ERROR;
  const suggestFallback = failures >= 2 || code === 'MIC_DENIED' || code === 'UNSUPPORTED';
  const switchToTyped = code === 'UNSUPPORTED' || code === 'MIC_DENIED';
  const message = failures >= 2 && code !== 'UNSUPPORTED' && code !== 'MIC_DENIED'
    ? `${base} ${pack.FALLBACK_HINT}`
    : base;

  return {
    code,
    message,
    suggestFallback,
    switchToTyped,
    partialText: text || ''
  };
}

/**
 * Stateful noise/error guard that tracks consecutive voice failures per input session.
 * @returns {{ recordError: (code: string, opts?: { lang?: string, text?: string }) => object, reset: () => void, failures: () => number }}
 */
export function createNoiseGuard() {
  let count = 0;
  return {
    recordError(code, opts = {}) {
      count++;
      return mapVoiceError(code, { ...opts, failures: count });
    },
    reset() {
      count = 0;
    },
    failures() {
      return count;
    }
  };
}
