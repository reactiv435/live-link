// Show-only automation. It can cycle an already selected venue. It cannot enable hand effects, change camera source, open a microphone,
// or arm itself after a restart. A manual choice always wins.
(function(root){
 'use strict';
 const cuts=['prism','velvet','atom'];
 const labels=['Prism sweep','Velvet fade','Atom iris'];
 const limit=(x,ok,d)=>ok.includes(x)?x:d;
 const choice=v=>v.settings.mask?v.settings.maskBg:v.settings.bg;
 let el,get,style='prism',beat=true,period=0;
 let roomAt=0,previous='',lastTick=-1,paused='';
 let scope='',savedKey='';
 function attach(v){
   const slug=v?.st?.srv?.lookScope;
   const next=typeof slug==='string'&&/^[a-f0-9]{32}$/.test(slug)?slug:'guest';
   if(next===scope)return;
   scope=next;period=0;previous='';
   savedKey=next!=='guest'?'rv-venue-change-1-'+next:'';
   let saved={};if(savedKey)try{saved=JSON.parse(localStorage.getItem(savedKey)||'{}')||{}}catch{}
   style=limit(saved.style,cuts,'prism');beat=saved.beat!==false;
 }
 function save(){
   if(savedKey)try{localStorage.setItem(savedKey,JSON.stringify({style,beat}))}catch{}
 }
 function air(v){
   if(!el)return {};
   if(v)attach(v);
   const data={...(style!=='prism'?{sceneChange:style}:{}),...(!beat?{sceneBeat:false}:{})};
   return data
 }
 function refresh(v){
   if(!v||!v.panel?.active)return;
   v.sendAvatar();
 }
 function isVenue(v){return root.VTLogic?.VENUES?.includes(choice(v))&&!(v.settings.mask&&v.settings.camMode)}
 function bump(){roomAt=performance.now()+period*60000}
 function touched(){bump();paused=''}
 function mount(host,read){
   if(!host||el)return;
   get=read;el=host;attach(get());el.className='rvCuts';
   el.innerHTML='<div class="rvLine"><strong>Transition</strong><button type="button" data-snap aria-pressed="true">On beat</button></div>'+
    '<div class="rvStyles">'+cuts.map((key,i)=>'<button type="button" data-switch="'+key+'" aria-pressed="false"><i></i>'+labels[i]+'</button>').join('')+'</div>'+
    '<div class="rvLine"><label>Change venue <select aria-label="Change venue automatically"><option value="0">Manually</option><option value="5">Every 5 min</option><option value="10">Every 10 min</option></select></label></div>'+
    '<small data-note>On beat waits for music only when there’s a pulse.</small>';
   el.addEventListener('click',e=>{
     const b=e.target.closest('button');if(!b||!el.contains(b))return;
     const v=get();if(!v)return;
     if(b.dataset.switch)style=limit(b.dataset.switch,cuts,'prism');
     else if(b.hasAttribute('data-snap'))beat=!beat;
     else return;
     save();v.claim();refresh(v);paint(v)
   });
   el.querySelector('select').onchange=e=>{const v=get();period=limit(+e.target.value,[5,10],0);bump();paused='';if(v){v.claim();paint(v)}};
   paint(get())
 }
 function paint(v){
   if(!el||!v)return;
   const set=(node,val)=>{if(node.getAttribute('aria-pressed')!==String(val))node.setAttribute('aria-pressed',String(val))};
   for(const b of el.querySelectorAll('[data-switch]'))set(b,b.dataset.switch===style);
   set(el.querySelector('[data-snap]'),beat);
   const select=el.querySelector('select');
   if(select.value!==String(period))select.value=String(period);
   let msg=[];
   if(period)msg.push(paused||(!isVenue(v)?'Choose a venue to start the cycle.':'Next change in '+Math.max(1,Math.ceil((roomAt-performance.now())/60000))+' min.'));
   const note=msg.join(' ')||(beat?'Changes land on the next beat when music is detected.':'The next venue appears as soon as it is ready.');
   const hint=el.querySelector('[data-note]');if(hint.textContent!==note)hint.textContent=note
 }
 function tick(v,safe=false){
   if(!el||!v)return;
   attach(v);
   const now=performance.now();
   const dt=lastTick<0?0:Math.max(0,now-lastTick);lastTick=now;
   const ack=v.settings.mask?v.st?.maskAck:v.st?.heroAck;
   const stamp=v.settings.mask?v.st?.maskAckAt:v.st?.heroAckAt;
   const world=choice(v);
   const key=(v.settings.mask?'mask':v.settings.character)+'/'+world;
   if(previous!==key){bump();previous=key;paused=''}
   if(!period){paint(v);return}
   const can=v.panel?.active&&v.live?.on&&ack?.on!==false&&ack&&now-stamp<3700&&
     (v.settings.mask?ack.ok!==false&&ack.drawn!==false:ack.character===v.settings.character&&ack.ready!==false)&&!safe&&dt<6500;
   const orb=ack?.galaxy;
   const busy=!!(ack?.reviewMoment?.busy||ack?.mochi?.busy||ack?.mochi?.held||ack?.mochi?.squeezed||
     orb?.held||orb?.flying||orb?.leaving||(orb?.phase&&!['none','hold'].includes(orb.phase))||
     ack?.costume?.kiss?.active||(ack?.missiles?.flying||0)>0||ack?.v8?.fight);
   const a=ack?.venue;
   paused='';
   if(period){
     if(!can||!isVenue(v)||a?.state!=='ready'||a.id!==world||a.changing){
       roomAt+=dt;paused=!isVenue(v)?'Choose a venue to cycle.':safe?'Paused in Safe mode.':'Waiting for the venue.'
     }else if(now>=roomAt){
       if(!busy){
         const rooms=root.VTLogic.VENUES.filter(r=>r!=='echo3d');      // Echo Gorge rests
         const id=rooms[(rooms.indexOf(world)+1)%rooms.length];
         bump();
         const go=()=>{if(v.settings.mask)v.setMaskBg(id);else v.setBg(id)};v.byItself?v.byItself(go):go()
       }else paused='Waiting for the current effect.'
     }
   }
   paint(v)
 }
 root.RVSceneDesk=Object.freeze({mount,paint,tick,onAir:air,touched});
})(window);
