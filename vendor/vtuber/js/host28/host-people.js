// WHO IS HOSTING TONIGHT: two or three people can share one computer, and each has their own face scan.
// A press swaps the scan, the hand size and the resting posture together (js/v9/show-tab.js chooseHost). Names stay on this computer.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  if(root.top!==root)return;
  root.RVHostPeople=Object.freeze({
    /** {kind:'own'|'shared'|'none', at, name} for the person who hosts now */
    now:()=>api.scan(root.__vt?.st?.srv?.mask,root.VTShowTab?.hostSlot?.()||1,root.VTShowTab?.hostName?.()),
    mount(host,v,go){if(host)api.mount(root,host,v,go);},
  });
})(typeof self!=='undefined'?self:globalThis,()=>{
  'use strict';
  function scan(mask,n,name='Host '+n){
    const own=mask?.faces?.own?.[n],shared=mask?.faces?mask.faces.shared:mask?.rest;
    return {name,at:own||shared||0,kind:own?'own':shared?'shared':'none',...(own&&mask.faces.old?.includes?.(n)?{old:true}:null)};
  }
  const sameDay=(a,b)=>new Date(a).toDateString()===new Date(b).toDateString();
  function words(s,now=Date.now()){
    if(s.kind==='none')return 'No face scan yet';
    if(s.kind==='shared')return 'Old scan, scan again';
    if(s.old)return 'Scanned before update';
    return 'Scanned '+(sameDay(s.at,now)?'today':new Date(s.at).toLocaleDateString('en-US',{month:'short',day:'numeric'}));
  }
  function note(s){
    return s.kind==='none'?s.name+' has no face scan yet. Press Scan my face, so the eyes and face match.':
      s.kind==='shared'?'This scan is from before this computer knew who was who. Press Scan my face, so it is surely '+s.name+'’s.':
      s.old?'The show uses the scan from before the update. Two hosts here? Then '+s.name+' scans once more.':
      'The show uses '+s.name+'’s own scan. Press a name when somebody else hosts.';
  }
  function mount(w,host,v,go){
    const d=w.document,ui=()=>w.VTShowTab;
    const group=()=>{const a=v.settings;return !!(a?.mask&&a.camMode&&a.groupCam);};      // GROUP CAMERA: nobody is scanned
    host.innerHTML='<header class="rd-who-head"><h2>Who is hosting tonight?</h2><p id="rdWhoNote" role="status"></p></header>'+
      '<div class="rd-who-row"><div class="rd-who-people" role="group" aria-label="Who is hosting tonight?">'+[1,2,3].map(n=>
        '<button type="button" id="rdWho'+n+'" data-who="'+n+'" aria-pressed="false"><b></b><small></small></button>').join('')+'</div>'+
      '<button type="button" id="rdWhoScan">Scan my face</button><button type="button" id="rdWhoName">Change name</button></div>'+
      '<form id="rdWhoForm" hidden><label for="rdWhoText">Name</label><input id="rdWhoText" aria-label="Name" type="text" maxlength="16" autocomplete="off" spellcheck="false">'+
      '<button type="submit" id="rdWhoSave">Save name</button><button type="button" id="rdWhoCancel">Cancel</button></form>';
    const $=id=>d.getElementById(id),text=(e,s)=>{if(e.textContent!==s)e.textContent=s;},form=$('rdWhoForm');
    function paint(){
      const now=ui()?.hostSlot?.()||1,busy=ui()?.hostBusy?.()===true,mask=v.st?.srv?.mask,many=group();
      for(const n of [1,2,3]){
        const b=$('rdWho'+n),s=scan(mask,n,ui()?.hostName?.(n));
        text(b.firstChild,s.name);text(b.lastChild,ui()?.hostAsks?.()===n?'Press once more':many?'No scan needed':mask?words(s):'Checking…');b.dataset.scan=many?'group':mask?s.kind:'';
        b.setAttribute('aria-pressed',String(n===now));b.disabled=busy;b.dataset.why=busy?'Finish the scan first.':'';
      }
      const s=scan(mask,now,ui()?.hostName?.(now)),ready=go.ready();
      text($('rdWhoNote'),ui()?.hostNews?.()||(many?'Group camera scans nobody. Everybody in the picture is on the show.':mask?note(s):'Checking your face scans…'));host.dataset.asks=String(!!ui()?.hostAsks?.());host.dataset.scan=many?'group':mask?s.kind:'';
      const k=$('rdWhoScan');k.disabled=busy||many||!ready;k.dataset.why=busy?'The scan is running.':many?'Group camera needs no face scan.':ready?'':'Choose your camera first. Then scan your face.';
    }
    function rename(open){
      form.hidden=!open;$('rdWhoName').setAttribute('aria-expanded',String(open));
      if(open){const i=$('rdWhoText');i.value=ui()?.hostName?.()||'';i.focus();i.select();}
    }
    host.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.who){ui()?.chooseHost?.(Number(b.dataset.who));rename(false);}
      else if(b.id==='rdWhoScan')go.scan();
      else if(b.id==='rdWhoName')rename(form.hidden);
      else if(b.id==='rdWhoCancel'){rename(false);$('rdWhoName').focus();}
      paint();
    });
    form.addEventListener('submit',e=>{e.preventDefault();ui()?.nameHost?.(ui().hostSlot(),$('rdWhoText').value);rename(false);$('rdWhoName').focus();paint();});
    // Typing a name never presses a show key
    for(const k of ['keydown','keyup'])form.addEventListener(k,e=>{e.stopPropagation();if(k==='keydown'&&e.key==='Escape'){rename(false);$('rdWhoName').focus();}});
    w.setInterval(()=>{if(host.getClientRects().length)paint();},500);
    rename(false);paint();
  }
  return {scan,words,note,mount};
});
