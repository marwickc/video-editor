/* app-tts.js — TTS sekmesini VoiceSynth (matematiksel sentez) ile değiştirir */
(function() {
  'use strict';
  function upgradeTTS() {
    const btnSpeak = document.getElementById('btnSpeak');
    const btnRecord = document.getElementById('btnRecordTTS');
    const txt = document.getElementById('ttsText');
    const rate = document.getElementById('ttsRate');
    const pitch = document.getElementById('ttsPitch');
    const start = document.getElementById('ttsStart');
    const list = document.getElementById('ttsList');
    if (!btnSpeak || !txt) return;
    const panel = document.getElementById('tab-tts');
    if (panel && !document.getElementById('ttsVoice')) {
      const lbl = document.createElement('label');
      lbl.innerHTML = 'Ses <select id="ttsVoice"><option value="female">Kadın</option><option value="male">Erkek</option></select>';
      panel.insertBefore(lbl, panel.querySelector('button'));
    }
    const newSpeak = btnSpeak.cloneNode(true);
    btnSpeak.parentNode.replaceChild(newSpeak, btnSpeak);
    const newRecord = btnRecord ? btnRecord.cloneNode(true) : null;
    if (btnRecord && newRecord) btnRecord.parentNode.replaceChild(newRecord, btnRecord);
    newSpeak.addEventListener('click', async () => {
      const text = txt.value.trim(); if (!text) return;
      newSpeak.disabled = true; newSpeak.textContent = 'Sentezleniyor...';
      try {
        await VoiceSynth.speak(text, {
          voice: document.getElementById('ttsVoice')?.value || 'female',
          rate: (parseFloat(rate?.value || 100)) / 100,
          pitch: (parseFloat(pitch?.value || 100)) / 100,
        });
      } catch (err) { console.error('TTS hata:', err); alert('Ses sentezi başarısız: ' + err.message); }
      newSpeak.disabled = false; newSpeak.textContent = 'Dinle';
    });
    if (newRecord) {
      newRecord.addEventListener('click', async () => {
        const text = txt.value.trim(); if (!text) return;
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
          if (typeof addAudioToPlayback === 'function') addAudioToPlayback(item);
        } catch (err) { console.error('TTS kayıt hata:', err); alert('Kayıt başarısız: ' + err.message); }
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
        btn.onclick = () => { URL.revokeObjectURL(t.url); state.tts.splice(i, 1); renderTTSList(); };
        li.appendChild(btn);
        list.appendChild(li);
      });
    }
    renderTTSList();
  }
  window.upgradeTTS = upgradeTTS;
})();
