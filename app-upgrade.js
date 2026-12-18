/* app-upgrade.js — Yeni özellikleri mevcut arayüze bağlar
 * 1) TTS sekmesini VoiceSynth (matematiksel sentez) ile değiştirir
 * 2) Seçili metin/sticker'ı panelden düzenleme (syncPanelFromSelection)
 * 3) Klavye kısayolları (boşluk=oynat, ok tuşları=zaman, Ctrl+Z geri al)
 * 4) Undo/Redo geçmişi
 */

(function() {
  'use strict';

  // ---------- 1) TTS: VoiceSynth ile değiştir ----------
  function upgradeTTS() {
    const btnSpeak = document.getElementById('btnSpeak');
    const btnRecord = document.getElementById('btnRecordTTS');
    const txt = document.getElementById('ttsText');
    const lang = document.getElementById('ttsLang');
    const rate = document.getElementById('ttsRate');
    const pitch = document.getElementById('ttsPitch');
    const start = document.getElementById('ttsStart');
    const list = document.getElementById('ttsList');
    if (!btnSpeak || !txt) return;

    // Ses seçimi (kadın/erkek) için arayüz ekle
    const panel = document.getElementById('tab-tts');
    if (panel && !document.getElementById('ttsVoice')) {
      const lbl = document.createElement('label');
      lbl.innerHTML = 'Ses <select id="ttsVoice"><option value="female">Kadın</option><option value="male">Erkek</option></select>';
      panel.insertBefore(lbl, panel.querySelector('button'));
    }

    // Eski dinleyicileri kaldırmak için düğümleri klonla
    const newSpeak = btnSpeak.cloneNode(true);
    btnSpeak.parentNode.replaceChild(newSpeak, btnSpeak);
    const newRecord = btnRecord ? btnRecord.cloneNode(true) : null;
    if (btnRecord && newRecord) btnRecord.parentNode.replaceChild(newRecord, btnRecord);

    newSpeak.addEventListener('click', async () => {
      const text = txt.value.trim();
      if (!text) return;
      newSpeak.disabled = true; newSpeak.textContent = 'Sentezleniyor...';
      try {
        await VoiceSynth.speak(text, {
          voice: document.getElementById('ttsVoice')?.value || 'female',
          rate: (parseFloat(rate?.value || 100)) / 100,
          pitch: (parseFloat(pitch?.value || 100)) / 100,
        });
      } catch (err) {
        console.error('TTS hata:', err);
        alert('Ses sentezi başarısız: ' + err.message);
      }
      newSpeak.disabled = false; newSpeak.textContent = 'Dinle';
    });

    if (newRecord) {
      newRecord.addEventListener('click', async () => {
        const text = txt.value.trim();
        if (!text) return;
        newRecord.disabled = true; newRecord.textContent = 'Kaydediliyor...';
        try {
          const buf = await VoiceSynth.render(text, {
            voice: document.getElementById('ttsVoice')?.value || 'female',
            rate: (parseFloat(rate?.value || 100)) / 100,
            pitch: (parseFloat(pitch?.value || 100)) / 100,
          });
          if (!buf) throw new Error('Sentez boş döndü');
          const blob = VoiceSynth.bufferToWav(buf);
          const url = URL.createObjectURL(blob);
          const dur = buf.duration;
          const st = parseFloat(start?.value || 0);
          state.tts = state.tts || [];
          const item = { id: 'tts_' + Date.now(), text, url, duration: dur, start: st, end: st + dur, voice: document.getElementById('ttsVoice')?.value || 'female' };
          state.tts.push(item);
          renderTTSList();
          // Ses öğesini oynatıcıya ekle
          if (typeof addAudioToPlayback === 'function') addAudioToPlayback(item);
        } catch (err) {
          console.error('TTS kayıt hata:', err);
          alert('Kayıt başarısız: ' + err.message);
        }
        newRecord.disabled = false; newRecord.textContent = 'Kaydet ve Ekle';
      });
    }

    function renderTTSList() {
      if (!list) return;
      list.innerHTML = '';
      (state.tts || []).forEach((t, i) => {
        const li = document.createElement('li');
        li.textContent = `${t.text.slice(0, 30)} [${t.start.toFixed(1)}-${t.end.toFixed(1)}] (${t.voice === 'male' ? 'Erkek' : 'Kadın'}) `;
        const btn = document.createElement('button');
        btn.textContent = 'Sil';
        btn.onclick = () => {
          URL.revokeObjectURL(t.url);
          state.tts.splice(i, 1);
          renderTTSList();
        };
        li.appendChild(btn);
        list.appendChild(li);
      });
    }
    renderTTSList();
  }

  // ---------- 2) Seçili öğeyi panelden düzenle ----------
  window.syncPanelFromSelection = function() {
    const sel = window.Interact?.getSelected?.();
    if (!sel) return;
    const item = sel.type === 'text'
      ? (state.texts || []).find(t => t.id === sel.id)
      : (state.stickers || []).find(s => s.id === sel.id);
    if (!item) return;
    if (sel.type === 'text') {
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('txtContent', item.content || '');
      set('txtSize', item.size || 56);
      set('txtColor', item.color || '#ffffff');
      set('txtX', item.x ?? 50);
      set('txtY', item.y ?? 50);
      set('txtStart', item.start ?? 0);
      set('txtEnd', item.end ?? 5);
      // Metin sekmesini aç
      document.querySelector('.tab[data-tab="text"]')?.click();
    } else {
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('stSize', item.size || 120);
      set('stX', item.x ?? 50);
      set('stY', item.y ?? 50);
      set('stStart', item.start ?? 0);
      set('stEnd', item.end ?? 5);
      document.querySelector('.tab[data-tab="stickers"]')?.click();
    }
  };

  // Panelden yapılan değişiklikleri seçili öğeye uygula (canlı)
  function bindLivePanel() {
    const sel = () => window.Interact?.getSelected?.();
    const applyText = () => {
      const s = sel(); if (!s || s.type !== 'text') return;
      const item = (state.texts || []).find(t => t.id === s.id); if (!item) return;
      const g = id => document.getElementById(id);
      if (g('txtContent')) item.content = g('txtContent').value;
      if (g('txtSize')) item.size = parseFloat(g('txtSize').value);
      if (g('txtColor')) item.color = g('txtColor').value;
      if (g('txtX')) item.x = parseFloat(g('txtX').value);
      if (g('txtY')) item.y = parseFloat(g('txtY').value);
      if (g('txtStart')) item.start = parseFloat(g('txtStart').value);
      if (g('txtEnd')) item.end = parseFloat(g('txtEnd').value);
      Interact.redraw();
    };
    const applySticker = () => {
      const s = sel(); if (!s || s.type !== 'sticker') return;
      const item = (state.stickers || []).find(x => x.id === s.id); if (!item) return;
      const g = id => document.getElementById(id);
      if (g('stSize')) item.size = parseFloat(g('stSize').value);
      if (g('stX')) item.x = parseFloat(g('stX').value);
      if (g('stY')) item.y = parseFloat(g('stY').value);
      if (g('stStart')) item.start = parseFloat(g('stStart').value);
      if (g('stEnd')) item.end = parseFloat(g('stEnd').value);
      Interact.redraw();
    };
    ['txtContent','txtSize','txtColor','txtX','txtY','txtStart','txtEnd'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', applyText);
    });
    ['stSize','stX','stY','stStart','stEnd'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', applySticker);
    });
  }

  // ---------- 3) Klavye kısayolları ----------
  function bindShortcuts() {
    window.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        document.getElementById('btnPlay')?.click();
      } else if (e.key === 'ArrowLeft') {
        state.time = Math.max(0, (state.time || 0) - 0.1);
        if (typeof drawFrame === 'function') drawFrame();
      } else if (e.key === 'ArrowRight') {
        state.time = Math.min(state.duration || 0, (state.time || 0) + 0.1);
        if (typeof drawFrame === 'function') drawFrame();
      }
    });
  }

  // ---------- 4) Undo/Redo ----------
  const history = []; let hIdx = -1;
  function snapshot() {
    try {
      return JSON.stringify({
        texts: state.texts || [],
        stickers: state.stickers || [],
        clips: (state.clips || []).map(c => ({ id: c.id, name: c.name, trimStart: c.trimStart, trimEnd: c.trimEnd })),
        filters: state.filters || {},
      });
    } catch { return null; }
  }
  function pushHistory() {
    const s = snapshot(); if (!s) return;
    if (history[hIdx] === s) return;
    history.splice(hIdx + 1);
    history.push(s);
    if (history.length > 50) history.shift();
    hIdx = history.length - 1;
  }
  function undo() {
    if (hIdx <= 0) return;
    hIdx--;
    restore(history[hIdx]);
  }
  function redo() {
    if (hIdx >= history.length - 1) return;
    hIdx++;
    restore(history[hIdx]);
  }
  function restore(json) {
    try {
      const d = JSON.parse(json);
      if (d.texts) state.texts = d.texts;
      if (d.stickers) state.stickers = d.stickers;
      if (d.filters) state.filters = d.filters;
      if (typeof renderTexts === 'function') renderTexts();
      if (typeof renderStickers === 'function') renderStickers();
      if (typeof drawFrame === 'function') drawFrame();
    } catch (e) { console.warn('restore hata', e); }
  }
  function bindUndo() {
    window.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') { e.preventDefault(); redo(); }
    });
    // Değişikliklerden sonra snapshot
    const origAddText = window.addText;
    if (typeof origAddText === 'function') {
      window.addText = function(...a) { const r = origAddText.apply(this, a); setTimeout(pushHistory, 0); return r; };
    }
    const origAddSticker = window.addSticker;
    if (typeof origAddSticker === 'function') {
      window.addSticker = function(...a) { const r = origAddSticker.apply(this, a); setTimeout(pushHistory, 0); return r; };
    }
    setInterval(pushHistory, 3000); // periyodik snapshot
  }

  // ---------- Başlat ----------
  function init() {
    upgradeTTS();
    bindLivePanel();
    bindShortcuts();
    bindUndo();
    if (window.Interact) Interact.init();
    console.log('[upgrade] VoiceSynth + Interact + kısayollar aktif');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
