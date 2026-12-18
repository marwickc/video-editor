/* app-voice.js — Matematiksel Formant Sentezi (API'siz, çevrimdışı)
 * Türkçe + temel İngilizce fonemleri destekler.
 * Kadın ve erkek ses profilleri (formant frekansları + perde).
 * Web Audio API ile gerçek zamanlı sentez, WAV olarak dışa aktarılabilir.
 */

const VoiceSynth = (() => {
  // Formant profilleri (F1, F2, F3 Hz) — ünlüler
  const VOWELS = {
    'a': { f: [730, 1090, 2440], d: 0.12 },
    'e': { f: [530, 1840, 2480], d: 0.10 },
    'i': { f: [270, 2290, 3010], d: 0.09 },
    'o': { f: [570, 840, 2410], d: 0.12 },
    'u': { f: [300, 870, 2240], d: 0.11 },
    'ı': { f: [390, 1990, 2550], d: 0.09 },
    'ö': { f: [500, 1500, 2500], d: 0.11 },
    'ü': { f: [300, 1700, 2300], d: 0.10 },
  };
  // Ünsüzler: gürültü/sürtünme profilleri
  const CONSONANTS = {
    's': { noise: 0.08, band: [4000, 8000], voiced: false },
    'ş': { noise: 0.08, band: [2500, 6000], voiced: false },
    'f': { noise: 0.07, band: [1000, 4000], voiced: false },
    'h': { noise: 0.06, band: [500, 3000], voiced: false },
    'z': { noise: 0.06, band: [3000, 7000], voiced: true },
    'j': { noise: 0.06, band: [2000, 5000], voiced: true },
    'm': { noise: 0.05, band: [200, 800], voiced: true, nasal: true },
    'n': { noise: 0.05, band: [200, 900], voiced: true, nasal: true },
    'l': { noise: 0.05, band: [300, 1200], voiced: true },
    'r': { noise: 0.05, band: [400, 1500], voiced: true },
    'b': { noise: 0.04, band: [200, 1000], voiced: true, stop: true },
    'd': { noise: 0.04, band: [200, 1200], voiced: true, stop: true },
    'g': { noise: 0.04, band: [200, 1000], voiced: true, stop: true },
    'p': { noise: 0.04, band: [300, 1500], voiced: false, stop: true },
    't': { noise: 0.04, band: [300, 1800], voiced: false, stop: true },
    'k': { noise: 0.04, band: [300, 1500], voiced: false, stop: true },
    'ç': { noise: 0.07, band: [2500, 6000], voiced: false },
    'c': { noise: 0.06, band: [2000, 5000], voiced: true },
  };

  // Ses profilleri
  const PROFILES = {
    female: { pitch: 210, formantScale: 1.15, breath: 0.15, label: 'Kadın' },
    male:   { pitch: 115, formantScale: 0.92, breath: 0.08, label: 'Erkek' },
  };

  function makeNoiseBuffer(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Bir fonemi sentezle: hedef AudioContext'e düğümleri bağlar
  function synthPhoneme(ctx, dest, ph, t0, dur, profile, prevF) {
    const isVowel = VOWELS[ph];
    const isCons = CONSONANTS[ph];
    const scale = profile.formantScale;
    if (isVowel) {
      const f = isVowel.f.map(x => x * scale);
      // Glottal kaynak (testere dişi + hafif gürültü)
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = profile.pitch * (0.95 + Math.random() * 0.1);
      osc.frequency.setValueAtTime(base, t0);
      // Perde hafif düşüş (doğallık)
      osc.frequency.linearRampToValueAtTime(base * 0.94, t0 + dur);
      // Formant filtreleri (paralel)
      const gains = [];
      const filters = f.map((freq, i) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = freq;
        bp.Q.value = [8, 12, 14][i] || 10;
        const g = ctx.createGain();
        g.gain.value = [1.0, 0.6, 0.35][i] || 0.4;
        osc.connect(bp); bp.connect(g);
        gains.push(g);
        return g;
      });
      // Nefes gürültüsü
      const noise = ctx.createBufferSource();
      noise.buffer = makeNoiseBuffer(ctx, dur + 0.02);
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = f[1]; nf.Q.value = 1.5;
      const ng = ctx.createGain();
      ng.gain.value = profile.breath;
      noise.connect(nf); nf.connect(ng);
      // Zarf (attack/decay)
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, t0);
      master.gain.exponentialRampToValueAtTime(1.0, t0 + 0.02);
      master.gain.setValueAtTime(1.0, t0 + dur * 0.6);
      master.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      gains.forEach(g => g.connect(master));
      ng.connect(master);
      master.connect(dest);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
      noise.start(t0); noise.stop(t0 + dur + 0.02);
      return f;
    }
    if (isCons) {
      const noise = ctx.createBufferSource();
      noise.buffer = makeNoiseBuffer(ctx, dur + 0.02);
      const nf = ctx.createBiquadFilter();
      nf.type = isCons.stop ? 'lowpass' : 'bandpass';
      nf.frequency.value = isCons.stop ? 800 : (isCons.band[0] + isCons.band[1]) / 2;
      nf.Q.value = isCons.stop ? 1 : 2.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.exponentialRampToValueAtTime(isCons.noise * 3, t0 + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      noise.connect(nf); nf.connect(ng); ng.connect(dest);
      noise.start(t0); noise.stop(t0 + dur + 0.02);
      // Sesli ünsüzlerde hafif ton
      if (isCons.voiced) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = profile.pitch * 0.9;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(lp); lp.connect(g); g.connect(dest);
        osc.start(t0); osc.stop(t0 + dur + 0.02);
      }
      return prevF;
    }
    return prevF;
  }

  // Metni fonemlere böl (basit Türkçe + İngilizce)
  function tokenize(text) {
    const map = { 'ç':'ç','ğ':'g','ı':'ı','ö':'ö','ş':'ş','ü':'ü','İ':'i','I':'ı' };
    let s = text.toLowerCase();
    s = s.replace(/[çğıöşü]/g, c => map[c] || c);
    const tokens = [];
    for (const ch of s) {
      if (/[a-zçğıöşü]/.test(ch)) tokens.push(ch);
      else if (/[\s,.;:!?\-]/.test(ch)) tokens.push(' ');
    }
    return tokens;
  }

  // Sentezleyip bir AudioBuffer üret
  async function render(text, opts = {}) {
    const profile = PROFILES[opts.voice || 'female'];
    const rate = opts.rate || 1.0;
    const pitchMul = opts.pitch || 1.0;
    const tokens = tokenize(text);
    if (!tokens.length) return null;
    // Süre tahmini
    const baseDur = { vowel: 0.11, cons: 0.06, space: 0.08 };
    let total = 0;
    const plan = [];
    let prevF = [500, 1500, 2500];
    for (const t of tokens) {
      let dur, kind;
      if (t === ' ') { dur = baseDur.space; kind = 'space'; }
      else if (VOWELS[t]) { dur = VOWELS[t].d / rate; kind = 'vowel'; }
      else if (CONSONANTS[t]) { dur = baseDur.cons / rate; kind = 'cons'; }
      else { dur = 0.05 / rate; kind = 'other'; }
      plan.push({ ph: t, kind, dur, t0: total });
      total += dur;
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const sampleRate = ctx.sampleRate;
    const offline = new OfflineAudioContext(1, Math.ceil(total * sampleRate) + 1024, sampleRate);
    // Offline context'te yeniden planla
    const dest = offline.destination;
    for (const p of plan) {
      if (p.kind === 'space' || p.kind === 'other') continue;
      const prof = { pitch: profile.pitch * pitchMul, formantScale: profile.formantScale, breath: profile.breath };
      prevF = synthPhoneme(offline, dest, p.ph, p.t0, p.dur, prof, prevF);
    }
    const rendered = await offline.startRendering();
    ctx.close();
    return rendered;
  }

  // AudioBuffer -> WAV Blob
  function bufferToWav(buffer) {
    const numCh = buffer.numberOfChannels, len = buffer.length, sr = buffer.sampleRate;
    const ab = new ArrayBuffer(44 + len * numCh * 2);
    const view = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); view.setUint32(4, 36 + len * numCh * 2, true);
    ws(8, 'WAVE'); ws(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true); view.setUint32(24, sr, true);
    view.setUint32(28, sr * numCh * 2, true); view.setUint16(32, numCh * 2, true);
    view.setUint16(34, 16, true); ws(36, 'data');
    view.setUint32(40, len * numCh * 2, true);
    let off = 44;
    const chans = []; for (let i = 0; i < numCh; i++) chans.push(buffer.getChannelData(i));
    for (let i = 0; i < len; i++) {
      for (let ch = 0; ch < numCh; ch++) {
        let s = Math.max(-1, Math.min(1, chans[ch][i]));
        view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  // Canlı dinleme (AudioContext ile)
  async function speak(text, opts = {}) {
    const buf = await render(text, opts);
    if (!buf) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
    return new Promise(res => { src.onended = () => { ctx.close(); res(); }; });
  }

  return { render, speak, bufferToWav, PROFILES, VOWELS, CONSONANTS };
})();

window.VoiceSynth = VoiceSynth;
