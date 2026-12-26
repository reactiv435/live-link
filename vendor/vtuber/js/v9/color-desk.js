// Color desk lives in the private board. Only the artist's on-air selection
// goes to the renderer. Each paired account owns three local looks.
(function(root){
  'use strict';
  const C=root.RVColours;
  if(!C)return;
  const localKey='reactivvibe-colors-v1';
  const valid=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
  // left, right and split are the hand colors of an older show. There is no
  // key for them any more, but a saved look keeps them and still opens.
  const cleanSlot=s=>({ui:C.theme(s?.ui),panel:s?.panel==='match'||!s?.panel?'match':C.theme(s.panel),
    left:C.shade(s?.left),right:C.shade(s?.right||s?.left),split:s?.split===true});
  const read=s=>({active:[1,2,3].includes(s?.active)?s.active:1,
    slots:[0,1,2].map(i=>cleanSlot(s?.slots?.[i]))});
  let data=read(),scope=null,post=null,el=null,apply=null;
  let writing=false,queued=null,undo=null,revision=0,message='For this session',errored=false;
  const pick=()=>data.slots[data.active-1];
  const panel=()=>pick().panel==='match'?pick().ui:pick().panel;
  function onAir(){
    const s=pick(),right=s.split?s.right:s.left,colour=panel();
    return {...(colour==='crimson'?{}:{panelTheme:colour}),
      ...(s.left==='crimson'&&right==='crimson'?{}:{ribbon:{left:s.left,right}})};
  }
  const channels=[["ReactivVibeAI","crimson"],["Melanie Heart","pink"],["Shadowulf75","copper"],["TriEmrys","pine"],["Dark Spark FM","ember"],["DJ Guido","crown"],["Falcothebard","broadcast"],["8 L1VES","lime"],["Common-Joe","aurora"],["Brown360","gold"],["Mercury Obscura","orchid"],["SSG Reaper","field"],["TheRejectsLabelTeam","sepia"]];
  // Offer every palette by its own name, including colors shared by host picks.
  const studio=Object.keys(C.palettes);
  let family='studio',scan=0,signKey='',suggested=[],hint='';
  function chip(id,caption){
    const [name,main,edge,,bg,raised]=C.palettes[id];
    const title=caption?caption+' · '+name:name;
    return '<button type="button" class="rvd-paint" data-ui="'+id+'" title="'+title+'" aria-label="'+title+'" style="--tone-a:'+main+';--tone-b:'+edge+';--tone-c:'+raised+';--tone-d:'+bg+'"><i></i><span>'+(caption||name)+'</span></button>';
  }
  function resetSign(){
    ++scan;signKey='';suggested=[];hint='';
  }
  function signChanged(){
    if(signKey&&root.RVSignPalette?.key()!==signKey){resetSign();return true}
    return false;
  }
  function drawer(){
    if(!el)return;
    const host=family==='channels',sign=family==='sign',s=pick(),group=el.querySelector('[data-paints]');
    signChanged();
    const list=host?channels.map(([who,id])=>chip(id,who)):sign?suggested.map(id=>chip(id)):studio.map(id=>chip(id));
    const layout=family+'-'+list.length+'-'+suggested.join('.');
    if(group.dataset.layout!==layout){
      group.innerHTML=list.join('');group.dataset.layout=layout;
    }
    group.dataset.family=family;
    for(const btn of el.querySelectorAll('[data-page]'))toggle(btn,btn.dataset.page===family);
    const read=el.querySelector('[data-read]');
    read.hidden=!sign;read.disabled=hint==='Reading colors…';
    read.textContent=suggested.length?'Read again':'Read sign colors';
    const note=el.querySelector('[data-about]');
    const key=sign?root.RVSignPalette?.key():'';
    note.hidden=!sign&&!host;
    note.textContent=sign?(hint||(key?'Use the current sign to suggest up to three looks.':'Choose a file in Show sign first.')):
      host?'Inspired by the channel banners. Each host keeps their own sign.':'';
    if(sign&&!key)read.disabled=true;
    for(const btn of group.querySelectorAll('[data-ui]'))toggle(btn,btn.dataset.ui===s.ui);
  }
  async function readSign(){
    const sampler=root.RVSignPalette;
    if(!sampler||!sampler.key())return;
    const n=++scan;signKey=sampler.key();hint='Reading colors…';suggested=[];drawer();
    let result;
    try{result=await sampler.read()}catch{}
    if(n!==scan)return;
    if(signChanged()){drawer();return}
    suggested=(result?.ids||[]).filter(id=>C.theme(id)===id).slice(0,3);
    hint=suggested.length?'Choose a match. The sign keeps its original colors.':result?.reason||'Could not read this sign. Choose from All themes.';
    drawer();
  }
  function notice(s,bad=false){
    message=s;errored=bad;
    const node=el?.querySelector('[data-note]');
    if(node){
      if(node.textContent!==s)node.textContent=s;
      node.dataset.issue=bad?'yes':'no';
      el.querySelector('[data-act="retry"]').hidden=!bad;
    }
  }
  async function drain(){
    if(writing)return;
    writing=true;
    try{
      while(queued){
        const item=queued;queued=null;
        if(scope!==item.body.lookScope||!valid(scope))continue;
        let r=null;
        try{r=await post?.('look-theme',item.body);}catch{ /* Keep the visible settings for this session. */ }
        if(item.n!==revision||scope!==item.body.lookScope)continue;
        if(r?.ok===true)notice('Saved for this host on this computer');
        else notice('Applied here. Could not save this look.',true);
      }
    }finally{writing=false}
  }
  function save(){
    ++revision;
    if(valid(scope)){
      queued={n:revision,body:{lookScope:scope,theme:pick().ui,look:read(data)}};
      notice('Saving this host’s looks…');drain();return;
    }
    if(scope==='local'){
      try{
        localStorage.setItem(localKey,JSON.stringify(read(data)));
        notice('Saved in this browser');return;
      }catch{notice('Applied here. Local storage is unavailable.',true);return}
    }
    notice('Session only until LIVE Link confirms the host');
  }
  function switchLook(srv,send,changed){
    post=send;
    if(!srv)return;
    const target=valid(srv.lookScope)?srv.lookScope:
      (srv.embedded||Object.prototype.hasOwnProperty.call(srv,'lookScope')?'':'local');
    if(target===scope){
      if(el?.querySelector('details')?.open&&family==='sign'){
        const current=root.RVSignPalette?.key()||'';
        if(signChanged()||el.querySelector('[data-read]').disabled===!!current&&hint!=='Reading colors…')drawer();
      }
      return;
    }
    resetSign();family='studio';
    const old=JSON.stringify(onAir());
    ++revision;queued=null;undo=null;scope=target;
    let record=null;
    if(valid(scope)){
      record=srv.savedLook;
      notice(record?'Restored for this host on this computer':'New looks will save for this host');
    }else if(scope==='local'){
      try{record=JSON.parse(localStorage.getItem(localKey)||'null')}catch{}
      notice('Three local looks on this computer');
    }else notice('Session only until LIVE Link confirms the host');
    data=read(record);
    paint();
    if(old!==JSON.stringify(onAir()))changed?.();
  }
  function toggle(b,on){b.setAttribute('aria-pressed',String(on))}
  function paint(){
    const s=pick();
    C.style(document.documentElement,s.ui);
    if(!el)return;
    const q=k=>el.querySelector(k);
    q('[data-face]').textContent=C.palettes[s.ui][0];
    q('[data-look]').textContent='Look '+data.active;
    for(const btn of el.querySelectorAll('[data-slot]')){
      const slot=Number(btn.dataset.slot),look=data.slots[slot-1];
      btn.style.setProperty('--look-color',C.palettes[look.ui][1]);toggle(btn,slot===data.active);
    }
    drawer();
    q('[data-panel]').value=s.panel;
    q('[data-act="reset"]').textContent=undo?'Undo reset':'Reset this look';
    q('[data-scope]').textContent=valid(scope)?'This host':scope==='local'?'This computer':'This session';
    notice(message,errored);
  }
  function edit(change,restore=false){
    if(!restore)undo=null;
    const before=JSON.stringify(onAir()),snapshot=JSON.stringify(data);
    change(pick());paint();
    if(snapshot===JSON.stringify(data))return;
    save();
    if(before!==JSON.stringify(onAir()))apply?.();
  }
  function mount(node,onChange){
    if(!node||node===el)return;
    el=node;apply=onChange;
    const themes=Object.entries(C.palettes);
    const options=themes.map(([id,[name]])=>'<option value="'+id+'">'+(id==='crimson'?'Original show colors':name)+'</option>').join('');
    el.innerHTML='<details><summary><b class="rvd-title">Host colors</b><span class="rvd-sel" data-look></span>'+
      '<span class="rvd-face"><i></i><span data-face></span></span>'+
      '<span class="rvd-open"></span></summary>'+
      '<div class="rvd-inside"><div class="rvd-top"><span data-scope></span><div class="rvd-switches" role="group" aria-label="Saved looks">'+
      [1,2,3].map(i=>'<button type="button" data-slot="'+i+'"><i></i>Look '+i+'</button>').join('')+
      '</div><button type="button" class="rvd-reset" data-act="reset">Reset this look</button></div>'+
      '<div class="rvd-sections"><section><div class="rvd-line"><b>Control theme</b><div class="rvd-switches" role="group" aria-label="Inspiration">'+
      '<button type="button" data-page="studio">All themes · '+studio.length+'</button><button type="button" data-page="channels">Hosts</button><button type="button" data-page="sign">My sign</button></div></div>'+
      '<div class="rvd-themes" data-paints role="group" aria-label="Control theme"></div>'+
      '<div class="rvd-ideas"><p data-about aria-live="polite" hidden></p><button type="button" data-read hidden>Read sign colors</button></div>'+
      '<label class="rvd-panel">On-air panels <select data-panel><option value="match">Follow control theme</option>'+options+'</select></label>'+
      '<p>Music, Hype and chat votes. Your video sign stays as uploaded.</p></section></div>'+
      '<div class="rvd-footer"><span role="status" data-note></span><button type="button" class="rvd-reset" data-act="retry" hidden>Save again</button></div></div></details>';
    el.querySelector('details').addEventListener('toggle',()=>{if(el.querySelector('details').open)drawer()});
    el.addEventListener('click',e=>{
      const hit=e.target.closest('button');if(!hit||!el.contains(hit))return;
      const d=hit.dataset;
      if(d.slot)edit(()=>{data.active=Number(d.slot)});
      else if(d.page){family=d.page;drawer();}
      else if(d.read!==undefined)readSign();
      else if(d.ui)edit(s=>{s.ui=C.theme(d.ui)});
      else if(d.act==='reset'){
        const back=undo;undo=back?null:cleanSlot(pick());
        edit(()=>{data.slots[data.active-1]=back||cleanSlot()},true);
      }else if(d.act==='retry')save();
    });
    el.querySelector('[data-panel]').onchange=e=>edit(s=>{s.panel=e.target.value==='match'?'match':C.theme(e.target.value)});
    paint();
  }
  // Operator-only access. This retains the same save queue, slot and stale
  // host guard as the full editor. The audience receives only onAir().
  function identity(expected){
    if(!valid(expected)||scope!==expected)return null;
    return {ui:pick().ui,air:panel(),follow:pick().panel==='match',slot:data.active,
      studio:[...studio],channels:channels.map(r=>r.slice()),note:message,errored};
  }
  function choose(expected,id,target){
    if(!identity(expected)||!['both','ui','air'].includes(target)||typeof id!=='string'||C.theme(id)!==id)return false;
    const before=revision;
    edit(s=>{
      if(target==='air')s.panel=id;
      else {
        s.panel=target==='both'?'match':panel();
        s.ui=id;
      }
    });
    // Explicitly keeping the original crimson preset still finishes setup.
    if(before===revision)save();
    return true;
  }
  root.RVColorDesk=Object.freeze({sync:switchLook,mount,onAir,identity,choose});
})(globalThis);
