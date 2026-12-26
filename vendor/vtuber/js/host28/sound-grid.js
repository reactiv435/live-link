// SOUND EFFECTS, 4 BY 4 (playtest22 item 67). Every sound on three pages of sixteen big pads. A pad is the desk's own pad
// (data-play), so sound, volume, Stop and the playing light all come from js/host28/desk-instruments.js. No second player.
(function(root){
  'use strict';
  const PAGES=[
    ['crowd','Crowd & show',['applause','cheer','laugh','airhorn','ooh','gasp','aww','boo','rimshot','buzzer','drumroll','ding','trombone','crickets','kaching','scratch']],
    ['funny','Funny & drops',['fart1','fart2','fart3','scream','goat','squeak','boing','slide','fall','whoosh','explosion','impact','bassdrop','revcym','beatcut','tapebrake']],
    ['stings','Little tunes',['doorbell','island','sunbeam','woodwave','porchjam','glimmer','doubletap','ponder','headnod','waitup','rewind','fives','bluehour','jumpcut','neonlift','drumbreak']]];
  function pages(sounds){
    const have=new Set(sounds.map(s=>s.id)),used=new Set(),out=PAGES.map(([id,name,ids])=>({id,name,ids:ids.filter(i=>have.has(i)&&!used.has(i)&&used.add(i))}));
    for(const s of sounds)if(!used.has(s.id)){let p=out.find(q=>q.ids.length<16);if(!p)out.push(p={id:'more'+out.length,name:'More',ids:[]});p.ids.push(s.id);used.add(s.id);}
    return out;
  }
  const api={PAGES,pages};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const doc=root.document,HUE={crowd:'#5ee6cd',radio:'#ffb867',funny:'#d095ff',drop:'#ff6b7f',hello:'#5ee6cd',notes:'#ffb867',breaks:'#ff6b7f'};
  function build(where){
    const B=root.VTBoardLogic;if(!B)return null;const all=pages(B.SOUNDS),box=doc.createElement('div');box.className='sg';let page=0;
    const pad=id=>{const s=B.soundOf(id),shape=(root.RVSoundShapes?.[id]||[]).map((a,i)=>`M${1+3*i},${15-a*.132}v${Math.max(1,a*.264)}`).join('');
      return `<button type="button" class="sg-pad" style="--led:${HUE[s.cat]||'#ffb867'}" data-play="${id}" aria-pressed="false" data-name="${s.label}"><span>${s.label}</span><svg viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden="true"><path d="${shape}"/></svg></button>`;};
    const draw=()=>{box.innerHTML=`<div class="sg-top"><div class="sg-tabs" role="tablist" aria-label="Sound pages">${all.map((p,i)=>`<button type="button" role="tab" data-sg="${i}" aria-selected="${i===page}">${p.name}</button>`).join('')}</div>`+
      `<button type="button" class="sg-stop" data-cut><i></i>Stop</button>${where==='sheet'?'<button type="button" class="sg-close" data-sg="close" aria-label="Close sounds">Close</button>':''}</div><div class="sg-pads">${all[page].ids.map(pad).join('')}</div>`;};
    draw();
    box.addEventListener('click',e=>{const b=e.target.closest('[data-sg]');if(!b)return;e.stopPropagation();if(b.dataset.sg==='close'){sheet(false);return;}page=+b.dataset.sg;draw();box.querySelector(`[data-sg="${page}"]`)?.focus({preventScroll:true});});
    return box;
  }
  let panel=null;
  function sheet(on){
    const desk=doc.getElementById('rdLive');if(!desk)return;
    if(!panel){panel=doc.createElement('section');panel.id='rvSoundSheet';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Sound effects');panel.append(build('sheet'));desk.append(panel);
      doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();sheet(false);}},true);}
    panel.hidden=on===undefined?!panel.hidden:!on;
  }
  function mount(){
    const desk=doc.getElementById('rdLive'),bus=desk?.querySelector('.mx-audio');
    if(bus&&!desk.querySelector('.mx-audio + .sg')){const g=build('bank');if(g)bus.after(g);}
    // Review keeps its six quick pads; this opens all sixteen without leaving the page
    const sh=doc.getElementById('rvBoard3')?.shadowRoot,title=sh?.querySelector('.fx .section-title'),next=sh?.getElementById('sfxBank');
    if(title&&next&&!title.querySelector('#allSounds')){const b=doc.createElement('button');b.id='allSounds';b.type='button';b.textContent='All sounds';b.title='Opens every sound effect as big pads, four by four.';b.onclick=()=>sheet();next.before(b);}
  }
  let tries=0;const t=setInterval(()=>{mount();if(++tries>240)clearInterval(t);},500);
  doc.addEventListener('click',e=>{if(panel&&!panel.hidden&&e.target.closest?.('#rdLive nav button'))sheet(false);},true);
  root.RVSoundGrid=Object.freeze({...api,sheet});
})(typeof window!=='undefined'?window:globalThis);
