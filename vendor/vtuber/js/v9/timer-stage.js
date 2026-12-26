// The controller is the only clock that can cross the finish. A renderer
// may show a running value, but a stale relay packet must not play the cue.
(function(root){
  'use strict';
  const T=root.RVStreamTime,A=root.RVTimerArt;
  if(!A||!T)return;
  let clock=null,heard='',seen=0,wake=0,where=null,started=0,finished=null,music=null;
  let currentTheme='crimson',options=[],geometry='';
  const box=b=>b?[b.x,b.y,b.w,b.h]:null;
  function forgetLayout(){where=null;geometry='';options=[]}
  function arrange(s,o){
    const key=JSON.stringify([s.position,s.x,s.y,box(o.sign),box(o.overlay),box(o.panel),box(o.copy),o.extra?.map(box)]);
    if(key!==geometry){
      geometry=key;where=null;options=A.positions(s,o);
    }
    return A.choose(options,o.head,where);
  }
  const time=()=>performance.now();
  const redraw=()=>root.RVStage?.redraw?.();
  const playing=()=>!!(music&&!music.paused&&!music.ended&&!music.muted&&music.volume>0);
  const active=()=>!!(clock||finished);
  function silence(){
    const old=music;music=null;
    if(old)root.RVPictureSound?.stop('timer-'+old.rvCue);
    if(old)try{old.pause()}catch{}
  }
  function cancel(){
    if(wake)clearTimeout(wake);
    wake=0;clock=finished=null;started=seen=0;forgetLayout();silence();
  }
  function disconnected(){
    if(!active()&&!music)return;
    cancel();redraw();
  }
  function sound(s){
    if(!s.sound||root.VTBoot?.MANUAL||root.__videoStepped)return;
    try{
      silence();
      const cue=music=new Audio('/assets/v9/stage/timer-'+s.cue+'.mp3');
      cue.rvCue=s.cue;
      const release=()=>{if(music===cue)music=null};
      cue.onended=cue.onerror=release;
      music.volume=root.RVStage?.quiet?.() ? .18 : .31;
      cue.play()?.catch(release);
      root.RVPictureSound?.play('timer-'+s.cue,{gain:music?.volume??cue.volume});
    }catch{ /* A muted source still gets its visual finish. */ }
  }
  function set(m){
    const t=time(),wall=Date.now(),prev=clock;
    const cur=m?.on?T.screen(m?.streamTimer,wall):null;
    const theme=root.RVColours?.panels()||'crimson',repaint=theme!==currentTheme;currentTheme=theme;
    if(cur?.sound===false||m?.timerQuiet===true)silence();
    if(!m?.on){disconnected();return}
    if(!cur){
      if(prev){clock=null;forgetLayout();redraw()}
      // A final pulse is deliberately very short. Finish its animation
      // even after the board has returned to idle.
      if(m?.timerDismiss===true&&(finished||music)){cancel();redraw()}
      return;
    }
    if(cur.state==='finish'){
      if(heard===cur.id)return;
      const known=prev?.id===cur.id&&prev.state==='running'&&t-seen<4050;
      if(!known||Math.abs(cur.at-prev.end)>1600)return;
      heard=cur.id;finished=cur;started=t-Math.max(0,wall-cur.at);clock=null;
      if(wake)clearTimeout(wake);wake=0;
      sound(cur);
      if(!root.VTBoot?.MANUAL&&!root.__videoStepped){
        root.dispatchEvent(new CustomEvent('rv:timer-finish'));
      }
      redraw();return;
    }
    if(cur.id===heard)return;
    if(finished||prev?.id!==cur.id){cancel()}
    clock=cur;seen=t;
    if(repaint||JSON.stringify(prev)!==JSON.stringify(cur))redraw();
  }
  function project(g,slots){
    if(wake)clearTimeout(wake);
    wake=0;
    if(!clock&&!finished)return false;
    const t=time(),wall=Date.now();
    if(finished&&t-started>=5260){finished=null;forgetLayout();return false}
    if(clock?.state==='running'&&t-seen>=4000){clock=null;forgetLayout();return false}
    const s=finished||clock;
    const ms=T.remaining(s,wall),sec=finished?(t-started)/1000:-1;
    // Static frames redraw on a second boundary, a tracked collision,
    // or when another stage layer already needs a picture.
    if(clock?.state==='running'){
      const next=ms>0?((ms-1)%1000)+1:1000;
      wake=setTimeout(redraw,Math.max(16,Math.min(4000-(t-seen),next+2)));
    }
    if(slots.opening){forgetLayout();return false}
    const b=arrange(s,slots);
    where=b;
    if(finished)A.festoon(g,sec,slots,b);
    if(b)A.plate(g,s,b,ms,sec);
    return !!finished;
  }
  function layoutChanged(head){
    return active()&&!!geometry&&A.choose(options,head,where)!==where;
  }
  function nameTop(y){
    return where&&A.intersect(where,{x:40,y,w:576,h:48})?where.y+where.h+9:y;
  }
  root.RVTimerStage=Object.freeze({set,project,disconnected,layoutChanged,nameTop,active,playing,celebrating:()=>!!finished});
})(globalThis);
