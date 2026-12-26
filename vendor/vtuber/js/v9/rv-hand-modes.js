(function(root){
  const labels = {off:'Off', flow:'Flow', fire:'Fire'};
  function mount(el, select) {
    el.innerHTML = '<style>.rv-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:8px 0}.rv-modes button{font:700 17px/1.25 Segoe UI,sans-serif;text-align:left;padding:11px 10px;background:linear-gradient(#302d2b,#201e1d);border:1px solid #645d59;border-radius:9px;color:#fff;cursor:pointer}.rv-modes small{display:block;font:500 12px/1.5 Segoe UI,sans-serif;color:#dfd8d1}.rv-modes button[aria-pressed=true]{background:linear-gradient(130deg,#ad142b,#65051a);border-color:#ff6868;box-shadow:inset 0 1px 0 #ffa49655}.rv-modes button[aria-pressed=true]:before{content:"● ";color:#ffd585}</style>';
    el.className='rv-modes';
    for (const [mode, name] of Object.entries(labels)) {
      const b=document.createElement('button');
      b.type='button'; b.dataset.mode=mode;
      b.innerHTML=name+'<small>'+({off:'No gestures',flow:'Wrist trails',fire:'Use powers'})[mode]+'</small>';
      b.onclick=()=>select(mode);
      el.appendChild(b);
    }
    return mode=>el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  // Profiles keep only the median span of two open hands in picture heights.
  // No raw landmarks, names or camera frames are stored.
  function fit(measure) {
    let since=null, until=0, at=-Infinity, samples=[], state='idle', span=0, hint='', progress=0, arrived=0;
    function clear(){ since=null; samples=[]; progress=0; }
    function start(now){ clear(); hint='both'; arrived=now; until=now+8000; at=-Infinity; state='waiting'; }
    function cancel(){ clear(); state='idle'; }
    function status(now) {
      if((state==='waiting'||state==='measuring') && now>=until){ clear(); state='retry'; }
      if(state==='measuring' && now-arrived>350){clear();state='waiting';hint='both';}
      return {state,span,hint,progress:state==='ready'?100:progress,busy:state==='waiting'||state==='measuring'};
    }
    function step(msg,now){
      if(!status(now).busy || !Number.isFinite(msg?.at) || msg.at<=at)return false;
      if(msg.at-at>250)clear();
      at=msg.at;arrived=now;
      const asp=msg.w/msg.h;
      const pair=Array.isArray(msg.hands)&&msg.hands.length===2 && asp>0.2 && asp<4 ?
        msg.hands.map(h=>measure(h,asp)) : [];
      const valid=h=>h && h.score>=0.55 && h.size>=0.07 && h.size<=0.45 &&
        Math.min(...h.straight)>0.78 && h.P.every(([x,y])=>x>0.01*asp && x<0.99*asp && y>0.01 && y<0.99);
      if(!pair.length || !pair.every(valid) || Math.abs(pair[0].palm[0]-pair[1].palm[0])*asp<0.09){
        hint=(!pair.length||!pair.every(Boolean))?'both':pair.some(h=>h.score<.55)?'light':
          pair.some(h=>h.size<.07)?'closer':pair.some(h=>h.size>.45||!h.P.every(([x,y])=>x>.01*asp&&x<.99*asp&&y>.01&&y<.99))?'inside':
          pair.some(h=>Math.min(...h.straight)<=.78)?'open':'apart';
        clear(); state='waiting'; return false;
      }
      const sample=(pair[0].size+pair[1].size)/2;
      if(samples.length && Math.abs(sample/samples[0]-1)>0.25)clear();
      if(since===null)since=at;
      state='measuring';hint='hold';samples.push(sample);
      progress=Math.min(99,Math.round(100*Math.min(samples.length/8,(at-since)/850)));
      if(at-since>=850 && samples.length>=8){
        samples.sort((a,b)=>a-b);
        span=Math.round(samples[samples.length>>1]*10000)/10000;
        clear(); hint='done';state='ready'; return true;
      }
      return false;
    }
    return { step,start,cancel,status };
  }
  const api={mount,fit};
  if(typeof module==='object' && module.exports) module.exports=api;
  root.RVHandModes=api;
})(typeof window!=='undefined'?window:globalThis);
