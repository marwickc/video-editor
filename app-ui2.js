$('volume').oninput=e=>{state.volume=e.target.value/100;};
$('speed').oninput=e=>{state.speed=e.target.value/100;};
$('btnMute').onclick=()=>{
  state.muted=!state.muted;
  $('btnMute').textContent=state.muted?'Sesi Aç':'Sessize Al';
};

function encodeWAV(audio){
  const numCh=audio.numberOfChannels,len=audio.length,sr=audio.sampleRate;
  const buffer=new ArrayBuffer(44+len*numCh*2);
  const view=new DataView(buffer);
  const ws=(o,s)=>{for(let i=0;i<s.length;i++)view.setUint8(o+i,s.charCodeAt(i));};
  ws(0,'RIFF');view.setUint32(4,36+len*numCh*2,true);
  ws(8,'WAVE');ws(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);
  view.setUint16(22,numCh,true);view.setUint32(24,sr,true);
  view.setUint32(28,sr*numCh*2,true);view.setUint16(32,numCh*2,true);
  view.setUint16(34,16,true);ws(36,'data');
  view.setUint32(40,len*numCh*2,true);
  let off=44;
  const chans=[];for(let i=0;i<numCh;i++)chans.push(audio.getChannelData(i));
  for(let i=0;i<len;i++){
    for(let ch=0;ch<numCh;ch++){
      let s=Math.max(-1,Math.min(1,chans[ch][i]));
      view.setInt16(off,s<0?s*0x8000:s*0x7FFF,true);off+=2;
    }
  }
  return buffer;
}

$('btnExtractAudio').onclick=async()=>{
  const c=state.clips[state.currentClip];
  if(!c){alert('Klip yok');return;}
  try{
    const resp=await fetch(c.url);
    const buf=await resp.arrayBuffer();
    const ac=new AudioContext();
    const audio=await ac.decodeAudioData(buf);
    const wav=encodeWAV(audio);
    const blob=new Blob([wav],{type:'audio/wav'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=c.name.replace(/\.[^.]+$/,'')+'.wav';
    a.click();
  }catch(e){alert('Ses çıkarılamadı: '+e.message);}
};

$('btnSpeak').onclick=()=>{
  const text=$('ttsText').value.trim();if(!text)return;
  speakText(text,$('ttsLang').value,+$('ttsRate').value/100,+$('ttsPitch').value/100);
};
$('btnRecordTTS').onclick=()=>{
  const text=$('ttsText').value.trim();if(!text)return;
  recordTTS(text,$('ttsLang').value,+$('ttsRate').value/100,+$('ttsPitch').value/100,+$('ttsStart').value||0);
};

const EMOJIS=['😀','😂','😍','🔥','⭐','❤️','👍','🎉','💯','😎','🤔','😱','🥳','✨','💡','🎬','🎵','📌','✅','❌','⚡','💥','🌟','🎯','🚀','😢','😡','🤯','👏','🙌'];
function renderEmojiGrid(){
  const g=$('emojiGrid');if(!g)return;
  g.innerHTML='';
  EMOJIS.forEach(e=>{
    const b=document.createElement('button');
    b.textContent=e;
    b.onclick=()=>{
      $('emojiSelected').value=e;
      document.querySelectorAll('.emoji-grid button').forEach(x=>x.style.background='');
      b.style.background='#2d6cdf';
    };
    g.appendChild(b);
  });
}
if(!$('emojiSelected')){
  const inp=document.createElement('input');
  inp.type='hidden';inp.id='emojiSelected';inp.value='😀';
  document.body.appendChild(inp);
}
renderEmojiGrid();

$('btnAddSticker').onclick=()=>{
  const st={id:uid(),emoji:$('emojiSelected').value||'😀',size:+$('stSize').value,x:+$('stX').value,y:+$('stY').value,start:+$('stStart').value,end:+$('stEnd').value};
  state.stickers.push(st);
  renderStickers();
};
function renderStickers(){
  const ul=$('stickerList');if(!ul)return;
  ul.innerHTML='';
  state.stickers.forEach(st=>{
    const li=document.createElement('li');
    li.innerHTML='<span>'+st.emoji+' ['+fmt(st.start)+'-'+fmt(st.end)+']</span>';
    const b=document.createElement('button');b.textContent='Sil';
    b.onclick=()=>{state.stickers=state.stickers.filter(x=>x.id!==st.id);renderStickers();};
    li.appendChild(b);
    ul.appendChild(li);
  });
}

$('transitionType').onchange=e=>{state.transition.type=e.target.value;};
$('transitionDur').oninput=e=>{state.transition.dur=+e.target.value;};

$('btnExport').onclick=async()=>{
  if(!state.clips.length){alert('Önce video ekleyin');return;}
  const stream=canvas.captureStream(30);
  try{
    const ac=new AudioContext();
    const dest=ac.createMediaStreamDestination();
    const src=ac.createMediaElementSource(getVideo(state.clips[0]));
    src.connect(dest);
    dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
  }catch(e){}
  const mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';
  const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4e6});
  const chunks=[];
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onstop=()=>{
    const blob=new Blob(chunks,{type:'video/webm'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='export-'+Date.now()+'.webm';
    a.click();
  };
  startPlayback();
  rec.start();
  const check=setInterval(()=>{
    if(!state.playing){clearInterval(check);if(rec.state!=='inactive')rec.stop();}
  },200);
};

$('btnSaveProject').onclick=()=>{
  const data={
    version:1,
    clips:state.clips.map(c=>({name:c.name,start:c.start,end:c.end,rotate:c.rotate,mirror:c.mirror})),
    texts:state.texts,stickers:state.stickers,filter:state.filter,
    transition:state.transition,volume:state.volume,speed:state.speed,muted:state.muted
  };
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='project-'+Date.now()+'.json';
  a.click();
};

$('btnLoadProject').onclick=()=>$('projectInput').click();
$('projectInput').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const r=new FileReader();
  r.onload=()=>{
    try{
      const d=JSON.parse(r.result);
      state.texts=d.texts||[];
      state.stickers=d.stickers||[];
      if(d.filter)state.filter=d.filter;
      if(d.transition)state.transition=d.transition;
      if(typeof d.volume==='number')state.volume=d.volume;
      if(typeof d.speed==='number')state.speed=d.speed;
      if(typeof d.muted==='boolean')state.muted=d.muted;
      renderTexts();renderStickers();
      alert('Proje ayarları yüklendi. Videoları yeniden ekleyin.');
    }catch(err){alert('Geçersiz proje dosyası');}
  };
  r.readAsText(f);
  e.target.value='';
};

$('btnReset').onclick=()=>{
  while(state.clips.length)removeClip(0);
  state.texts=[];state.stickers=[];state.ttsClips=[];
  state.filter={bright:100,contrast:100,sat:100,hue:0,blur:0,gray:false,sepia:false,invert:false};
  state.volume=1;state.speed=1;state.muted=false;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  $('btnExport').disabled=true;
  if(typeof renderTexts==='function')renderTexts();
  if(typeof renderStickers==='function')renderStickers();
  if(typeof renderTtsList==='function')renderTtsList();
  $('timeLabel').textContent='00:00 / 00:00';
  $('scrub').value=0;
};

// app-boot.js yükleyici (yeni modüller: voice, interact, tts)
(function(){var s=document.createElement('script');s.src='app-boot.js';document.head.appendChild(s);})();
