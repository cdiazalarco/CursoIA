/**
 * Starken Flow — Voice Engine (STT + TTS)
 */
(function () {
  'use strict';

  let voiceEnabled = false;
  let currentAudio = null;
  let premiumVoice = null;
  let voicesLoaded = false;
  let speechRate = 0.95;

  // ── Text processing for speech ──
  function textToSpeechReady(text) {
    return text
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`(.*?)`/g, '$1')
      .replace(/#{1,6}\s*/g, '')
      .replace(/[-*•]\s+/g, '')
      .replace(/\[BLOQUEADA\]/gi, 'bloqueada')
      .replace(/STKN-(\d+)/g, 'tarjeta $1')
      .replace(/(\d+)\/(\d+)/g, '$1 de $2')
      .replace(/\n{2,}/g, '. ')
      .replace(/\n/g, ', ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // ── Premium voice selection ──
  function findPremiumVoice() {
    if (!window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices();
    const spanishVoices = voices.filter(v => v.lang && v.lang.startsWith('es'));
    const premium = spanishVoices.find(v =>
      /google|neural|natural|microsoft.*online/i.test(v.name) && /es[-_](CL|MX|ES)/i.test(v.lang)
    );
    if (premium) return premium;
    const googleEs = spanishVoices.find(v => /google/i.test(v.name));
    if (googleEs) return googleEs;
    const msNeural = spanishVoices.find(v => /neural|online|natural/i.test(v.name));
    if (msNeural) return msNeural;
    return spanishVoices[0] || null;
  }

  function loadVoices() {
    if (voicesLoaded) return;
    premiumVoice = findPremiumVoice();
    if (premiumVoice) voicesLoaded = true;
  }

  if (window.speechSynthesis) {
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
  }

  // ── TTS: Speak text ──
  async function speak(text, onStart, onEnd) {
    stopSpeaking();
    const clean = textToSpeechReady(text);
    if (!clean) { if (onEnd) onEnd(); return; }

    // Try backend TTS first (ElevenLabs / OpenAI if configured)
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, provider: 'elevenlabs' })
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('audio')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        currentAudio = new Audio(url);
        currentAudio.onplay = onStart;
        currentAudio.onended = () => { URL.revokeObjectURL(url); currentAudio = null; if (onEnd) onEnd(); };
        currentAudio.onerror = () => { URL.revokeObjectURL(url); currentAudio = null; speakLocal(clean, onStart, onEnd); };
        currentAudio.play();
        return;
      }
    } catch { /* fall through to local */ }

    speakLocal(clean, onStart, onEnd);
  }

  function speakLocal(text, onStart, onEnd) {
    if (!window.speechSynthesis) { if (onEnd) onEnd(); return; }
    loadVoices();
    const chunks = splitIntoChunks(text, 180);
    let idx = 0;

    function speakNext() {
      if (idx >= chunks.length) { if (onEnd) onEnd(); return; }
      const utt = new SpeechSynthesisUtterance(chunks[idx]);
      if (premiumVoice) utt.voice = premiumVoice;
      utt.lang = 'es-CL';
      utt.rate = speechRate;
      utt.pitch = 1.05;
      if (idx === 0 && onStart) utt.onstart = onStart;
      utt.onend = () => { idx++; speakNext(); };
      utt.onerror = () => { idx++; speakNext(); };
      window.speechSynthesis.speak(utt);
    }
    speakNext();
  }

  function splitIntoChunks(text, maxLen) {
    const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
    const chunks = [];
    let current = '';
    for (const s of sentences) {
      if ((current + s).length > maxLen && current) { chunks.push(current.trim()); current = ''; }
      current += s;
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  function stopSpeaking() {
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }

  function isSpeaking() {
    return (currentAudio && !currentAudio.paused) || (window.speechSynthesis && window.speechSynthesis.speaking);
  }

  // ── STT: Speech Recognition ──
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let sttCallback = null;
  let sttStateCallback = null;

  function initSTT() {
    if (!SpeechRecognition) return false;
    recognition = new SpeechRecognition();
    recognition.lang = 'es-CL';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (e) => {
      let interim = '';
      let final = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t;
        else interim += t;
      }
      if (sttCallback) sttCallback(final || interim, !!final);
    };

    recognition.onstart = () => { if (sttStateCallback) sttStateCallback('listening'); };
    recognition.onaudioend = () => { if (sttStateCallback) sttStateCallback('processing'); };
    recognition.onend = () => { if (sttStateCallback) sttStateCallback('idle'); };
    recognition.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') console.warn('[STT]', e.error);
      if (sttStateCallback) sttStateCallback('idle');
    };
    return true;
  }

  function startListening(onResult, onState) {
    if (!recognition && !initSTT()) return false;
    sttCallback = onResult;
    sttStateCallback = onState;
    try { recognition.start(); return true; } catch { return false; }
  }

  function stopListening() {
    if (recognition) try { recognition.stop(); } catch {}
  }

  // ── Public API ──
  window.StarkenFlow = window.StarkenFlow || {};
  window.StarkenFlow.Voice = {
    get enabled() { return voiceEnabled; },
    set enabled(v) { voiceEnabled = !!v; if (!v) stopSpeaking(); },
    speak,
    stopSpeaking,
    isSpeaking,
    startListening,
    stopListening,
    get sttAvailable() { return !!SpeechRecognition; },
    get rate() { return speechRate; },
    set rate(v) { speechRate = Math.max(0.5, Math.min(1.5, v)); },
    textToSpeechReady
  };
})();
