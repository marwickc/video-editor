document.querySelectorAll('.tab').forEach(t=>{
  t.onclick=()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    $('tab-'+t.dataset.tab).classList.add('active');
  };
});

function renderClips(){
  const ul=$('clipList');if(!ul)return;
  ul.innerHTML='';
  state.clips.forEach((c,i)=>{
    const li=document.createElement('li');
    li.draggable=true;
    li.innerHTML='<span>'+(i+1)+'. '+c.name+'</span><span class="meta">'+fmt(c.end-c.start)+'</span>';
    const b=document.createElement('button');b.textContent='Sil';
    b.onclick=()=>removeClip(i);
    li.appendChild(b);
    li.ondragstart=e=>{e.dataTransfer.setData('text/plain',i)};
    li.ondragover=e=>e.preventDefault();
    li.ondrop=e=>{
      e.preventDefault();
      const from=+e.dataTransfer.getData('text/plain');
      if(from===i)return;
      const [m]=state.clips.splice(from,1);
      state.clips.splice(i,0,m);
      renderClips();renderTimeline();
    };
    ul.appendChild(li);
  });
}

function renderTimeline(){
  const tl=$('timeline');if(!tl)return;
  tl.innerHTML='';
  state.clips.forEach((c,i)=>{
    const div=document.createElement('div');
    div.className='clip'+(i===state.currentClip?' active':'');
    const v=document.createElement('video');
    v.src=c.url;v.muted=true;v.preload='metadata';
    div.appendChild(v);
    const idx=document.createElement('span');idx.className='idx';idx.textContent=i+1;
    div.appendChild(idx);
    const dur=document.createElement('span');dur.className='dur';dur.textContent=fmt(c.end-c.start);
    div.appendChild(dur);
    div.onclick=()=>{
      if(state.playing)stopPlayback();
      state.currentClip=i;
      getVideo(c).currentTime=c.start;
      drawFrame();highlightClip(i);
      $('clipLabel').textContent='Klip '+(i+1)+'/'+state.clips.length;
    };
    tl.appendChild(div);
  });
}

function highlightClip(idx){
  document.querySelectorAll('.timeline .clip').forEach((el,i)=>{
    el.classList.toggle('active',i===idx);
  });
}

$('btnImport').onclick=()=>$('fileInput').click();
$('fileInput').onchange=e=>{
  Array.from(e.target.files).forEach(f=>addClip(f));
  e.target.value='';
};

$('btnPlay').onclick=()=>{ if(state.playing)stopPlayback(); else startPlayback(); };
$('btnPrevClip').onclick=()=>{
  if(!state.clips.length)return;
  if(state.playing)stopPlayback();
  state.currentClip=Math.max(0,state.currentClip-1);
  const c=state.clips[state.currentClip];
  getVideo(c).currentTime=c.start;
  drawFrame();highlightClip(state.currentClip);
};
$('btnNextClip').onclick=()=>{
  if(!state.clips.length)return;
  if(state.playing)stopPlayback();
  state.currentClip=Math.min(state.clips.length-1,state.currentClip+1);
  const c=state.clips[state.currentClip];
  getVideo(c).currentTime=c.start;
  drawFrame();highlightClip(state.currentClip);
};
$('scrub').oninput=e=>{
  if(!state.clips.length)return;
  if(state.playing)stopPlayback();
  const t=(e.target.value/1000)*totalDuration();
  const info=clipAt(t);
  if(info){
    state.currentClip=info.index;
    const v=getVideo(info.clip);
    v.currentTime=info.clip.start+info.local;
    drawFrame();highlightClip(info.index);
    $('timeLabel').textContent=fmt(t)+' / '+fmt(totalDuration());
    $('clipLabel').textContent='Klip '+(info.index+1)+'/'+state.clips.length;
  }
};

$('btnApplyTrim').onclick=()=>{
  const c=state.clips[state.currentClip];
  if(!c){alert('Önce klip seçin');return;}
  const s=parseFloat($('trimStart').value)||0;
  const e=parseFloat($('trimEnd').value)||c.duration;
  if(s>=e){alert('Başlangıç bitişten küçük olmalı');return;}
  c.start=Math.max(0,s);c.end=Math.min(c.duration,e);
  c.rotate=+$('rotate').value||0;
  c.mirror=$('mirror').checked;
  renderClips();renderTimeline();
  getVideo(c).currentTime=c.start;
  drawFrame();
};

$('btnAddText').onclick=()=>{
  const c=$('txtContent').value.trim();
  if(!c)return;
  const tx={id:uid(),content:c,size:+$('txtSize').value,color:$('txtColor').value,bg:$('txtBg').value,bgOn:$('txtBgOn').checked,shadow:$('txtShadow').checked,font:$('txtFont').value,anim:$('txtAnim').value,x:+$('txtX').value,y:+$('txtY').value,start:+$('txtStart').value,end:+$('txtEnd').value};
  state.texts.push(tx);
  renderTexts();
  $('txtContent').value='';
};

function renderTexts(){
  const ul=$('textList');if(!ul)return;
  ul.innerHTML='';
  state.texts.forEach(tx=>{
    const li=document.createElement('li');
    li.innerHTML='<span>'+tx.content+' ['+fmt(tx.start)+'-'+fmt(tx.end)+']</span>';
    const b=document.createElement('button');b.textContent='Sil';
    b.onclick=()=>{state.texts=state.texts.filter(x=>x.id!==tx.id);renderTexts();};
    li.appendChild(b);
    ul.appendChild(li);
  });
}

['fBright','fContrast','fSat','fHue','fBlur'].forEach(id=>{
  const el=$(id);if(!el)return;
  el.oninput=()=>{
    state.filter.bright=+$('fBright').value;
    state.filter.contrast=+$('fContrast').value;
    state.filter.sat=+$('fSat').value;
    state.filter.hue=+$('fHue').value;
    state.filter.blur=+$('fBlur').value;
    drawFrame();
  };
});
$('fGray').onchange=e=>{state.filter.gray=e.target.checked;drawFrame();};
$('fSepia').onchange=e=>{state.filter.sepia=e.target.checked;drawFrame();};
$('fInvert').onchange=e=>{state.filter.invert=e.target.checked;drawFrame();};
$('btnResetFilter').onclick=()=>{
  state.filter={bright:100,contrast:100,sat:100,hue:0,blur:0,gray:false,sepia:false,invert:false};
  $('fBright').value=100;$('fContrast').value=100;$('fSat').value=100;
  $('fHue').value=0;$('fBlur').value=0;
  $('fGray').checked=false;$('fSepia').checked=false;$('fInvert').checked=false;
  drawFrame();
};
