const $=id=>document.getElementById(id);
const canvas=$('canvas'),ctx=canvas.getContext('2d');
const fmt=t=>{t=Math.max(0,t||0);const m=Math.floor(t/60),s=Math.floor(t%60);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')};
const uid=()=>Math.random().toString(36).slice(2,9);

const state={
  clips:[], currentClip:0,
  texts:[], stickers:[], ttsClips:[],
  filter:{bright:100,contrast:100,sat:100,hue:0,blur:0,gray:false,sepia:false,invert:false},
  volume:1,speed:1,muted:false,
  transition:{type:'none',dur:0.5},
  playing:false,raf:null,
  playingClip:null
};

const clipVideos=new Map();

function totalDuration(){
  return state.clips.reduce((s,c)=>s+(c.end-c.start),0);
}
function clipAt(globalT){
  let acc=0;
  for(let i=0;i<state.clips.length;i++){
    const c=state.clips[i];const d=c.end-c.start;
    if(globalT<acc+d)return {clip:c,index:i,local:globalT-acc};
    acc+=d;
  }
  return null;
}
function getVideo(clip){
  let v=clipVideos.get(clip.id);
  if(!v){
    v=document.createElement('video');
    v.src=clip.url;v.preload='auto';v.playsInline=true;
    v.crossOrigin='anonymous';
    clipVideos.set(clip.id,v);
  }
  return v;
}

function buildFilter(){
  const f=state.filter;const p=[];
  p.push('brightness('+f.bright+'%)');
  p.push('contrast('+f.contrast+'%)');
  p.push('saturate('+f.sat+'%)');
  if(f.hue)p.push('hue-rotate('+f.hue+'deg)');
  if(f.blur)p.push('blur('+f.blur+'px)');
  if(f.gray)p.push('grayscale(100%)');
  if(f.sepia)p.push('sepia(100%)');
  if(f.invert)p.push('invert(100%)');
  return p.join(' ');
}

function drawFrame(){
  if(!state.clips.length)return;
  const t=state.playing?globalTime():currentGlobalTime();
  const info=clipAt(t);
  if(!info)return;
  const {clip,index,local}=info;
  const v=getVideo(clip);
  if(!v.videoWidth)return;
  const target=clip.start+local;
  if(Math.abs(v.currentTime-target)>0.15){
    v.currentTime=target;
  }
  ctx.save();
  ctx.filter=buildFilter();
  if(clip.rotate){
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.rotate(clip.rotate*Math.PI/180);
    if(clip.mirror)ctx.scale(-1,1);
    const w=clip.rotate%180===0?canvas.width:canvas.height;
    const h=clip.rotate%180===0?canvas.height:canvas.width;
    ctx.drawImage(v,-w/2,-h/2,w,h);
  }else{
    if(clip.mirror){ctx.translate(canvas.width,0);ctx.scale(-1,1);}
    ctx.drawImage(v,0,0,canvas.width,canvas.height);
  }
  ctx.restore();
  ctx.filter='none';
  if(typeof drawText==='function')state.texts.forEach(tx=>drawText(tx,t));
  if(typeof drawSticker==='function')state.stickers.forEach(st=>drawSticker(st,t));
  const clipDur=clip.end-clip.start;
  const clipStartGlobal=state.clips.slice(0,index).reduce((s,c)=>s+(c.end-c.start),0);
  if(state.transition.type!=='none'&&state.transition.dur>0){
    const td=state.transition.dur;
    if(t<clipStartGlobal+td&&index>0){
      const a=(t-clipStartGlobal)/td;
      ctx.fillStyle='rgba(0,0,0,'+(1-a)+')';
      ctx.fillRect(0,0,canvas.width,canvas.height);
    }
  }
}

function currentGlobalTime(){
  if(!state.clips.length)return 0;
  const c=state.clips[state.currentClip];
  if(!c)return 0;
  const v=getVideo(c);
  const prev=state.clips.slice(0,state.currentClip).reduce((s,x)=>s+(x.end-x.start),0);
  return prev+Math.max(0,v.currentTime-c.start);
}
function globalTime(){
  if(!state.playingClip)return currentGlobalTime();
  const {clip,index}=state.playingClip;
  const v=getVideo(clip);
  const prev=state.clips.slice(0,index).reduce((s,x)=>s+(x.end-x.start),0);
  return prev+Math.max(0,v.currentTime-clip.start);
}

function loop(){
  if(!state.playing)return;
  drawFrame();
  const t=globalTime();
  const total=totalDuration();
  $('scrub').value=total?(t/total)*1000:0;
  $('timeLabel').textContent=fmt(t)+' / '+fmt(total);
  const info=clipAt(t);
  if(info){
    state.currentClip=info.index;
    $('clipLabel').textContent='Klip '+(info.index+1)+'/'+state.clips.length;
    if(typeof highlightClip==='function')highlightClip(info.index);
  }
  state.raf=requestAnimationFrame(loop);
}

function playClip(index,fromLocal=0){
  const c=state.clips[index];
  if(!c)return;
  const v=getVideo(c);
  v.playbackRate=state.speed;
  v.volume=state.volume;
  v.muted=state.muted;
  v.currentTime=c.start+fromLocal;
  v.onended=()=>{
    if(index+1<state.clips.length){
      playClip(index+1,0);
    }else{
      stopPlayback();
    }
  };
  v.play().catch(e=>console.warn(e));
  state.playingClip={clip:c,index};
  state.currentClip=index;
}

function stopPlayback(){
  state.playing=false;
  const bp=$('btnPlay');if(bp)bp.textContent='▶';
  if(state.playingClip){
    const v=getVideo(state.playingClip.clip);
    v.pause();
    v.onended=null;
  }
  state.playingClip=null;
  if(state.raf)cancelAnimationFrame(state.raf);
}

function startPlayback(){
  if(!state.clips.length)return;
  const t=currentGlobalTime();
  const info=clipAt(t);
  if(!info){playClip(0,0);}
  else{playClip(info.index,info.local);}
  state.playing=true;
  $('btnPlay').textContent='⏸';
  loop();
}

function addClip(file){
  const url=URL.createObjectURL(file);
  const v=document.createElement('video');
  v.src=url;v.preload='metadata';
  v.onloadedmetadata=()=>{
    const clip={id:uid(),name:file.name,url,duration:v.duration,start:0,end:v.duration,rotate:0,mirror:false,file};
    state.clips.push(clip);
    clipVideos.set(clip.id,v);
    if(typeof renderClips==='function')renderClips();
    if(typeof renderTimeline==='function')renderTimeline();
    if(state.clips.length===1){
      $('btnExport').disabled=false;
      $('trimStart').max=v.duration;
      $('trimEnd').max=v.duration;
      $('trimEnd').value=v.duration.toFixed(1);
      drawFrame();
    }
  };
}

function removeClip(i){
  const c=state.clips[i];
  const v=clipVideos.get(c.id);
  if(v){v.pause();v.src='';}
  clipVideos.delete(c.id);
  URL.revokeObjectURL(c.url);
  state.clips.splice(i,1);
  if(state.currentClip>=state.clips.length)state.currentClip=Math.max(0,state.clips.length-1);
  if(typeof renderClips==='function')renderClips();
  if(typeof renderTimeline==='function')renderTimeline();
  if(!state.clips.length){$('btnExport').disabled=true;ctx.clearRect(0,0,canvas.width,canvas.height);}
}
