// Visible pieces and driven shapes belong to a particular imported host.
// Never modify a face target or scale the full character to imitate an accessory.
((G)=>{
'use strict';
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;

// The signed 15 model stores two 1,028-vertex metal primitives on the
// strap. Each contains both buckles. Their sculpted garment delta flattened
// the lower frame. Fit the two rigid pieces in strap-local metres, retaining
// the original attachment, baseline geometry and secondary motion.
function buckleTrim(mesh,target){
  const src=mesh.getVerticesData?.('position'),dst=target.getPositions?.();
  if(!src||!dst||src.length!==3*1028||dst.length!==src.length||!target.setPositions)return;
  const hard=dst.slice();
  for(let i=0;i<src.length;i+=3){
    const high=src[i+1]>0;
    const x=src[i],y=src[i+1]-(high ? .025 : -.025),z=src[i+2];
    hard[i]=1.01*x+(high ? .001 : -.002);
    hard[i+1]=src[i+1]+(high ? 0 : -.019)+x*.14-.03*y-.24*z;
    hard[i+2]=src[i+2]+(high ? .016 : .089)+.18*y-.22*x;
  }
  target.setPositions(hard);
  // Updating a populated morph channel leaves Babylon’s texture cache intact.
  mesh.morphTargetManager.synchronize?.();
}
function bind(hero,B){
  const groups={glasses:[],bag:[],cardigan:[]},numeral=hero.id==='hatter15'?'15':'07';
  const rise=new Set(),sway=new Set();
  const gift=new Set(),ears=new Set(),arcs=new Set(),families=new Set();
  const seen={glasses:false,cardigan:false,bag:false};
  function family(m){
    // Babylon places each primitive under a parent for a multi-material mesh.
    for(let n=m;n&&n!==hero.holder;n=n.parent){
      if(n.name?.startsWith('M_'))return n.name.split('_primitive')[0].replace(/\.[0-9]{3}$/,'');
    }
    return m.name||'';
  }
  for(const m of hero.meshes){
    const name=family(m);
    if(/^M_(Glasses|Lens|Temple|Frame|Hinge)(?:[._]|$)/.test(name))groups.glasses.push(m);
    if(numeral==='07'&&/^M_(Bag|Strap|StrapHardware)(?:[._]|$)/.test(name))groups.bag.push(m);
    if(numeral==='15'&&/^M_(Cardigan|Sleeve|Cuff|Knit)(?:[._]|$)/.test(name))groups.cardigan.push(m);
    const set=m.morphTargetManager;
    if(!set)continue;
    let raised=null,arc=null;
    for(let j=0;j<set.numTargets;j++){
      const mt=set.getTarget(j);
      if(mt?.name==='RV_Gift20'){
        if(numeral==='15' && name==='M_StrapHardware' && !gift.has(mt))buckleTrim(m,mt);
        gift.add(mt);families.add(name);
      }
      if(mt?.name==='RV_Rebound')rise.add(mt);
      if(mt?.name==='RV_Sway')sway.add(mt);
      if(mt?.name==='RV_EarsUp'&&numeral==='15')raised=mt;
      if(mt?.name==='RV_EarsArc'&&numeral==='15')arc=mt;
    }
    if(raised){ears.add(raised);if(arc)arcs.add(arc);}
  }
  const marks={};
  for(const key of ['Eyes','Chin','Meter','Atom','Pencil','Book','GiftCenter']){
    marks[key]=hero.node('RV_'+key)||null;
  }
  const ready=!!(marks.GiftCenter&&families.size>=2&&gift.size>=2);
  // Pairs are authored in the same parent space. Read both endpoints
  // once at bind. The kit root, its needle and its projected readout then
  // share one translation, even with the animated chest tilted.
  const moves=[],chest=hero.node('Chest');
  function follow(name){
    const item=hero.node('RV_'+name),peak=hero.node('RV_'+name+'Peak');
    if(!item||!peak||!chest||item.parent!==peak.parent||!item.isDescendantOf(chest))return;
    const a=item.position,b=peak.position;
    if(!a||!b||![a.x,a.y,a.z,b.x,b.y,b.z].every(Number.isFinite))return;
    moves.push({item,from:a.clone(),to:b.clone()});
  }
  if(numeral==='07'){
    follow('Perch');
    follow('PerchRight');
  }else follow('GaugeRoot');
  follow('GiftCenter');
  const needle=hero.node('RV_Needle'),base=needle?.rotationQuaternion?.clone();
  const spin=B.Quaternion.Identity();
  function toggle(key,value){
    const list=groups[key];seen[key]=!!(list.length&&value);
    for(const mesh of list)mesh.isVisible=!!value;
  }
  function configure(a){
    toggle('glasses',a.glasses!==false);
    if(numeral==='07')toggle('bag',a.bag===true);
    if(numeral==='15')toggle('cardigan',a.cardigan!==false);
  }
  let amount=-1,flick=-1,pos=-1,lastRise=0,lastSwing=0;
  // The same 0..1 count drives both hosts. Seen from the front, 15's authored
  // swell is mostly depth under a long shirt and reads about half of 07's
  // (tests/claude-glb-front.js). Drive 15's garment targets and the rigid
  // pieces that ride them past the authored peak by one fixed factor. 07 is
  // multiplied by exactly 1. Set this to 1 to return 15 to the authored peak.
  const reach=numeral==='15'?1.35:1;
  const signed=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
  function pose(size,ear,loud,bounce=0,drift=0){
    const n=ready?unit(size):0,r=unit(ear),q=unit(loud);
    const up=rise.size?signed(bounce):0,across=sway.size?signed(drift):0;
    if(amount!==n||lastRise!==up||lastSwing!==across){
      if(amount!==n)for(const x of gift)x.influence=n*reach;
      if(lastRise!==up)for(const x of rise)x.influence=up;
      if(lastSwing!==across)for(const x of sway)x.influence=across;
      lastRise=up;lastSwing=across;
      for(const link of moves){
        B.Vector3.LerpToRef(link.from,link.to,n*reach,link.item.position);
        // The rigid meter, guest seat and burst center ride the fabric in Chest space.
        if(up||across){
          const p=link.item.position;
          p.x+=.0149*across;p.y+=.0199*up;p.z-=.0051*up;
        }
        link.item.markAsDirty?.('position');
      }
      amount=n;
    }
    if(flick!==r){
      for(const x of ears)x.influence=r;
      // The additive midpoint follows the raised ear's arc. A straight
      // blend alone shortens the ear dramatically half way up.
      const curve=4*r*(1-r);
      for(const x of arcs)x.influence=curve;
      if(ears.size)hero.secondary?.setEarLift?.(r);
      flick=r;
    }
    if(base&&pos!==q){
      B.Quaternion.RotationAxisToRef(B.Axis.Z,-1.72*q,spin);
      base.multiplyToRef(spin,needle.rotationQuaternion);
      needle.markAsDirty?.('rotationQuaternion');pos=q;
    }
  }
  function anchors(scene,w,h){
    const cam=scene.activeCamera;if(!cam)return null;
    const view=cam.viewport.toGlobal(w,h),mat=scene.getTransformMatrix();
    function project(n){
      if(!n)return null;
      const p=B.Vector3.Project(n.computeWorldMatrix(true).getTranslation(),B.Matrix.IdentityReadOnly||B.Matrix.Identity(),mat,view);
      return p.z>=0&&p.z<=1&&Number.isFinite(p.x+p.y)?[p.x,p.y]:null;
    }
    const eyes=project(marks.Eyes),chin=project(marks.Chin);if(!eyes||!chin)return null;
    const dx=chin[0]-eyes[0],dy=chin[1]-eyes[1],size=Math.hypot(dx,dy);
    if(size<3||size>h*.72||dy<0)return null;
    return {eyes,size,tilt:Math.atan2(-dx,dy),gift:project(marks.GiftCenter),
      meter:project(marks.Meter),atom:project(marks.Atom),book:project(marks.Book),pencil:project(marks.Pencil)};
  }
  pose(0,0,0);
  // An off switch does not remove the mesh. Show must keep the control
  // available so it can be switched on again, including on a fresh load.
  const available=Object.freeze({glasses:!!groups.glasses.length,bag:!!groups.bag.length,
    cardigan:!!groups.cardigan.length});
  return {ready,configure,pose,anchors,visible:()=>({...seen,available}),count:families.size,reach,
    ears:ears.size>0,needle:!!base,meter:!!marks.Meter};
}
G.RVHostFitted={bind};
})(window);
