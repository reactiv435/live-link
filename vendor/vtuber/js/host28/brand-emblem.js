// The gear and atom, turning. One pre-rendered loop (assets/host28/Gear-Atom.webp, 8 x 5 frames) shared by the audience
// transition, the desk monitor, the face scan and the first-run tour. It moves with CSS transforms only, so it keeps
// turning while the page is busy loading a face: a screen that waits never looks frozen.
(function(root){
  'use strict';
  const COLS=8,ROWS=5,SECONDS=2;
  const here=root.document?.currentScript?.src||'';
  const ART=here?new URL('../../assets/host28/Gear-Atom.webp',here).href:'assets/host28/Gear-Atom.webp';
  const CSS=`
.rv-emblem{position:relative;display:block;width:var(--em,96px);height:var(--em,96px);overflow:hidden;flex:none;contain:strict;pointer-events:none}
.rv-emblem>i{position:absolute;left:0;top:0;width:100%;height:${ROWS*100}%;animation:rvEmblemRow ${SECONDS}s steps(${ROWS}) infinite;will-change:transform}
.rv-emblem img{position:absolute;left:0;top:0;width:${COLS*100}%;height:100%;max-width:none;animation:rvEmblemCol ${SECONDS/ROWS}s steps(${COLS}) infinite;will-change:transform}
@keyframes rvEmblemRow{to{transform:translate3d(0,-100%,0)}}
@keyframes rvEmblemCol{to{transform:translate3d(-100%,0,0)}}
@media(prefers-reduced-motion:reduce){.rv-emblem>i,.rv-emblem img{animation:none}}`;
  function style(doc){
    if(doc.getElementById('rvEmblemCss'))return;
    const s=doc.createElement('style');s.id='rvEmblemCss';s.textContent=CSS;(doc.head||doc.documentElement).append(s);
    // a picture that cannot load leaves an empty space, never a broken-image mark
    doc.addEventListener('error',e=>{if(e.target?.parentNode?.parentNode?.classList?.contains('rv-emblem'))e.target.style.visibility='hidden';},true);
  }
  // atOnce: drawn in the same frame as the screen around it. The desk asks for it; the audience page does not, so a big picture never holds a frame up there.
  const html=(size,atOnce)=>`<span class="rv-emblem"${size?` style="--em:${size}"`:''} aria-hidden="true"><i><img src="${ART}" alt="" decoding="${atOnce?'sync':'async'}" draggable="false"></i></span>`;
  /** a tooth outline centred on 0,0: r = outer radius, used as the opening the new picture arrives through */
  function gearPath(r,cx=0,cy=0,turn=0,teeth=18,depth=.13){
    const p=[],n=teeth*4,k=[1-depth,1,1,1-depth],o=[.10,.30,.70,.90];
    for(let i=0;i<n;i++){
      const a=turn+2*Math.PI*(Math.floor(i/4)+o[i%4])/teeth,q=r*k[i%4];
      p.push((i?'L':'M')+(cx+q*Math.sin(a)).toFixed(1)+' '+(cy-q*Math.cos(a)).toFixed(1));
    }
    return p.join('')+'Z';
  }
  const api={ART,CSS,html,style,gearPath};
  // read and unpacked before it is needed: a waiting screen must not open empty while the picture is still on its way
  if(here&&root.Image){const art=new root.Image();art.src=ART;art.decode?.().catch(()=>{});api.art=art;}
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RVEmblem=api;
  if(root.document?.head)style(root.document);
})(typeof window!=='undefined'?window:globalThis);
