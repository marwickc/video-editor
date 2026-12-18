const $=id=>document.getElementById(id);
const canvas=$('canvas'),ctx=canvas.getContext('2d');
const video=document.createElement('video');
video.crossOrigin='anonymous';video.preload='auto';video.muted=false;
let state={duration:0,start:0,end:0,playing:false,raf:null,texts:[],filter:{bright:100,contrast:100,sat:100,gray:false,sepia:false},volume:1,speed:1,muted:false};
let audioCtx=null,sourceNode=null,gainNode=null;
const fmt=t=>{t=Math.max(0,t||0);const m=Math.floor(t/60),s=Math.floor(t%60);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')};
function drawFrame(){
  if(!video.videoWidth)return;
  const f=state.filter;
  const parts=[];
  parts.push('brightness('+f.bright+'%)');
  parts.push('contrast('+f.contrast+'%)');
  parts.push('saturate('+f.sat+'%)');
  if(f.gray)parts.push('grayscale(100%)');
  if(f.sepia)parts.push('sepia(100%)');
  ctx.filter=parts.join(' ');
  ctx.drawImage(video,0,0,canvas.width,canvas.height);
  ctx.filter='none';
  const t=video.currentTime;
  state.texts.forEach(tx=>{
    if(t>=tx.start&&t<=tx.end){
      ctx.font='bold '+tx.size+'px system-ui,sans-serif';
      ctx.fillStyle=tx.color;
      ctx.textAlign='center';ctx.textBaseline='middle';
      const x=canvas.width*(tx.x/100),y=canvas.height*(tx.y/100);
      ctx.strokeStyle='rgba(0,0,0,.7)';ctx.lineWidth=Math.max(2,tx.size/16);
      ctx.strokeText(tx.content,x,y);
      ctx.fillText(tx.content,x,y);
    }
  });
}
function loop(){
  if(!state.playing)return;
  if(video.currentTime>=state.end){video.pause();state.playing=false;$('btnPlay').textContent='▶';return;}
  drawFrame();
  $('scrub').value=state.duration?((video.currentTime-state.start)/(state.end-state.start))*100:0;
  $('timeLabel').textContent=fmt(video.currentTime-state.start)+' / '+fmt(state.end-state.start);
  state.raf=requestAnimationFrame(loop);
}
function loadFile(file){
  const url=URL.createObjectURL(file);
  video.src=url;
  video.onloadedmetadata=()=>{
    state.duration=video.duration;
    state.start=0;state.end=video.duration;
    $('trimStart').value=0;$('trimEnd').value=video.duration.toFixed(1);
    $('trimEnd').max=video.duration;$('trimStart').max=video.duration;
    $('btnExport').disabled=false;
    video.currentTime=0;
    drawFrame();
    $('timeLabel').textContent='00:00 / '+fmt(video.duration);
  };
}
$('btnImport').onclick=()=>$('fileInput').click();
$('fileInput').onchange=e=>{const f=e.target.files[0];if(f)loadFile(f)};
$('btnPlay').onclick=()=>{
  if(state.playing){video.pause();state.playing=false;$('btnPlay').textContent='▶';return;}
  if(video.currentTime<state.start||video.currentTime>=state.end)video.currentTime=state.start;
  video.playbackRate=state.speed;
  video.volume=state.volume;
  video.muted=state.muted;
  video.play();
  state.playing=true;$('btnPlay').textContent='⏸';
  loop();
};
$('scrub').oninput=e=>{
  const pct=e.target.value/100;
  video.currentTime=state.start+(state.end-state.start)*pct;
  drawFrame();
  $('timeLabel').textContent=fmt(video.currentTime-state.start)+' / '+fmt(state.end-state.start);
};
$('btnApplyTrim').onclick=()=>{
  const s=parseFloat($('trimStart').value)||0;
  const e=parseFloat($('trimEnd').value)||video.duration;
  if(s>=e){alert('Başlangıç bitişten küçük olmalı');return;}
  state.start=s;state.end=Math.min(e,video.duration);
  video.currentTime=s;drawFrame();
  $('timeLabel').textContent='00:00 / '+fmt(state.end-state.start);
};
document.querySelectorAll('.tab').forEach(t=>{
  t.onclick=()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    $('tab-'+t.dataset.tab).classList.add('active');
  };
});
$('btnAddText').onclick=()=>{
  const c=$('txtContent').value.trim();
  if(!c)return;
  const tx={id:Date.now(),content:c,size:+$('txtSize').value,color:$('txtColor').value,x:+$('txtX').value,y:+$('txtY').value,start:+$('txtStart').value,end:+$('txtEnd').value};
  state.texts.push(tx);
  renderTexts();
  $('txtContent').value='';
};
function renderTexts(){
  const ul=$('textList');ul.innerHTML='';
  state.texts.forEach(tx=>{
    const li=document.createElement('li');
    li.innerHTML='<span>'+tx.content+' ['+fmt(tx.start)+'-'+fmt(tx.end)+']</span>';
    const b=document.createElement('button');b.textContent='Sil';
    b.onclick=()=>{state.texts=state.texts.filter(x=>x.id!==tx.id);renderTexts();};
    li.appendChild(b);ul.appendChild(li);
  });
}
['fBright','fContrast','fSat'].forEach(id=>{
  $(id).oninput=()=>{
    state.filter.bright=+$('fBright').value;
    state.filter.contrast=+$('fContrast').value;
    state.filter.sat=+$('fSat').value;
    drawFrame();
  };
});
$('fGray').onchange=e=>{state.filter.gray=e.target.checked;drawFrame()};
$('fSepia').onchange=e=>{state.filter.sepia=e.target.checked;drawFrame()};
$('btnResetFilter').onclick=()=>{
  state.filter={bright:100,contrast:100,sat:100,gray:false,sepia:false};
  $('fBright').value=100;$('fContrast').value=100;$('fSat').value=100;
  $('fGray').checked=false;$('fSepia').checked=false;
  drawFrame();
};
$('volume').oninput=e=>{state.volume=e.target.value/100;video.volume=state.volume};
$('speed').oninput=e=>{state.speed=e.target.value/100;video.playbackRate=state.speed};
$('btnMute').onclick=()=>{state.muted=!state.muted;video.muted=state.muted;$('btnMute').textContent=state.muted?'Sesi Aç':'Sessize Al'};
$('btnExport').onclick=async()=>{
  if(!video.videoWidth){alert('Önce video yükleyin');return;}
  const stream=canvas.captureStream(30);
  try{
    const ac=new AudioContext();
    const src=ac.createMediaElementSource(video);
    const dest=ac.createMediaStreamDestination();
    src.connect(dest);src.connect(ac.destination);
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
  video.currentTime=state.start;
  video.playbackRate=state.speed;
  video.volume=state.volume;
  video.muted=state.muted;
  await video.play();
  rec.start();
  state.playing=true;$('btnPlay').textContent='⏸';
  loop();
  const stop=()=>{
    if(video.currentTime>=state.end||video.ended){
      rec.stop();video.pause();state.playing=false;$('btnPlay').textContent='▶';
      video.removeEventListener('timeupdate',stop);
    }
  };
  video.addEventListener('timeupdate',stop);
};
$('btnReset').onclick=()=>{
  video.pause();video.src='';state={duration:0,start:0,end:0,playing:false,raf:null,texts:[],filter:{bright:100,contrast:100,sat:100,gray:false,sepia:false},volume:1,speed:1,muted:false};
  ctx.clearRect(0,0,canvas.width,canvas.height);
  $('btnExport').disabled=true;
  $('textList').innerHTML='';
  $('timeLabel').textContent='00:00 / 00:00';
  $('scrub').value=0;
};
