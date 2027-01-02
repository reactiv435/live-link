// Private desk only. All mutations go through the existing signed profile
// stores. Neither a host identifier nor a sample of an image goes to the stage.
(function (w){
  'use strict';
  const valid=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
  // With OBS closed, only a deliberate checkout from the visible guide
  // can open the host's palette. Never infer that an output is stopped.
  function newHost(s){
    return !!(s?.embedded&&valid(s.lookScope)&&s.hostSign===true&&s.savedLook===null&&
      s.privateOutput===false&&s.roomLive===false&&s.privatePicture?.outputs!=='active');
  }
  function eligible(server,sign,fromGuide=false){
    return !!(newHost(server)&&sign&&!sign.stored&&!sign.busy&&!sign.warning&&
      ((server.privateOutputKnown===true&&server.privatePicture?.outputs!=='unknown')||
       (fromGuide===true&&server.privatePicture?.capture==='disconnected'&&server.obs!=='ok')));
  }
  // What every "Theme & colors" key shows while the picker is closed: the theme's name, or why it cannot be used yet.
  function keyWords({server,look,palettes,waited=0}){
    if(look){const p=palettes[look.ui];return {name:p[0],why:'',a:p[1],b:p[2]};}
    if(valid(server?.lookScope))return {name:'Checking host',why:'Loading this host’s saved theme. It fills in by itself.'};
    if(!server||waited<8000)return {name:'Checking host',why:'Checking which host is signed in. It fills in by itself.'};
    return {name:'Not signed in',why:'Open the LIVE Link main window and sign in with your host account. Your theme then loads here.'};
  }
  // First setup is not over for a host who never chose or kept a look. Nothing asks while a show is out.
  function unpicked(s){
    return !!(s?.embedded&&valid(s.lookScope)&&s.hostSign===true&&s.savedLook===null&&!s.roomLive&&!s.privateOutput&&s.privatePicture?.outputs!=='active');
  }
  function mount({root,panel,v,advanced,feedback}){
    const d=root.ownerDocument,desk=w.RVColorDesk,col=w.RVColours;
    const header=panel.querySelector('[data-care-page="setup"] .mx-next');
    if(!header||!desk?.identity||!col||w.location?.host!=='127.0.0.1:8797')return null;
    const node=d.createElement('details');node.className='id-show rd-tile';
    node.innerHTML=
      '<summary><i class="id-sample" aria-hidden="true"></i><b>Theme &amp; colors</b><span data-id-value></span><span data-id-name></span><span class="id-open">Choose theme &amp; sign</span></summary>'+
      '<div class="id-content">'+
        '<div class="id-media"><div class="id-display">'+
          '<svg aria-hidden="true" viewBox="0 0 60 60"><g stroke="currentColor" fill="none" stroke-width="1.7"><ellipse cx="30" cy="30" rx="26" ry="10"/><ellipse cx="30" cy="30" rx="26" ry="10" transform="rotate(60 30 30)"/><ellipse cx="30" cy="30" rx="26" ry="10" transform="rotate(120 30 30)"/></g><circle cx="30" cy="30" r="5" fill="currentColor"/></svg>'+
          '<canvas width="404" height="172" hidden aria-label="Preview of your show sign"></canvas>'+
          '<div class="id-file"><b>Show sign</b><small data-id-file></small></div></div>'+
          '<div class="id-row"><button type="button" data-id-do="add">Add my sign</button><button type="button" data-id-do="toggle" hidden>Hide sign</button><button type="button" data-id-do="edit">Manage</button></div>'+
          '<p data-id-sign role="status"></p>'+
        '</div>'+
        '<div class="id-theme"><div class="id-title"><b>Host colors</b><div class="id-row" role="group" aria-label="Which colors to change">'+
          '<button type="button" data-id-target="both">Both</button><button type="button" data-id-target="ui">Desk</button><button type="button" data-id-target="air">On air</button></div></div>'+
          '<div class="id-sources" role="group" aria-label="Choose where colors come from"><button type="button" data-id-source="studio">All themes · '+Object.keys(col.palettes).length+'</button><button type="button" data-id-source="hosts">Host picks</button><button type="button" data-id-source="sign">From my sign</button></div>'+
          '<div class="id-grid" role="group" aria-label="Choose a host palette"></div>'+
          '<p data-id-hint></p><div class="id-controls"><span data-id-selection></span><button type="button" data-id-do="full">More color options</button></div>'+
        '</div>'+
      '</div>'+
      '<div class="id-actions"><span data-id-status role="status"></span><button type="button" data-id-do="retry" hidden>Save again</button><button type="button" data-id-do="keep" hidden>Keep current look</button><button type="button" data-id-do="perform">Open Performance</button></div>';
    (panel.querySelector('.mx-first')||header).after(node);      // who is hosting and the camera come first
    const q=k=>node.querySelector(k),all=k=>[...node.querySelectorAll(k)],get=id=>d.getElementById(id);
    const button=id=>q('[data-id-do="'+id+'"]'),write=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
    const note=(key,t)=>write(q('[data-id-'+key+']'),t||'');
    const state=()=>v.st?.srv,where=()=>state()?.lookScope;
    const see=()=>w.VTSignCard?.identity?.(where());
    const preview=q('canvas'),mark=q('svg');
    let owner='',target='both',family='studio',offer=null,seen='',changed=false;
    let unsigned=0;
    let sampleKey='',serial=0,matches=[],reason='',signature='',reading=false;
    function words(){
      const s=state(),now=w.performance.now();
      if(s&&!valid(s.lookScope))unsigned=unsigned||now;else unsigned=0;
      return keyWords({server:s,look:desk.identity(where()),palettes:col.palettes,waited:unsigned?now-unsigned:0});
    }
    // The keys stand on pages that are built after this tile, so they are looked up each time.
    function paintKeys(){
      const k=words(),title=k.why||'Theme: '+k.name+'. Press to choose your theme and show sign.';
      for(const b of root.querySelectorAll('[data-make-yours]')){
        const name=b.querySelector('[data-yours-name]');
        if(name)write(name,k.name);
        if(b.title!==title)b.title=title;
        if(b.dataset.wait!==(k.why?'yes':'no'))b.dataset.wait=k.why?'yes':'no';
        for(const [key,tone] of [['--ya',k.a],['--yb',k.b]])if(b.style.getPropertyValue(key)!==(tone||''))b.style.setProperty(key,tone||'');
      }
      return k;
    }
    const todo=()=>!changed&&unpicked(state())&&!!desk.identity(where());
    function forget(){
      serial++;sampleKey='';reading=false;matches=[];reason='';signature='';
      preview.hidden=true;mark.removeAttribute('hidden');preview.width=404;
    }
    function same(){
      const source=where();
      return !!(valid(source)&&owner===source&&desk.identity(owner));
    }
    function changeSource(here,look){
      forget();owner=here;target=look?.follow?'both':'ui';family='studio';
      changed=false;
    }
    function loadSample(key){
      forget();sampleKey=key;
      if(!key)return;
      const run=serial,prior=owner;
      reading=true;
      Promise.resolve().then(()=>run===serial&&prior===where()&&same()&&key===w.RVSignPalette?.key?.()?w.RVSignPalette.read(true):null).then(r=>{
        if(run!==serial||prior!==where()||!same()||key!==w.RVSignPalette.key())return;
        matches=(r?.ids||[]).filter(id=>typeof id==='string'&&col.theme(id)===id).slice(0,3);
        reason=matches.length?'Sign matches only. Open All themes for the full set.':r?.reason||'Choose from All themes or try another sign.';
        if(r?.still&&r.still.width>0){
          const ctx=preview.getContext('2d'),s=r.still,k=Math.min(preview.width/s.width,preview.height/s.height);
          const x=s.width*k,y=s.height*k;
          ctx.clearRect(0,0,preview.width,preview.height);
          ctx.drawImage(s,(preview.width-x)/2,(preview.height-y)/2,x,y);
          // SVG does not reflect the HTMLElement.hidden property.
          mark.setAttribute('hidden','');preview.hidden=false;
        }
      }).catch(()=>{if(run===serial)reason='Could not read the sign. Open Manage or pick from All themes.';})
      .finally(()=>{if(run===serial){reading=false;paint();}});
    }
    function drawChoices(look){
      const grid=q('.id-grid'),set=family==='hosts'?look.channels.map(([n,id])=>[id,n]):
        (family==='studio'?look.studio:matches).map(id=>[id,col.palettes[id][0]]);
      const key=family+set.map(([id])=>id).join('|');
      if(key!==signature){
        signature=key;node.dataset.family=family;
        const chips=set.map(([id,title])=>{
          const c=col.palettes[id],b=d.createElement('button');
          b.type='button';b.dataset.idTheme=id;b.textContent=title;
          b.style.setProperty('--a',c[1]);b.style.setProperty('--b',c[2]);b.style.setProperty('--bg',c[4]);
          b.title=family==='hosts'?title+' · '+c[0]:title;
          return b;
        });
        grid.replaceChildren(...chips);
      }
      const pick=target==='air'?look.air:target==='ui'||look.follow?look.ui:null;
      for(const b of all('[data-id-theme]'))b.setAttribute('aria-pressed',String(b.dataset.idTheme===pick));
      for(const b of all('[data-id-target]'))b.setAttribute('aria-pressed',String(b.dataset.idTarget===target));
      for(const b of all('[data-id-source]'))b.setAttribute('aria-pressed',String(b.dataset.idSource===family));
    }
    function paint(){
      const host=where(),look=desk.identity(host),sign=see();
      if(owner!==host)changeSource(host,look);
      if(!look&&sampleKey)forget();
      const told=paintKeys();
      note('value',told.name);
      note('name',sign?.file?sign.active?'Sign on':'Sign off':'Add a video or picture');
      if(!node.open)return;
      write(q('.id-open'),'Close');
      node.dataset.first=String(todo());
      const current=!!look&&same();
      button('keep').hidden=!current||node.dataset.first!=='true';
      button('retry').hidden=!look?.errored;
      button('full').disabled=!current;
      const canSign=current&&!!sign;
      button('edit').disabled=!canSign||!get('rvEditSign')||!!get('rvSignTools')?.hidden;
      button('add').disabled=!canSign||!sign.canAdd||!get('signFile');
      write(button('add'),sign?.file?'Add another':'Add my sign');
      button('toggle').hidden=!canSign||!sign?.file;
      button('toggle').disabled=!canSign||sign.busy||!w.VTSignCard?.displayForHost;
      write(button('toggle'),sign?.active?'Hide sign':'Show sign');
      const wait=!current?told.why:!sign?'Waiting for your signed-in host profile.':sign.busy?'Your last sign is still loading.':'';
      for(const [k,why] of [['full',wait],['edit',wait||'The sign editor is not ready yet.'],['add',wait||'No room for another sign. Press Edit sign and remove one.'],['toggle',wait||'The sign is not ready yet.']])
        if(button(k).disabled)button(k).dataset.why=why;else delete button(k).dataset.why;
      button('toggle').title='Save sign visibility for this host. Press S during the show for a temporary change.';
      note('file',sign?.file||'Video or picture');
      const status=sign?.warning||sign?.notice||
        (!sign?'Waiting for your signed-in host profile.':!sign.file?'Your first sign turns on when added. It stays on this PC.':
        sign.active?(sign.state==='busy'||sign.state==='bad'?sign.message:'Moves aside for show graphics and returns automatically.'):
        sign.enabled?'Hidden for this show. Press S to bring it back.':'Hidden until you show it.');
      note('sign',status);
      const key=canSign&&sign.file&&!sign.warning?w.RVSignPalette?.key?.()||'':'';
      if(sampleKey!==key){
        if(!key)forget();
        else if(family==='sign'||state()?.privateOutputKnown===true&&state().privateOutput===false&&state().roomLive===false&&state().privatePicture?.outputs==='clear')loadSample(key);
        else forget();
      }
      note('status',!current?told.why:look.note);
      if(!current){
        signature='';q('.id-grid').replaceChildren();note('selection','');note('hint','');
        for(const b of all('[data-id-target],[data-id-source]')){b.disabled=true;b.dataset.why=told.why;}
        return;
      }
      for(const b of all('[data-id-target],[data-id-source]')){b.disabled=false;delete b.dataset.why;}
      drawChoices(look);
      note('selection','Desk · '+col.palettes[look.ui][0]+'    On air · '+col.palettes[look.air][0]);
      note('hint',family==='sign'?(!key?(sign?.warning||'Add a show sign to see suggested colors.'):reading?'Reading your sign…':reason):
        family==='hosts'?'Inspired by our host profiles. Only the colors change.':'Choose a theme. Your sign keeps its own colors.');
    }
    function request(first,fromGuide=false){
      offer=null;
      const s=state();
      if(!first||!newHost(s)||s.lookScope===seen)return;
      offer={owner:s.lookScope,fromGuide:fromGuide===true,until:w.performance.now()+4200};
    }
    // Never interrupt a review, an active output, a returning setup or
    // another choice already being made while a late profile loads.
    function poll(){
      paintKeys();
      if(!offer)return;
      const s=state();
      if(w.performance.now()>offer.until||offer.owner!==s?.lookScope||s.roomLive||s.privateOutput||
        root.dataset.page!=='perform'||s.savedLook||d.hidden){offer=null;return;}
      if(!eligible(s,see(),offer.fromGuide)||!desk.identity(s.lookScope)||d.querySelector('dialog[open]'))return;
      seen=s.lookScope;offer=null;
      root.querySelector('nav [data-do="setup"]')?.click();
      open();
    }
    function open(){
      node.open=true;
      paint();
      if(!panel.hidden){
        panel.scrollTop=0;
        q('summary').focus({preventScroll:true});
      }
    }
    // Every "Theme & colors" key and the row in Settings open this same tile.
    function go(){
      offer=null;root.querySelector('nav [data-do="setup"]')?.click();open();
      const k=paintKeys();if(k.why)feedback?.(k.name+'. '+k.why);
    }
    root.addEventListener('click',e=>{
      if(!e.isTrusted||!e.target.closest('[data-make-yours]'))return;
      go();
    });
    const cancel=e=>{if(e.isTrusted)offer=null;};
    d.addEventListener('pointerdown',cancel,true);d.addEventListener('keydown',cancel,true);
    node.addEventListener('toggle',()=>{if(!node.open){forget();write(q('.id-open'),'Choose theme & sign');}else paint();});
    node.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!e.isTrusted||!b||b.disabled||!node.contains(b)||panel.hidden)return;
      const {idDo:k,idTheme:id,idTarget:to,idSource:src}=b.dataset;
      if(k==='perform'){node.open=false;root.querySelector('nav [data-do="perform"]')?.click();return;}
      if(!same()){paint();return;}
      if(to)target=to;
      if(src){
        family=src;
        if(src==='sign'&&!reading&&!matches.length&&see()?.file&&!see()?.warning)loadSample(w.RVSignPalette?.key?.()||'');
      }
      if(id||k==='keep'||k==='retry'){
        const look=desk.identity(owner);
        if(id)changed=desk.choose(owner,id,target);
        else changed=desk.choose(owner,look.ui,look.follow?'both':'ui');
      }
      if(k==='full')advanced('#rvColors details',false);
      if(k==='edit'&&see())advanced('#rvEditSign',get('rvEditSign')?.getAttribute('aria-expanded')!=='true');
      if(k==='add'&&see()?.canAdd){family='sign';get('signFile')?.click();}
      if(k==='toggle'&&see()?.file&&!w.VTSignCard?.displayForHost?.(owner,!see().active))feedback?.('Sign is busy. Try again when it finishes saving.');
      paint();
    });
    return {request,poll,open,paint,go,todo};
  }
  w.RVShowIdentity=Object.freeze({mount,eligible,newHost,keyWords,unpicked});
})(globalThis);
