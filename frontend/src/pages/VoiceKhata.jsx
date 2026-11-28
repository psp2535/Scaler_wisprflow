import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Check, X, Volume2, Play, MessageCircle, Keyboard, Sparkles } from 'lucide-react';
import api from '../services/api';

/**
 * Bolo Khata - voice-first bookkeeping screen.
 * Hold the mic, speak the sale, hear it read back, say "haan".
 * Speech-to-text and text-to-speech run in the browser (no API key).
 */

const LANGS = [
  { code: 'hi', label: 'हिंदी', speech: 'hi-IN' },
  { code: 'te', label: 'తెలుగు', speech: 'te-IN' },
  { code: 'en', label: 'English', speech: 'en-IN' }
];

const SAMPLES = {
  hi: ['शर्मा जी दो किलो चीनी एक अमूल दूध उधार में', 'रमेश ट्रेडर्स से आया बीस किलो आटा', 'बिजली का बिल 1200 दिया', 'आज का प्रॉफिट कितना हुआ', 'इस हफ्ते की बिक्री', 'चीनी कितनी बची है', 'कुल उधार कितना है', 'सबसे ज्यादा क्या बिका', 'क्या खत्म होने वाला है', 'शर्मा जी को याद दिलाओ', 'दुकान बंद'],
  te: ['రవి గారికి రెండు కిలో బియ్యం అప్పు', 'ఈరోజు లాభం ఎంత', 'ఈ వారం అమ్మకాలు ఎంత', 'బియ్యం ఎంత ఉంది', 'రవి గారి బాకీ ఎంత', 'ఏమి అయిపోతుంది', 'దుకాణం బంద్'],
  en: ['Two kg sugar and one bread cash', 'Fatima ji one litre mustard oil on credit', 'What is today\'s profit', 'Sales this week', 'How much sugar is left', 'Total credit due', 'What sold the most', 'What is running low', 'Close shop']
};

const UI = {
  hold: { hi: 'माइक दबाइए और बोलिए', te: 'మైక్ నొక్కి మాట్లాడండి', en: 'Tap the mic and speak' },
  listening: { hi: 'सुन रहा हूँ…', te: 'వింటున్నాను…', en: 'Listening…' },
  confirm: { hi: 'हाँ, सेव करो', te: 'అవును, సేవ్ చేయి', en: 'Yes, save' },
  cancel: { hi: 'रद्द', te: 'రద్దు', en: 'Cancel' },
  recording: { hi: 'ग्राहक की "हाँ" रिकॉर्ड हो रही है…', te: 'కస్టమర్ "అవును" రికార్డ్ అవుతోంది…', en: 'Recording the customer\'s "yes"…' },
  noSpeech: { hi: 'इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome इस्तेमाल करें या नीचे लिखें।', te: 'ఈ బ్రౌజర్‌లో వాయిస్ లేదు. Chrome వాడండి లేదా కింద టైప్ చేయండి.', en: 'Voice input is not supported in this browser. Use Chrome, or type below.' }
};

const SpeechRecognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

function speak(text, langCode) {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const tag = LANGS.find(l => l.code === langCode).speech;
  const voices = window.speechSynthesis.getVoices();
  u.voice = voices.find(v => v.lang === tag) || voices.find(v => v.lang.startsWith(langCode)) || null;
  u.lang = tag;
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

const blobToDataUrl = blob => new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });

export default function VoiceKhata() {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('boloLang') || 'hi'; } catch { return 'hi'; } });
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [pending, setPending] = useState(null);       // question we are waiting on
  const [log, setLog] = useState([]);                  // conversation bubbles
  const [busy, setBusy] = useState(false);
  const [failCount, setFailCount] = useState(0);
  const [typed, setTyped] = useState('');
  const [showTyping, setShowTyping] = useState(!SpeechRecognition);
  const [khata, setKhata] = useState(null);
  const [tab, setTab] = useState('today');
  const [tips, setTips] = useState([]);
  const [aiConfigured, setAiConfigured] = useState(null);
  const [recordingProof, setRecordingProof] = useState(false);
  const recRef = useRef(null);
  const chatRef = useRef(null);
  const finalRef = useRef({ text: '', confidence: 0 });
  const pendingRef = useRef(null);
  pendingRef.current = pending;
  const interimRef = useRef('');
  interimRef.current = interim;

  const addLog = (who, text, extra = {}) => setLog(l => [...l.slice(-12), { who, text, at: Date.now(), ...extra }]);

  const loadKhata = useCallback(async () => {
    try { const r = await api.get('/voice-khata/khata'); setKhata(r.data.data); } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    try { localStorage.setItem('boloLang', lang); } catch { /* storage blocked */ }
    api.get(`/voice-khata/tips?lang=${lang}`).then(r => setTips(r.data.data.tips)).catch(() => {});
  }, [lang]);

  useEffect(() => {
    loadKhata();
    api.get('/voice-khata/status').then(r => setAiConfigured(r.data.data.aiConfigured)).catch(() => {});
    if (window.speechSynthesis) window.speechSynthesis.getVoices(); // warm up voice list
  }, [loadKhata]);

  // Keep the newest answer in view
  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [log, interim]);

  const recordProof = async (saleId, customerName) => {
    if (!navigator.mediaDevices || !window.MediaRecorder) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      setRecordingProof(true);
      await new Promise(resolve => { recorder.onstop = resolve; recorder.start(); setTimeout(() => recorder.stop(), 3500); });
      stream.getTracks().forEach(t => t.stop());
      const audio = await blobToDataUrl(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
      await api.post('/voice-khata/proof', { saleId, customerName, audio });
      addLog('app', '🎙️ ' + (lang === 'hi' ? 'ग्राहक की हाँ सेव हुई' : lang === 'te' ? 'కస్టమర్ అవును సేవ్ అయింది' : 'Customer\'s "yes" saved'));
      loadKhata();
    } catch (e) {
      console.warn('Proof clip skipped:', e.message);
    } finally {
      setRecordingProof(false);
    }
  };

  const execute = async (draft) => {
    setBusy(true);
    try {
      const r = await api.post('/voice-khata/execute', { draft, lang });
      const d = r.data.data;
      setPending(null);
      setFailCount(0);
      addLog('app', d.reply, { ok: true });
      speak(d.reply, lang);
      loadKhata();
      if (d.askProof) setTimeout(() => recordProof(d.saleId, d.customerName), 1800);
    } catch (e) {
      const reply = e.response?.data?.data?.reply || e.response?.data?.message || 'Error';
      addLog('app', reply, { error: true });
      speak(reply, lang);
    } finally {
      setBusy(false);
    }
  };

  const send = async (text, confidence) => {
    if (!text.trim()) return;
    addLog('me', text);
    setBusy(true);
    try {
      const p = pendingRef.current;
      const r = await api.post('/voice-khata/parse', { text, lang, confidence, pending: p });
      const d = r.data.data;
      if (d.status === 'execute') { await execute(d.draft); return; }
      addLog('app', d.reply, { error: d.status === 'error' || d.status === 'retry', ai: d.usedAI, facts: d.facts });
      speak(d.reply, lang);
      if (d.status === 'confirm') setPending({ awaiting: 'confirm', draft: d.draft });
      else if (d.status === 'ask') setPending({ awaiting: d.awaiting, draft: d.draft, options: d.options, replaceId: d.replaceId });
      else if (d.status === 'done' || (d.status === 'info' && !d.keepPending)) setPending(null); // a question keeps a waiting sale
      if (d.whatsapp) window.open(d.whatsapp, '_blank', 'noopener');
      if (d.status === 'retry') {
        setFailCount(n => { if (n + 1 >= 2) setShowTyping(true); return n + 1; });
      } else setFailCount(0);
    } catch (e) {
      addLog('app', e.response?.data?.message || 'Server not reachable', { error: true });
    } finally {
      setBusy(false);
    }
  };

  // ---- Mic: tap to talk (stops by itself after you finish), or hold and release ----
  const MIC_ERRORS = {
    'no-speech': { hi: 'कुछ सुनाई नहीं दिया। माइक के पास बोलिए।', te: 'ఏమీ వినిపించలేదు. మైక్ దగ్గర మాట్లాడండి.', en: 'No speech heard. Speak close to the mic.' },
    'audio-capture': { hi: 'माइक नहीं मिला। माइक जोड़िए या नीचे लिखिए।', te: 'మైక్ కనిపించలేదు. మైక్ కనెక్ట్ చేయండి లేదా టైప్ చేయండి.', en: 'No microphone found. Connect one, or type below.' },
    'not-allowed': { hi: 'माइक की अनुमति बंद है। ब्राउज़र में अनुमति दीजिए।', te: 'మైక్ అనుమతి లేదు. బ్రౌజర్‌లో అనుమతి ఇవ్వండి.', en: 'Microphone permission is blocked. Allow it in the browser (lock icon in the address bar).' },
    'network': { hi: 'आवाज़ पहचान के लिए इंटरनेट चाहिए। नीचे लिखिए।', te: 'వాయిస్ గుర్తింపుకు ఇంటర్నెట్ కావాలి. కింద టైప్ చేయండి.', en: 'Voice recognition needs internet. Type below instead.' },
    'service-not-allowed': { hi: 'यह ब्राउज़र आवाज़ पहचान नहीं देता। Chrome इस्तेमाल करें।', te: 'ఈ బ్రౌజర్‌లో వాయిస్ పని చేయదు. Chrome వాడండి.', en: 'This browser blocks voice recognition. Use Google Chrome.' }
  };
  const errorRef = useRef(null);
  const pressedAtRef = useRef(0);

  const startListening = () => {
    if (!SpeechRecognition || listening || busy) return;
    window.speechSynthesis && window.speechSynthesis.cancel();
    const rec = new SpeechRecognition();
    rec.lang = LANGS.find(l => l.code === lang).speech;
    rec.interimResults = true;
    rec.continuous = false; // Chrome ends by itself after a pause in speech
    rec.maxAlternatives = 1;
    finalRef.current = { text: '', confidence: 0 };
    errorRef.current = null;
    rec.onresult = (e) => {
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          finalRef.current.text += ' ' + res[0].transcript;
          finalRef.current.confidence = res[0].confidence;
        } else interimText += res[0].transcript;
      }
      setInterim((finalRef.current.text + ' ' + interimText).trim());
    };
    rec.onerror = (e) => { errorRef.current = e.error; console.warn('Speech recognition error:', e.error); };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      const heard = (finalRef.current.text || '').trim() || interimRef.current;
      setInterim('');
      if (heard) { send(heard, finalRef.current.confidence); return; }
      if (errorRef.current === 'aborted') return;
      const msg = (MIC_ERRORS[errorRef.current] || MIC_ERRORS['no-speech'])[lang];
      addLog('app', msg, { error: true });
      speak(msg, lang);
      if (['audio-capture', 'not-allowed', 'network', 'service-not-allowed'].includes(errorRef.current)) setShowTyping(true);
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch (e) {
      console.warn('Could not start recognition:', e.message);
    }
  };
  const stopListening = () => { if (recRef.current) recRef.current.stop(); };
  // A quick tap keeps listening until you stop talking; a long press stops when released.
  const onMicDown = () => {
    if (listening) { stopListening(); return; }
    pressedAtRef.current = Date.now();
    startListening();
  };
  const onMicUp = () => { if (listening && Date.now() - pressedAtRef.current > 700) stopListening(); };

  const draft = pending?.draft;
  const editQty = (idx, value) => setPending(p => {
    const copy = JSON.parse(JSON.stringify(p));
    copy.draft.items[idx].qty = Math.max(0, Number(value) || 0);
    copy.draft.items[idx].lineTotal = Math.round(copy.draft.items[idx].qty * copy.draft.items[idx].price * 100) / 100;
    copy.draft.total = copy.draft.items.reduce((t, i) => t + i.lineTotal, 0) + (copy.draft.newItems || []).reduce((t, i) => t + (i.lineTotal || 0), 0);
    return copy;
  });

  const playProof = async (id) => {
    try { const r = await api.get(`/voice-khata/proof/${id}`); new Audio(r.data.data.audio).play(); } catch (e) { console.error(e); }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 grid grid-cols-1 gap-4 lg:grid-cols-5 w-full">
      {/* ---------- Voice panel ---------- */}
      <section className="lg:col-span-3 flex flex-col gap-4 min-w-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Bolo Khata</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Speak your sales, stock and expenses</p>
          </div>
          <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-full p-1" role="radiogroup" aria-label="Language">
            {LANGS.map(l => (
              <button key={l.code} onClick={() => setLang(l.code)} role="radio" aria-checked={lang === l.code}
                className={`px-3 py-1 rounded-full text-sm font-medium ${lang === l.code ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-gray-300'}`}>{l.label}</button>
            ))}
          </div>
        </div>

        {aiConfigured === false && (
          <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1"><Sparkles size={12} /> AI helper: key not set. The offline voice parser is active, and every feature here works.</p>
        )}

        {tips.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 p-3 flex gap-3 items-start">
            <button onClick={() => speak(tips.join(' '), lang)} className="p-2 rounded-full bg-amber-100 dark:bg-amber-800" aria-label="Speak tip"><Volume2 size={18} /></button>
            <div className="text-sm text-amber-900 dark:text-amber-100">{tips.map((t, i) => <p key={i}>{t}</p>)}</div>
          </div>
        )}

        {/* Conversation */}
        <div ref={chatRef} className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-black p-3 min-h-[200px] max-h-[340px] overflow-y-auto flex flex-col gap-2" aria-live="polite">
          {log.length === 0 && <p className="text-sm text-gray-400 m-auto text-center">{UI.hold[lang]} · “{SAMPLES[lang][0]}”</p>}
          {log.map(m => (
            <div key={m.at + m.text} className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm ${m.who === 'me' ? 'self-end bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200' : m.error ? 'self-start bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-200' : m.ok ? 'self-start bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-200' : 'self-start bg-indigo-50 text-indigo-900 dark:bg-indigo-900/30 dark:text-indigo-100'}`}>
              {m.text}{m.ai && <span className="ml-1 text-[10px] opacity-60">(AI)</span>}
              {m.facts && m.facts.length > 0 && (
                <span className="flex flex-wrap gap-1 mt-2">
                  {m.facts.map(f => (
                    <span key={f.label} className="text-xs px-2 py-0.5 rounded-full bg-white/70 dark:bg-black/30 border border-indigo-100 dark:border-indigo-800">
                      {f.label}: <b>{f.money === false ? f.value : '₹' + f.value}</b>
                    </span>
                  ))}
                </span>
              )}
            </div>
          ))}
          {interim && <div className="self-end text-sm text-gray-400 italic">{interim}</div>}
        </div>

        {/* Draft card: what will be saved */}
        {draft && (draft.items?.length > 0 || draft.newItems?.length > 0 || draft.type === 'expense') && (
          <div className="rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-white dark:bg-gray-900 p-4">
            <div className="flex justify-between text-sm text-gray-500 dark:text-gray-400 mb-2">
              <span>{draft.type === 'stock_in' ? 'Stock in' : draft.type === 'expense' ? 'Expense' : 'Sale'}{draft.customer ? ` · ${draft.customer.name}` : ''}</span>
              <span>{draft.payment || ''}</span>
            </div>
            {draft.type === 'expense' ? (
              <p className="text-3xl font-bold text-gray-900 dark:text-white">₹{draft.amount} <span className="text-base font-normal">{draft.category}</span></p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {draft.items.map((i, idx) => (
                  <li key={i.id + idx} className="py-1 flex justify-between items-center text-gray-900 dark:text-gray-100">
                    <span>{i.label}</span>
                    <span className="flex items-center gap-2">
                      {failCount >= 2 || showTyping
                        ? <input type="number" min="0" step="0.25" value={i.qty} onChange={e => editQty(idx, e.target.value)} className="w-16 border rounded px-1 text-right dark:bg-gray-800" aria-label={`Quantity of ${i.label}`} />
                        : <span>{i.qty} {i.unit !== 'piece' ? i.unit : ''}</span>}
                      <span className="w-20 text-right font-medium">{i.lineTotal !== undefined ? `₹${i.lineTotal}` : ''}</span>
                    </span>
                  </li>
                ))}
                {(draft.newItems || []).map((i, idx) => (
                  <li key={'n' + idx} className="py-1 flex justify-between text-gray-900 dark:text-gray-100"><span>{i.label} <em className="text-xs text-indigo-500">new</em></span><span>{i.qty} · {i.price ? `₹${i.lineTotal ?? i.price * i.qty}` : '?'}</span></li>
                ))}
              </ul>
            )}
            {draft.total !== undefined && draft.type !== 'expense' && <p className="text-right text-2xl font-bold mt-2 text-gray-900 dark:text-white">₹{draft.total}</p>}
            {pending.awaiting === 'confirm' && (
              <div className="grid grid-cols-2 gap-3 mt-3">
                <button onClick={() => { setPending(null); addLog('app', UI.cancel[lang]); }} className="py-3 rounded-xl bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200 font-semibold flex items-center justify-center gap-2"><X size={20} />{UI.cancel[lang]}</button>
                <button disabled={busy} onClick={() => execute(draft)} className="py-3 rounded-xl bg-green-600 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50"><Check size={20} />{UI.confirm[lang]}</button>
              </div>
            )}
          </div>
        )}

        {recordingProof && <p className="text-center text-red-600 font-medium animate-pulse">● {UI.recording[lang]}</p>}

        {/* Mic */}
        <div className="flex flex-col items-center gap-2 py-2">
          {SpeechRecognition ? (
            <button
              onPointerDown={(e) => { e.preventDefault(); onMicDown(); }}
              onPointerUp={onMicUp}
              onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); onMicDown(); } }}
              onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') onMicUp(); }}
              disabled={busy || recordingProof}
              aria-label={UI.hold[lang]}
              className={`w-28 h-28 rounded-full flex items-center justify-center text-white shadow-lg select-none touch-none transition-transform ${listening ? 'bg-red-600 scale-110 animate-pulse' : 'bg-black dark:bg-white dark:text-black'} disabled:opacity-40`}>
              <Mic size={44} />
            </button>
          ) : <p className="text-sm text-center text-gray-500">{UI.noSpeech[lang]}</p>}
          <p className="text-sm text-gray-600 dark:text-gray-300">{listening ? UI.listening[lang] : UI.hold[lang]}</p>
          <button onClick={() => setShowTyping(s => !s)} className="text-xs text-gray-500 flex items-center gap-1"><Keyboard size={14} />Type instead</button>
        </div>

        {showTyping && (
          <form onSubmit={(e) => { e.preventDefault(); send(typed); setTyped(''); }} className="flex gap-2">
            <input value={typed} onChange={e => setTyped(e.target.value)} placeholder={SAMPLES[lang][0]} className="flex-1 border border-gray-300 dark:border-gray-700 rounded-lg px-3 py-2 dark:bg-gray-900 dark:text-white" aria-label="Type a command" />
            <button className="px-4 rounded-lg bg-black text-white dark:bg-white dark:text-black" disabled={busy}>Send</button>
          </form>
        )}

        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-gray-400 w-full">Try saying (tap to send):</span>
          {SAMPLES[lang].map(s => (
            <button key={s} onClick={() => send(s)} disabled={busy} className="text-xs px-3 py-1 rounded-full border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800">{s}</button>
          ))}
        </div>
      </section>

      {/* ---------- Khata panel ---------- */}
      <aside className="lg:col-span-2 min-w-0 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-black p-3 h-fit">
        <div className="flex gap-1 mb-3" role="tablist">
          {[['today', 'Today'], ['khata', 'Khata'], ['stock', 'Stock']].map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 py-1.5 rounded-lg text-sm font-medium ${tab === k ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-gray-300'}`}>{label}</button>
          ))}
        </div>
        {!khata && <p className="text-sm text-gray-400">Loading…</p>}
        {khata && tab === 'today' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-center">
              {[['Sales', khata.today.sales], ['Real profit', khata.today.profit], ['Expenses', khata.today.exp], ['Credit given', khata.today.credit]].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-gray-50 dark:bg-gray-900 p-2"><p className="text-xs text-gray-500">{l}</p><p className={`text-lg font-bold ${l === 'Real profit' && v < 0 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>₹{v}</p></div>
              ))}
            </div>
            <ul className="text-sm divide-y divide-gray-100 dark:divide-gray-800">
              {khata.recent.map((r, i) => (
                <li key={i} className="py-1.5 flex justify-between gap-2 text-gray-700 dark:text-gray-300"><span className="truncate">{r.text}</span><span className={`whitespace-nowrap ${r.type === 'expense' ? 'text-red-600' : ''}`}>{r.type === 'expense' ? '-' : ''}₹{r.amount}{r.payment === 'Credit' ? ' (udhaar)' : ''}</span></li>
              ))}
            </ul>
          </div>
        )}
        {khata && tab === 'khata' && (
          <ul className="text-sm divide-y divide-gray-100 dark:divide-gray-800">
            {khata.customers.map(c => (
              <li key={c.id} className="py-2">
                <div className="flex justify-between text-gray-900 dark:text-gray-100"><span>{c.name}{!c.phoneKnown && <em className="text-xs text-gray-400"> · phone not set</em>}</span><span className="font-semibold">₹{c.balance}</span></div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {c.proofs.map(p => <button key={p._id} onClick={() => playProof(p._id)} className="text-xs flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-200"><Play size={10} />₹{p.amount} · {new Date(p.createdAt).toLocaleDateString()}</button>)}
                  {c.balance > 0 && <button onClick={() => send(`${c.name} ko yaad dilao`)} className="text-xs flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 dark:bg-green-900/40 text-green-700 dark:text-green-200"><MessageCircle size={10} />Remind</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {khata && tab === 'stock' && (
          <ul className="text-sm divide-y divide-gray-100 dark:divide-gray-800 max-h-[480px] overflow-y-auto">
            {khata.stock.map(s => (
              <li key={s.id} className="py-1.5 flex justify-between text-gray-800 dark:text-gray-200"><span>{s.name}</span><span className={s.qty <= s.min ? 'text-red-600 font-semibold' : ''}>{Math.round(s.qty * 1000) / 1000} {s.unit !== 'piece' ? s.unit : ''} · ₹{s.price}</span></li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
