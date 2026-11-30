import {LOCALES} from '../nlp/lexicon-loader.js';
const SR=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
const emit=(n,d)=>globalThis.dispatchEvent?.(new CustomEvent(n,{detail:d}));
export const voiceSupported=!!SR;
export function createRecognizer({lang='hi',minConfidence=0.6,onInterim=()=>{}}={}){
  let rec=null,cur=lang;
  return {
    setLang(l){cur=l},
    stop(){rec?.stop()},
    listen(){return new Promise(resolve=>{
      if(!SR){emit('voice:error',{code:'UNSUPPORTED'});return resolve({error:'UNSUPPORTED'})}
      rec=new SR();rec.lang=LOCALES[cur]||'hi-IN';rec.interimResults=true;rec.maxAlternatives=1;
      let text='',confidence=1,error=null;
      rec.onresult=e=>{
        text='';
        for(const r of e.results){text+=r[0].transcript;if(r.isFinal&&r[0].confidence)confidence=r[0].confidence}
        onInterim(text);
      };
      rec.onerror=e=>{error=({'not-allowed':'MIC_DENIED','no-speech':'NO_SPEECH',network:'NETWORK'})[e.error]||'ERROR'};
      rec.onend=()=>{
        text=text.trim();
        if(!error&&!text)error='NO_SPEECH';
        if(!error&&confidence<minConfidence)error='LOW_CONFIDENCE';   // text still returned so UI can offer retry
        if(error){emit('voice:error',{code:error,text});return resolve({error,text,confidence})}
        emit('voice:final',{text,confidence,lang:cur});
        resolve({text,confidence,lang:cur});
      };
      rec.start();
    })}
  };
}