function drawText(tx,t){
  const local=t-tx.start;
  const dur=tx.end-tx.start;
  if(local<0||local>dur)return;
  let alpha=1,offsetX=0,scale=1;
  const animDur=Math.min(0.4,dur/3);
  if(tx.anim==='fade'){
    if(local<animDur)alpha=local/animDur;
    else if(local>dur-animDur)alpha=(dur-local)/animDur;
  }else if(tx.anim==='slide'){
    if(local<animDur){offsetX=-(1-local/animDur)*80;alpha=local/animDur;}
  }else if(tx.anim==='pop'){
    if(local<animDur){scale=0.5+0.5*(local/animDur);alpha=local/animDur;}
  }
  ctx.save();
  ctx.globalAlpha=alpha;
  ctx.font='bold '+tx.size+'px '+tx.font;
  ctx.textAlign='center';ctx.textBaseline='middle';
  const x=canvas.width*(tx.x/100)+offsetX;
  const y=canvas.height*(tx.y/100);
  ctx.translate(x,y);ctx.scale(scale,scale);
  if(tx.bgOn){
    const m=ctx.measureText(tx.content);
    const pad=tx.size*0.25;
    const w=m.width+pad*2,h=tx.size+pad*2;
    ctx.fillStyle=tx.bg;
    ctx.fillRect(-w/2,-h/2,w,h);
  }
  if(tx.shadow){
    ctx.shadowColor='rgba(0,0,0,0.8)';
    ctx.shadowBlur=tx.size/8;
    ctx.shadowOffsetX=tx.size/16;
    ctx.shadowOffsetY=tx.size/16;
  }
  ctx.fillStyle=tx.color;
  ctx.fillText(tx.content,0,0);
  ctx.restore();
}

function drawSticker(st,t){
  if(t<st.start||t>st.end)return;
  ctx.save();
  ctx.font=st.size+'px system-ui';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(st.emoji,canvas.width*(st.x/100),canvas.height*(st.y/100));
  ctx.restore();
}

// --- TTS ---
const ttsState={voices:[],recording:false,recorder:null,chunks:[]};

function loadVoices(){
  if(!('speechSynthesis' in window))return;
  ttsState.voices=speechSynthesis.getVoices();
}
if('speechSynthesis' in window){
  loadVoices();
  speechSynthesis.onvoiceschanged=loadVoices;
}

function speakText(text,lang,rate,pitch){
  if(!('speechSynthesis' in window)){alert('Tarayıcı TTS desteklemiyor');return;}
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(text);
  u.lang=lang;u.rate=rate;u.pitch=pitch;
  const voice=ttsState.voices.find(v=>v.lang===lang);
  if(voice)u.voice=voice;
  speechSynthesis.speak(u);
  return u;
}

async function recordTTS(text,lang,rate,pitch,startAt){
  if(!('speechSynthesis' in window)){alert('Tarayıcı TTS desteklemiyor');return;}
  if(ttsState.recording){alert('Zaten kayıt yapılıyor');return;}
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const rec=new MediaRecorder(stream);
    ttsState.chunks=[];
    rec.ondataavailable=e=>{if(e.data.size)ttsState.chunks.push(e.data)};
    rec.onstop=()=>{
      stream.getTracks().forEach(t=>t.stop());
      const blob=new Blob(ttsState.chunks,{type:'audio/webm'});
      const url=URL.createObjectURL(blob);
      const item={id:uid(),text,url,start:startAt,end:startAt+5,blob};
      state.ttsClips.push(item);
      renderTtsList();
      ttsState.recording=false;
    };
    rec.start();
    ttsState.recording=true;
    const u=new SpeechSynthesisUtterance(text);
    u.lang=lang;u.rate=rate;u.pitch=pitch;
    const voice=ttsState.voices.find(v=>v.lang===lang);
    if(voice)u.voice=voice;
    u.onend=()=>{
      setTimeout(()=>{if(rec.state!=='inactive')rec.stop();},300);
    };
    speechSynthesis.speak(u);
  }catch(e){
    alert('Mikrofon erişimi gerekli: '+e.message);
  }
}

function renderTtsList(){
  const ul=$('ttsList');if(!ul)return;
  ul.innerHTML='';
  state.ttsClips.forEach(item=>{
    const li=document.createElement('li');
    li.innerHTML='<span>'+item.text.slice(0,30)+'...</span>';
    const b=document.createElement('button');b.textContent='Sil';
    b.onclick=()=>{
      state.ttsClips=state.ttsClips.filter(x=>x.id!==item.id);
      URL.revokeObjectURL(item.url);
      renderTtsList();
    };
    li.appendChild(b);
    ul.appendChild(li);
  });
}
