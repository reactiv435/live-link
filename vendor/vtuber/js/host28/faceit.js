// Native Faceit GLBs. Loaded only for an installed, selected host. See docs/faceit-hosts.md.
(function (G) {
  'use strict';
  const files = Object.freeze({ cat07: 'cat07.glb', hatter15: 'hatter15.glb' });
  const known = id => Object.prototype.hasOwnProperty.call(files, id);
  const enabled = id => known(id) && G.RVCast?.allows(id) === true;
  const unit = x => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
  // Keep the old safety limit on an unknown export. A side-fitted 07
  // has verified clearance for larger pulls on both sides of a smile.
  const LATERAL = Object.freeze({ cat07: Object.freeze({ knee: .40, cap: .54 }) });
  const FITTED_PULL = Object.freeze({ knee: .58, cap: .82 });
  const lateralBound = (id, w, fitted = false) => {
    const b = id === 'cat07' && fitted ? FITTED_PULL : LATERAL[id];
    if (!b || !(w > b.knee)) return w;
    const range = b.cap - b.knee;
    return b.knee + range * (1 - Math.exp(-(w - b.knee) / range));
  };
  const swap = s => s.endsWith('Left') ? s.slice(0, -4) + 'Right' : s.endsWith('Right') ? s.slice(0, -5) + 'Left' : s;
  const finite = (values, n) => values?.length === n && values.every(Number.isFinite);
  let current = null;

  // Babylon represents a skinned node with several material primitives
  // twice. One transform keeps its glTF hierarchy and the other carries the
  // skinned draw meshes. These are not two authored joints or markers.
  function mapRig(asset, B) {
    const nodes = new Map(), paired = new Set();
    for (const n of asset.transformNodes) {
      if (!n.rotationQuaternion) n.rotationQuaternion = B.Quaternion.FromEulerAngles(n.rotation.x, n.rotation.y, n.rotation.z);
      const old = nodes.get(n.name);
      if (!old) { nodes.set(n.name, n); continue; }
      const carrier = x => x.getChildMeshes(true).some(m => m.skeleton && m.name.startsWith(n.name + '_primitive'));
      if (!/^M_/.test(n.name) || paired.has(n.name) || carrier(n) === carrier(old))
        throw Error('Duplicate rig node ' + n.name);
      paired.add(n.name);
      if (carrier(n)) nodes.set(n.name, n);
    }
    return name => nodes.get(name) || null;
  }

  // Fallback for older WebGL implementations that can only feed a handful
  // of morph attributes. Keep the exact original target objects bound to
  // Faceit and fitted.js. Blend their absolute local-space positions and
  // normals before Babylon applies the skeleton. Never truncate to 8 keys.
  function cpuBlend(mesh, manager, B) {
    const targets = Array.from({length:manager.numTargets}, (_, i) => manager.getTarget(i));
    const last = new Float32Array(targets.length).fill(NaN);
    if (mesh.geometry?.meshes?.length > 1) mesh.makeGeometryUnique();
    const channels = [];
    for (const [kind, method, stride] of [[B.VertexBuffer.PositionKind,'getPositions',3],
       [B.VertexBuffer.NormalKind,'getNormals',3],[B.VertexBuffer.TangentKind,'getTangents',4]]) {
      const src = mesh.getVerticesData(kind);
      if (!src) continue;
      const base = new Float32Array(src), work = new Float32Array(base.length);
      const input = targets.map(t => t[method]?.());
      if (kind === B.VertexBuffer.PositionKind && input.some(v => v?.length !== base.length))
        throw Error('Missing morph positions on ' + mesh.name);
      if (!input.some(v => v && (v.length === base.length || stride === 4 && v.length === base.length / 4 * 3))) continue;
      channels.push({kind, stride, base, work, input});
    }
    if (!channels.length) throw Error('No morph buffers on ' + mesh.name);
    mesh.morphTargetManager = null;
    for (const c of channels) mesh.setVerticesData(c.kind, c.base.slice(), true, c.stride);
    return () => {
      let changed = false;
      for (let k = 0; k < targets.length; k++) {
        const x = Math.fround(targets[k].influence);
        if (last[k] !== x) { changed = true; last[k] = x; }
      }
      if (!changed) return;
      for (const {kind, stride, base, work, input} of channels) {
        work.set(base);
        for (let k = 0; k < targets.length; k++) {
          const x = last[k], data = input[k];
          if (!x || !data) continue;
          if (data.length === base.length) {
            for (let j = 0; j < work.length; j++) work[j] += x * (data[j] - base[j]);
          } else if (stride === 4 && data.length === base.length / 4 * 3) {
            for (let j = 0, a = 0; j < work.length; j += 4, a += 3)
              for (let t = 0; t < 3; t++) work[j+t] += x * (data[a+t] - base[j+t]);
          }
        }
        // Babylon's software skinning keeps a separate bind-space copy. If
        // bone textures were unavailable too, feed that source each frame.
        if (mesh.skeleton && mesh.computeBonesUsingShaders === false && kind === B.VertexBuffer.PositionKind)
          mesh.setPositionsForCPUSkinning().set(work);
        else if (mesh.skeleton && mesh.computeBonesUsingShaders === false && kind === B.VertexBuffer.NormalKind)
          mesh.setNormalsForCPUSkinning().set(work);
        else mesh.updateVerticesData(kind, work, false);
      }
    };
  }
  // The authored tongueOut projects straight forward. Wrap only the
  // already exposed tip over the lower lip for the optional stage cue.
  // Build one additive correction in bind space, before GPU/CPU binding.
  // Nothing is written to the asset or the 52-channel input stream.
  function fittedTip(id,mesh,mm,B) {
    if(mesh.name!=='M_Tongue'||mm.numTargets!==5||mesh.getTotalVertices()!==352)return null;
    const jaw=mm.getTarget(0),out=mm.getTarget(4);
    if(jaw.name!=='jawOpen'||out.name!=='tongueOut')return null;
    const p=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const n=mesh.getVerticesData(B.VertexBuffer.NormalKind);
    const pj=jaw.getPositions(),po=out.getPositions(),nj=jaw.getNormals(),no=out.getNormals();
    if(!p||[n,pj,po,nj,no].some(x=>x?.length!==p.length))return null;
    const dp=new Float32Array(p),dn=new Float32Array(n);
    const cat=id==='cat07',edge=cat ? .1635 : .1105,pivot=cat?1.6155:1.6076;
    const k=cat?117:108,radius=.0175;
    let count=0;
    for(let i=0;i<p.length;i+=3) {
      const z=po[i+2]+.70*(pj[i+2]-p[i+2]);
      if(z<=edge)continue;
      const y=po[i+1]+.70*(pj[i+1]-p[i+1]),d=radius+y-pivot;
      const turn=k*(z-edge),s=Math.sin(turn),c=Math.cos(turn);
      if(!(d>.006&&turn<1.65))return null;
      dp[i+1]+=d*(c-1);dp[i+2]+=edge+d*s-z;
      // Rotate the normal with the new tangent, allowing for the
      // difference in arc length between the two sides of the bend.
      const u=no[i]+.70*(nj[i]-n[i]),v=no[i+1]+.70*(nj[i+1]-n[i+1]);
      const w=no[i+2]+.70*(nj[i+2]-n[i+2]),a=w/(k*d);
      const g=Math.hypot(u,v,w)/Math.max(1e-6,Math.hypot(u,v,a));
      dn[i]+=u*(g-1);dn[i+1]+=g*(c*v-s*a)-v;dn[i+2]+=g*(s*v+c*a)-w;
      count++;
    }
    if(!count)return null;
    const curl=new B.MorphTarget('RV_ExposedTip',0,mesh.getScene());
    curl.setPositions(dp);curl.setNormals(dn);mm.addTarget(curl);
    return curl;
  }
  // At broadcast size 15's original sub-millimetre lip edge all but
  // vanished against the skin. Taper the existing inner-crease colour over
  // the outer lip, following its own skinned vertices as the mouth moves.
  function shadeLipEdge(m,B){
    if(m.getTotalVertices()!==784)return;
    const kind=B.VertexBuffer.ColorKind,rgb=m.getVerticesData(kind),stride=rgb?.length/784;
    if(stride!==3&&stride!==4)return;
    const lower=m.name==='M_LipLower',color=new Float32Array(rgb);
    for(let i=0;i<784;i++){
      const lane=i%16,j=i*stride;
      if(lane<2||lane>9)continue;
      const edge=unit((lane-2)/(lower?7:6));
      const fade=1-edge*edge*(3-2*edge);
      const arc=Math.abs(Math.floor(i/16)-24)/24;
      const weight=fade*(1-.82*arc*arc)*(lower?.78:1);
      color[j]*=1-.145*weight; color[j+1]*=1-.36*weight; color[j+2]*=1-.24*weight;
    }
    m.setVerticesData(kind,color,false,stride);
  }
  // Painted ambient occlusion on the enamel. Taper into the mouth at
  // the sides and the roots so a wide grin still reads under stage lights.
  function shadeTeeth(m,B,cat){
    if(m.getTotalVertices()!==1760)return;
    const key=B.VertexBuffer.ColorKind,rgba=m.getVerticesData(key);
    const p=m.getVerticesData(B.VertexBuffer.PositionKind),stride=rgba?.length/1760;
    if((stride!==3&&stride!==4)||p?.length!==5280)return;
    const upper=m.name==='M_TeethUpper',colour=new Float32Array(rgba);
    for(let i=0,j=0;i<p.length;i+=3,j+=stride){
      const x=Math.abs(p[i]-(cat?0:.00115)),y=Math.abs(p[i+1]-(cat?1.622:1.614));
      const wall=unit((x-.005)/.017),root=unit((y-.0027)/.006);
      const light=(upper?.85:.64)*(1-.48*wall*wall)*(1-.38*root*root);
      colour[j]*=light;colour[j+1]*=light;colour[j+2]*=light;
    }
    // The enamel is one evenly lit strip. In a smile it reads as a white
    // bar on a phone. Darken only the front vertices that sit behind
    // their neighbours: the lines between the teeth and the far molars.
    const n=m.getVerticesData(B.VertexBuffer.NormalKind);
    if(n?.length===5280){
      // Adjacent teeth occupy a narrow band. Walk a sorted band of
      // front-facing vertices, keeping the sculpture and radius test intact.
      const front=[];
      for(let i=0;i<5280;i+=3)if(n[i+2]>=.15&&Number.isFinite(p[i]))front.push(i);
      front.sort((i,j)=>p[i]-p[j]);
      let lo=0,hi=0;
      for(const i of front){
        const x=p[i],y=p[i+1],z=p[i+2];
        while(lo<front.length&&x-p[front[lo]]>=.0024)lo++;
        while(hi<front.length&&p[front[hi]]-x<.0024)hi++;
        let sum=0,k=0;
        for(let q=lo;q<hi;q++){
          const j=front[q];
          if(i===j||Math.abs(p[j+1]-y)>.0012||Math.abs(p[j+2]-z)>=.0024)continue;
          const d=Math.hypot(p[j]-x,p[j+2]-z);
          if(d<.0024&&d>1e-6){sum+=p[j+2];k++}
        }
        if(k<3)continue;
        const g=unit((sum/k-z-.0001)/.0003),c=i/3*stride,f=1-.5*g*g*(3-2*g);
        colour[c]*=f;colour[c+1]*=f;colour[c+2]*=f;
      }
    }
    m.setVerticesData(key,colour,false,stride);
  }
  // The neutral iris of each host was sculpted in near focus. At the
  // distance of the show camera that gives a persistent inward stare.
  // Rebase both irises together, following the curvature of the authored
  // eye. Keep left/right travel balanced and preserve blink depth.
  function fitEyeFocus(hero,B){
    const kind=B.VertexBuffer.PositionKind,pending=[];
    for(const side of ['Left','Right']){
      const m=hero.meshes.find(o=>/^M_Eye[._]/.test(o.name)&&
        o.morphTargetManager?.getTarget(0)?.name==='eyeBlink'+side);
      const mm=m?.morphTargetManager;
      if(mm?.numTargets!==5||m.getTotalVertices()!==2260)return;
      const base=m.getVerticesData(kind),keys=Array.from({length:5},(_,i)=>mm.getTarget(i));
      const out=keys.find(k=>k.name==='eyeLookOut'+side)?.getPositions();
      if(base?.length!==6780||keys.some(k=>k.getPositions()?.length!==6780)||!out)return;
      const focus=hero.id==='cat07'?.26:.36;
      const shift=(points,inward=false)=>{
        const p=new Float32Array(points);
        for(let i=0;i<p.length;i++){
          // A matching fraction of both horizontal throws remains. The
          // outer limit and the stationary eyelid shell remain unchanged.
          p[i]+=focus*(out[i]-(inward?points[i]:base[i]));
        }
        return p;
      };
      const follow=keys.filter(k=>k.name!=='eyeLookOut'+side);
      pending.push({m,mm,base:shift(base),follow:follow.map(k=>[
        k,shift(k.getPositions(),k.name==='eyeLookIn'+side)
      ])});
    }
    for(const {m,mm,base,follow} of pending){
      m.setVerticesData(kind,base,false,3);
      for(const [key,next] of follow)key.setPositions(next);
      mm.synchronize?.();
    }
  }
  // Both fitted hosts have a static gum strip almost flush with the
  // upper incisors. Recess the tissue behind the arch, extend just the
  // buried roots to meet it and leave the biting edge and lip rig alone.
  function fitUpperArch(hero,B){
    const g=hero.meshes.find(m=>m.name==='M_GumsUpper');
    const t=hero.meshes.find(m=>m.name==='M_TeethUpper');
    if(!g||!t||g.morphTargetManager?.numTargets||t.morphTargetManager?.numTargets||
       g.getTotalVertices()!==768||t.getTotalVertices()!==1760)return;
    const kind=B.VertexBuffer.PositionKind,p=g.getVerticesData(kind),q=t.getVerticesData(kind);
    if(p?.length!==2304||q?.length!==5280)return;
    const fit=new Float32Array(p),teeth=new Float32Array(q);
    const centre=hero.id==='cat07'?1.622:1.614;
    for(let i=0;i<p.length;i+=3){
      fit[i+1]+=.0056;
      fit[i+2]-=.0009;
    }
    const key=B.VertexBuffer.NormalKind,n=t.getVerticesData(key);
    const normals=n?.length===q.length?new Float32Array(n):null;
    for(let i=1;i<q.length;i+=3){
      const u=unit((q[i]-centre-.0049)/.00355);
      teeth[i]+=.0031*u*u*(3-2*u)+(hero.id==='cat07'?.00022:.00050);
      if(normals&&u>0&&u<1){
        // Inverse transpose of the vertical taper, preserving the
        // sculptor's softened enamel normals at the original seam.
        const x=n[i-1],y=n[i]/(1+.0031/.00355*6*u*(1-u)),z=n[i+1];
        const length=Math.hypot(x,y,z)||1;
        normals[i-1]=x/length;normals[i]=y/length;normals[i+1]=z/length;
      }
    }
    g.setVerticesData(kind,fit,false,3);t.setVerticesData(kind,teeth,false,3);
    if(normals)t.setVerticesData(key,normals,false,3);
  }
  // Both contours in the fitted models were sculpted as solo poses.
  // Summing a pucker with a funnel doubled the depth, pinched the
  // aperture and revealed the incisor roots when looking down. Refit the
  // actual deltas in bind space once. The tongue, eyelids, head movement
  // and the raw controller values are independent of these corrections.
  function fitSpeechShapes(hero,B){
    const cat=hero.id==='cat07';
    const expected={M_Head:cat?3677:4801,M_Muzzle:cat?202:201,
      M_LipUpper:784,M_LipLower:784,M_MouthCavity:1248};
    const targets=['mouthPucker','mouthFunnel','mouthStretchLeft','mouthStretchRight'];
    const pending=[],managers=new Set(),rounders=[];
    // Preserve the artist's crease normals by carrying only the change
    // between the two surface normals across the shared lip seams.
    function carryNormals(from,next,idx,authored){
      if(authored?.length!==next.length)return null;
      const normals=new Float32Array(authored);
      if(!B.VertexData?.ComputeNormals)return normals;
      const old=new Float32Array(next.length),fresh=new Float32Array(next.length);
      B.VertexData.ComputeNormals(from,idx,old);
      B.VertexData.ComputeNormals(next,idx,fresh);
      for(let i=0;i<next.length;i+=3){
        const dot=old[i]*authored[i]+old[i+1]*authored[i+1]+old[i+2]*authored[i+2];
        const sign=dot<0?-1:1;
        const x=authored[i]+sign*(fresh[i]-old[i]);
        const y=authored[i+1]+sign*(fresh[i+1]-old[i+1]);
        const z=authored[i+2]+sign*(fresh[i+2]-old[i+2]);
        const length=Math.hypot(x,y,z)||1;
        normals[i]=x/length;normals[i+1]=y/length;normals[i+2]=z/length;
      }
      return normals;
    }
    for(const [name,count] of Object.entries(expected)){
      const m=hero.meshes.find(o=>o.name===name),mm=m?.morphTargetManager;
      if(!mm||m.getTotalVertices()!==count)return;
      const base=m.getVerticesData(B.VertexBuffer.PositionKind),idx=m.getIndices();
      if(base?.length!==count*3||!idx?.length)return;
      for(const n of targets){
        let key=null;
        for(let j=0;j<mm.numTargets;j++)if(mm.getTarget(j).name===n){key=mm.getTarget(j);break}
        const from=key?.getPositions();
        if(from?.length!==base.length)return;
        const next=new Float32Array(from);
        const wide=n.startsWith('mouthStretch');
        for(let i=0;i<next.length;i+=3){
          const x=from[i]-base[i],y=from[i+1]-base[i+1],z=from[i+2]-base[i+2];
          next[i]=base[i]+x*(wide?.78:.43);
          if(wide)continue;
          // The upper and lower edges share this shift. The centre seam
          // remains closed in a pucker and continues to open on a vowel.
          // A funnel closes in from both corners. The authored pose left
          // almost the entire width of the lips open like a horizontal slit.
          // Use the same taper on the upper rim, lower rim and cavity.
          const lateral=Math.abs(base[i]-(cat?0:.0012))/(cat?.0179:.02335);
          const u=unit((lateral-.16)/.65),edge=u*u*(3-2*u);
          const rim=n==='mouthFunnel'&&lateral<=1.02 ? edge*(y>0 ? .81 : 2.62)*y : 0;
          next[i+1]=base[i+1]+y-(cat?.28:.31)*z-.51*Math.max(0,y)-rim;
          next[i+2]=base[i+2]+z*.40;
        }
        const authored=key.getNormals?.();
        const normals=carryNormals(from,next,idx,authored);
        pending.push({key,next,normals});managers.add(mm);
        if(n==='mouthFunnel'&&B.MorphTarget){
          // Sounding OO contracts the mouth itself and draws the pucker
          // forward. It must never shut the center or spread cheek skin
          // when holding a smile, a seal or a neutral expression.
          const positions=new Float32Array(base);
          for(let j=0;j<base.length;j+=3){
            const x=from[j]-base[j],y=from[j+1]-base[j+1],z=from[j+2]-base[j+2];
            const lateral=Math.abs(base[j]-(cat?0:.0012))/(cat ? .0179 : .02335);
            const u=unit((lateral-.29)/.45);
            positions[j]+=x*(cat ? .54 : .66);
            positions[j+1]-=(y>0 ? .145 : .34)*y*u*u*(3-2*u)-.083*z;
            positions[j+2]+=.132*z;
          }
          const normal=carryNormals(base,positions,idx,m.getVerticesData(B.VertexBuffer.NormalKind));
          if(authored&&!normal)return;
          rounders.push({mm,m,positions,normal});
        }
      }
    }
    for(const {key,next,normals} of pending){
      key.setPositions(next);if(normals)key.setNormals(normals);
    }
    hero.ooRim=rounders.map(({mm,m,positions,normal})=>{
      const round=new B.MorphTarget('RV_ContourOO',0,m.getScene());
      round.setPositions(positions);if(normal)round.setNormals(normal);
      mm.addTarget(round);
      return round;
    });
    for(const mm of managers)mm.synchronize?.();
  }
  // The soft skin patch around the mouth carries a few authored shape
  // normals that point into the face on one side only (the right frown
  // and the left smile). They shade as a dark crease beside the mouth.
  // A shape with a normal turned by more than 35 degrees, and clearly
  // further than its mirror twin turns in the paired shape, is damaged:
  // there, each normal that out-turns its twin takes the mirrored turn.
  function fitMuzzleNormals(hero,B){
    const m=hero.meshes.find(o=>o.name==='M_Muzzle'),mm=m?.morphTargetManager;
    const n=m?.getVerticesData(B.VertexBuffer.NormalKind);
    const p=m?.getVerticesData(B.VertexBuffer.PositionKind);
    if(!mm||!n||!p||n.length!==p.length||n.length!==3*(hero.id==='cat07'?202:201))return;
    const cx=hero.id==='cat07'?0:.0012,twin=new Int32Array(n.length/3).fill(-1);
    for(let i=0;i<p.length;i+=3){
      let best=.0015;
      for(let j=0;j<p.length;j+=3){
        const d=Math.hypot(p[j]+p[i]-2*cx,p[j+1]-p[i+1],p[j+2]-p[i+2]);
        if(d<best){best=d;twin[i/3]=j;}
      }
    }
    const keys=new Map();
    for(let k=0;k<mm.numTargets;k++){
      const key=mm.getTarget(k),a=key.getNormals?.();
      if(a?.length===n.length)keys.set(key.name,{key,a});
    }
    const turn=(a,i)=>Math.hypot(a[i]-n[i],a[i+1]-n[i+1],a[i+2]-n[i+2]);
    let mended=false;
    for(const [name,{key,a}] of keys){
      const other=swap(name)===name ? null : keys.get(swap(name))?.a;
      if(!other)continue;
      let next=null,damaged=false;
      for(let i=0;i<n.length&&!damaged;i+=3){
        const j=twin[i/3],own=turn(a,i);
        damaged=j>=0&&own>.6&&own>turn(other,j)+.2;
      }
      for(let i=0;damaged&&i<n.length;i+=3){
        const j=twin[i/3];
        if(j<0||turn(a,i)<=turn(other,j)+.2)continue;
        next||=new Float32Array(a);
        next[i]=n[i]-(other[j]-n[j]);
        next[i+1]=n[i+1]+other[j+1]-n[j+1];
        next[i+2]=n[i+2]+other[j+2]-n[j+2];
      }
      if(next){key.setNormals(next);mended=true;}
    }
    if(mended)mm.synchronize?.();
  }
  // At load time reconcile shading along exact skin joins for speech.
  // Keep deliberate sharp edges, positions and texture seams intact.
  function fitSpeechBoundaryNormals(hero,B) {
    const cat=hero.id==='cat07';
    if(!cat && hero.id!=='hatter15')return;
    const parts=[],expected={M_Head:cat?3677:4801,M_Muzzle:cat?202:201,M_LipUpper:784,M_LipLower:784};
    for(const [name,count] of Object.entries(expected)){
      const m=hero.meshes.find(o=>o.name===name),mm=m?.morphTargetManager;
      if(!mm?.numTargets||m.getTotalVertices()!==count)return;
      const p=m.getVerticesData(B.VertexBuffer.PositionKind),n=m.getVerticesData(B.VertexBuffer.NormalKind);
      if(p?.length!==count*3||n?.length!==p.length)return;
      const targets=new Map();
      for(let i=0;i<mm.numTargets;i++){
        const key=mm.getTarget(i);
        if(!/^(?:jawOpen|mouth[A-Z]\w*|RV_ContourOO)$/.test(key.name))continue;
        const pos=key.getPositions(),norm=key.getNormals?.();
        if(pos?.length===p.length&&norm?.length===n.length)targets.set(key.name,{key,pos,norm});
      }
      parts.push({p,n,mm,targets});
    }
    // Quantise only for pairing, never for positions. Ignore ambiguous joins
    // (e.g. upper/lower lip meeting each other or duplicated UV vertices).
    const pairs=new Map();
    for(const part of parts){
      const {p}=part;
      for(let i=0;i<p.length;i+=3){
        const key=Math.round(p[i]*1e6)+','+Math.round(p[i+1]*1e6)+','+Math.round(p[i+2]*1e6);
        const hits=pairs.get(key)||[];
        hits.push({part,i});pairs.set(key,hits);
      }
    }
    const delta=(p,i,q,j)=>Math.hypot(p[i]-q[j],p[i+1]-q[j+1],p[i+2]-q[j+2]);
    for(const hits of pairs.values()){
      if(hits.length!==2)continue;
      const [{part:a,i},{part:b,i:j}]=hits;
      if(a===b||a!==parts[1]&&b!==parts[1]||delta(a.n,i,b.n,j)>.008)continue;
      for(const [name,u] of a.targets){
        const v=b.targets.get(name);
        if(!v||delta(u.pos,i,v.pos,j)>.00012)continue;
        // Keep intentional sharp turns and separating surfaces unchanged.
        const d=delta(u.norm,i,v.norm,j);
        if(!(d>.001&&d<.26)||delta(u.norm,i,a.n,i)>.84||delta(v.norm,j,b.n,j)>.84)continue;
        const x=u.norm[i]+v.norm[j],y=u.norm[i+1]+v.norm[j+1],z=u.norm[i+2]+v.norm[j+2];
        const len=Math.hypot(x,y,z);
        if(!(len>1.9))continue;
        const normal=[x/len,y/len,z/len];
        (u.next??=new Float32Array(u.norm)).set(normal,i);
        (v.next??=new Float32Array(v.norm)).set(normal,j);
      }
    }
    for(const part of parts){
      let changed=false;
      for(const t of part.targets.values())if(t.next){t.key.setNormals(t.next);changed=true;}
      if(changed)part.mm.synchronize?.();
    }
  }

  // Fit 07's side teeth once, before the first draw. Lower molars can
  // cross the cheek on open vowels. On a strong closed sideways smile
  // the edges of the upper teeth can also cross the lip. Keep central
  // incisors unchanged, with the same recess on each relative jaw key.
  function fitLowerArch(hero,B){
    if(hero.id!=='cat07'||hero.sideArchesFitted)return;
    const {PositionKind:pk,NormalKind:nk}=B.VertexBuffer;
    const parts=[];
    for(const [name,count,lower] of [
      ['M_TeethLower',1760,true],['M_GumsLower',768,true],
      ['M_TeethUpper',1760,false],['M_GumsUpper',768,false]
    ]){
      const m=hero.meshes.find(mesh=>mesh.name===name),mm=m?.morphTargetManager;
      if(!m||m.getTotalVertices()!==count||(mm?.numTargets||0)!==(lower?4:0))return;
      const base=m.getVerticesData(pk),normals=m.getVerticesData(nk);
      if(base?.length!==3*count||normals?.length!==base.length)return;
      const keys=lower?Array.from({length:4},(_,i)=>mm.getTarget(i)):[];
      if(keys.some(k=>!k.name.startsWith('jaw')||k.getPositions()?.length!==base.length))return;
      const depth=lower ? .00165 : .0012;
      const inset=(points,normal)=>{
        if(!points||points.length!==base.length)return null;
        const p=new Float32Array(points);
        for(let i=0;i<p.length;i+=3){
          const x=Math.abs(base[i]),a=unit((x-(lower ? .007 : .006))/.009);
          // Keep the original three-quarter lower fit in addition to the
          // new taper. Use bind x for every key to preserve jaw slides.
          const b=lower?unit((x-.0115)/.007):0;
          if(!normal){
            p[i+2]-=depth*a*a*(3-2*a)+.00048*b*b*(3-2*b);
          }else{
            // Inverse transpose for the local z shear.
            const slope=depth/.009*6*a*(1-a)+.00048/.007*6*b*(1-b);
            if(!slope)continue;
            const nx=p[i]+Math.sign(base[i])*slope*p[i+2];
            const len=Math.hypot(nx,p[i+1],p[i+2])||1;
            p[i]=nx/len;p[i+1]/=len;p[i+2]/=len;
          }
        }
        return p;
      };
      parts.push({m,mm,base:inset(base,false),normals:inset(normals,true),
        moves:keys.map(key=>[key,inset(key.getPositions(),false),inset(key.getNormals?.(),true)])});
    }
    for(const {m,mm,base,normals,moves} of parts){
      m.setVerticesData(pk,base,false,3);m.setVerticesData(nk,normals,false,3);
      for(const [key,next,norm] of moves){key.setPositions(next);if(norm)key.setNormals(norm);}
      mm?.synchronize?.();
    }
    hero.sideArchesFitted=true;
  }
  // Linear skinning contracts the wrist perpendicular to the relative
  // forearm/hand axis by sqrt(1 - 4*wF*wH*sin²(theta/2)). Correct only
  // the authored blend strip, leaving the palm, fingers and all bones alone.
  function wristVolume(hero, B) {
    const counts = hero?.id === 'cat07' ? [3973,3335,1982,2158]
      : hero?.id === 'hatter15' ? [582,3755,567,3778] : null;
    if (!counts || !hero.meshes || !hero.skeleton || !B?.VertexBuffer) return null;
    const K=B.VertexBuffer, pk=K.PositionKind, patches=[];
    let wardrobe=null;
    try {
      for (const side of ['L','R']) {
        const hand=hero.node(side==='L'?'LeftHand':'RightHand'), fore=hand?.parent;
        if (!hand?.rotationQuaternion || !fore || fore.name!==(side==='L'?'LeftForeArm':'RightForeArm')) return null;
        const bone=n=>hero.skeleton.bones.find(b=>b.name===n.name);
        const hb=bone(hand), fb=bone(fore), hi=hb.getIndex(), fi=fb.getIndex();
        if (!(hi>=0&&fi>=0&&hi!==fi)) return null;
        const h0=hb.getAbsoluteInverseBindMatrix().clone().invert(), f0=fb.getAbsoluteInverseBindMatrix().clone().invert();
        const center=h0.getTranslation(), F=new B.Quaternion(), H=new B.Quaternion();
        if (!f0.decompose(null,F)||!h0.decompose(null,H)) return null;
        const inv=H.conjugate(), temp=new B.Quaternion(), q=new B.Quaternion();
        for (const part of ['Arm','Hand']) {
          const m=hero.meshes.find(o=>o.name==='M_'+part+'.'+side), count=counts[patches.length];
          if (m?.getTotalVertices()!==count || m.skeleton!==hero.skeleton || m.geometry?.meshes?.length>1) return null;
          const mm=m.morphTargetManager;
          if (part==='Arm' && hero.id==='cat07') {
            // Do not compete with CPU morph fallback or a revised export.
            if (mm?.numTargets!==3 || mm.getTarget(0)?.name!=='RV_Gift20') return null;
            if (!wardrobe) wardrobe=[];
            for (let i=0;i<3;i++) wardrobe.push(mm.getTarget(i));
          } else if (mm?.numTargets) return null;
          const j=m.getVerticesData(K.MatricesIndicesKind), w=m.getVerticesData(K.MatricesWeightsKind);
          const base=new Float32Array(m.getVerticesData(pk)), out=base.slice(), members=[];
          if (j?.length!==4*count || w?.length!==j.length || base.length!==3*count || !base.every(Number.isFinite)) return null;
          for (let i=0;i<count;i++) {
            let h=0,f=0;
            for(let k=4*i;k<4*i+4;k++){ if(j[k]===hi)h+=w[k]; if(j[k]===fi)f+=w[k]; }
            if (!(f*h>=.0001 && f+h<1.001)) continue;
            const a=i*3,x=base[a]-center.x,y=base[a+1]-center.y,z=base[a+2]-center.z;
            const atten=unit((.043-Math.hypot(x,y,z))/.012);
            if (atten>0) members.push({a,x,y,z,atten,ratio:4*f*h});
          }
          if (members.length<20) return null;
          let active=false;
          patches.push({m,out,apply(amount) {
            const rot=hand.rotationQuaternion;
            if (rot) {F.multiplyToRef(rot,temp); temp.multiplyToRef(inv,q); q.normalize();}
            const s=rot?q.x*q.x+q.y*q.y+q.z*q.z:0;
            // Fade at severe bends to avoid a bulge below the palm.
            const u=unit((s-.57)/.30);
            const scale=s>.001 && s<.87 ? amount*.98*(1-u*u*(3-2*u)) : 0;
            if (!scale&&!active) return;
            active=!!scale;
            if (!scale) out.set(base);
            else for(let k=0;k<members.length;k++){
              const {a,x,y,z,ratio,atten}=members[k];
              const proj=(x*q.x+y*q.y+z*q.z)/s;
              const gain=atten*Math.min(.55,scale*(1/Math.sqrt(Math.max(.10,1-s*ratio))-1));
              out[a]=base[a]+gain*(x-proj*q.x);
              out[a+1]=base[a+1]+gain*(y-proj*q.y);
              out[a+2]=base[a+2]+gain*(z-proj*q.z);
            }
            m.updateVerticesData(pk,out);
          }});
        }
      }
      for (const p of patches) p.m.setVerticesData(pk,p.out,true,3);
    } catch {return null;}
    return function fitWrists(){
      if (!hero.presented) return;
      let amount=1;
      if (wardrobe) for(let i=0;i<wardrobe.length;i++) amount-=Math.abs(wardrobe[i].influence);
      amount=unit(amount);
      for(let i=0;i<patches.length;i++) patches[i].apply(amount);
    };
  }

  function bindMorphs(hero, B) {
    const fallback = [], prepared = new Set();
    for (const mesh of hero.meshes) {
      const mm = mesh.morphTargetManager;
      if (!mm?.numTargets) continue;
      if(mesh.name==='M_Tongue'){
        hero.tipCurl=fittedTip(hero.id,mesh,mm,B);
        if(hero.tipCurl){
          // The authored tongue rises above the lower incisors as soon as
          // the jaw drops. Follow the lower arch on ordinary vowels only.
          // A measured protrusion or explicit cue releases this correction.
          const p=new Float32Array(mesh.getVerticesData(B.VertexBuffer.PositionKind));
          for(let k=1;k<p.length;k+=3)p[k]-=.0083;
          const rest=new B.MorphTarget('RV_TongueSeat',0,mesh.getScene());
          rest.setPositions(p);rest.setNormals(mesh.getVerticesData(B.VertexBuffer.NormalKind).slice());
          mm.addTarget(rest);hero.tongueSeat=rest;
        }
      }
      // Texture path runs a single shader variant for this primitive. The
      // shader still stops at the actual number of nonzero targets per frame.
      const caps = mesh.getEngine().getCaps();
      const samplers = mesh.skeleton?.isUsingTextureForMatrices ? 2 : 1;
      if (mm.isUsingTextureForTargets && caps.maxVertexTextureImageUnits >= samplers) {
        if (!prepared.has(mm)) {
          mm.numMaxInfluencers = mm.numTargets;
          mm.optimizeInfluencers = true;
          prepared.add(mm);
        }
        if (mm.isUsingTextureForTargets && mm.numMaxInfluencers >= mm.numTargets) continue;
      }
      fallback.push(cpuBlend(mesh, mm, B));
    }
    hero.cpuMorphs = fallback;
  }

  // Small local reflection studio. Soft panels sit across cube seams in
  // direction space. Their white strips and warm edge separate the brass,
  // rose silver, enamel and black acetate without a room visible behind OBS.
  function reflectionStudio(scene, B, cat) {
    const size = 32, faces = [];
    for (let f = 0; f < 6; f++) {
      const data = new Uint8Array(size * size * 4);
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const u = (2*i+1)/size-1, v = (2*j+1)/size-1, d = 1 / Math.hypot(1,u,v);
        const x = [1,-1,u,u,u,-u][f]*d, y = [-v,-v,1,-1,-v,-v][f]*d, z = [-u,u,v,-v,1,-1][f]*d;
        const panel = (a,b,c,e) => Math.exp(-Math.pow(a/c,4) - Math.pow(b/e,4));
        const key = z > 0 ? panel(x-.41,y-.32,.24,.41) : 0;
        const strip = z > 0 ? panel(x+.62,y-.15,.092,.53) : 0;
        const back = z < 0 ? panel(x+.5,y-.21,.27,.51) : 0;
        const edge = y > 0 ? panel(x,z+.26,.56,.21) : 0;
        const base = .018 + .073 * Math.max(0,y) + .045 * Math.exp(-90*(y+.26)*(y+.26));
        const rgb = [base+key+.66*strip+.94*back+.66*edge,
          base+.92*key+.82*strip+(cat ? .29 : .55)*back+.72*edge,
          base+.85*key+strip+(cat ? .54 : .22)*back+.83*edge];
        const k=(j*size+i)*4;
        for(let c=0;c<3;c++) data[k+c]=Math.round(unit(rgb[c])*255);
        data[k+3]=255;
      }
      faces.push(data);
    }
    const cube = new B.RawCubeTexture(scene,faces,size,B.Constants.TEXTUREFORMAT_RGBA,
      B.Constants.TEXTURETYPE_UNSIGNED_BYTE,true,false,B.Texture.TRILINEAR_SAMPLINGMODE);
    cube.name = 'RV indoor panels'; cube.gammaSpace = false; cube.coordinatesMode = B.Texture.CUBIC_MODE;
    // Low diffuse bounce supplied analytically, avoiding a GPU readback.
    const ambient = new B.SphericalPolynomial();
    for (const v of [ambient.xx,ambient.yy,ambient.zz]) v.set(.052,.045,.053);
    cube.sphericalPolynomial = ambient;
    return cube;
  }

  // The light under a jaw is broader than the fine shadows cast by
  // glasses. Tint just the fitted throat in bind space once, before its
  // first draw. The falloff travels with the skinned collar. No extra
  // shadow render or per-frame material writes, even on the CPU path.
  function shadeThroat(mesh, B, cat) {
    const n = mesh.getTotalVertices();
    if (mesh.name !== 'M_Neck' || n !== (cat ? 11182 : 3081) ||
        mesh.material?.name !== (cat ? 'RV07.Skin' : 'RV15.Skin') ||
        mesh.geometry?.meshes?.length > 1) return;
    const key = B.VertexBuffer.ColorKind;
    const rgb = mesh.getVerticesData(key);
    const pos = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const stride = rgb?.length / n;
    if ((stride !== 3 && stride !== 4) || pos?.length !== 3*n) return;
    const edge = (lo, hi, x) => {
      const u = unit((x-lo)/(hi-lo));
      return u*u*(3-2*u);
    };
    const colors = new Float32Array(rgb);
    for (let i=0, j=0; i<pos.length; i+=3, j+=stride) {
      // Millimetres on the original skinned glTF. Return to the exact
      // source colour before the neck meets the separate face material.
      const y = 1000*pos[i+1];
      if (cat ? y <= 1496 || y >= 1573 : y <= 1472 || y >= 1556) continue;
      const x = 1000*pos[i], z = 1000*pos[i+2];
      let shade;
      if (cat) {
        shade = .155*edge(1496,1565,y)*(1-edge(1565,1573,y))*
          edge(29,76,z)*(1-edge(34,69,Math.abs(x)));
        // Match the rising edge of the leather, including the sides.
        // The silver ring hangs clear and is not part of the band.
        const depth = z-44.64, radius = Math.hypot(x,depth);
        const c = depth/Math.max(.001,radius);
        const trim = 1538.56 + 4.96*(1-c*c) + 1.45*(1-c);
        shade += .12*edge(trim-9,trim,y)*(1-edge(trim,trim+4,y))*
          (1-edge(50,62,radius));
      } else {
        shade = .17*edge(1472,1540,y)*(1-edge(1540,1556,y))*
          edge(-9,27,z)*(1-edge(32,55,Math.abs(x-1)));
      }
      const a = Math.min(.22,shade);
      colors[j] *= 1-.94*a; colors[j+1] *= 1-a; colors[j+2] *= 1-.91*a;
    }
    mesh.setVerticesData(key,colors,false,stride);
  }

  function finishMaterials(hero, B, cube) {
    const finished = new Set();
    for (const mesh of hero.meshes) {
      const mat = mesh.material;
      if (!mat) continue;
      const lens = /^M_Lens[._]/.test(mesh.name) || /(?:Lilac|Apricot)Lens/.test(mat.name);
      const eye = /^M_Eye[._]/.test(mesh.name);
      const painted = mesh.isVerticesDataPresent(B.VertexBuffer.ColorKind);
      if (painted) {
        // COLOR_0 carries linear iris, brow, skin and metal swatches. A
        // VEC4 with an all-ones fourth channel still arrives as vertex alpha.
        mesh.useVertexColors = true;
        if (mesh.name === 'M_Neck') shadeThroat(mesh,B,hero.id==='cat07');
        if(hero.id==='hatter15'&&/^M_Lip(Upper|Lower)$/.test(mesh.name))shadeLipEdge(mesh,B);
        if (/^M_Teeth(Upper|Lower)$/.test(mesh.name))shadeTeeth(mesh,B,hero.id==='cat07');
        if (mesh.hasVertexAlpha) {
          const rgba = mesh.getVerticesData(B.VertexBuffer.ColorKind);
          let hasCoverage = false;
          if (rgba?.length === mesh.getTotalVertices()*4)
            for (let k = 3; k < rgba.length; k+=4) if (rgba[k] < .999) { hasCoverage = true; break; }
          if (!hasCoverage) mesh.hasVertexAlpha = false;
        }
      }
      if (lens) mesh.alphaIndex = 4;
      if (finished.has(mat) || !(mat instanceof B.PBRMaterial)) continue;
      finished.add(mat);
      const hair = /^RV(?:07|15)\.hair\b/i.test(mat.name) || /^M_(?:HairCap|BackHair|Fringe|Lock)(?:[._]|$)/.test(mesh.name);
      const skin = /^RV(?:07|15)\.(?:skin|complexion|face|softskin|lip)\b/i.test(mat.name) ||
        /^M_(?:Head|LidUpper|LidLower|Orbit|Muzzle|LipUpper|LipLower)(?:[._]|$)/.test(mesh.name);
      if (hair && mat.anisotropy?.isEnabled) {
        // The authored UVs provide Babylon's derivative basis for the
        // anisotropic sheen even when Blender omits the tangent attribute.
        const canDerive = mesh.isVerticesDataPresent(B.VertexBuffer.UVKind) &&
          (mesh.getEngine().webGLVersion >= 2 || mesh.getEngine().getCaps().standardDerivatives);
        if (!canDerive && !mesh.isVerticesDataPresent(B.VertexBuffer.TangentKind)) mat.anisotropy.isEnabled = false;
      }
      // Preserve the artist's albedo, vertex paint, roughness and metal maps.
      if (cube) mat.reflectionTexture = cube;
      mat.environmentIntensity = lens ? .14 : eye ? .38 : skin ? .26 : hair ? .62 : .95;
      mat.specularIntensity = lens ? .08 : eye ? .28 : skin ? .36 : hair ? .60 : .78;
      if (/^RV(?:07|15)\.Master/.test(mat.name) && mat.bumpTexture) mat.bumpTexture.level = .72;
      if(/^RV(?:07|15)\.enamel$/.test(mat.name)){
        mat.environmentIntensity=.29;
        mat.specularIntensity=.24;
      }
      if (lens) {
        // A single thin double-sided shell. Babylon normally adds the
        // entire specular lobe after transparency, which obscures the iris.
        mat.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
        mat.alpha = hero.id === 'cat07' ? .035 : .032;
        mat.useRadianceOverAlpha = mat.useSpecularOverAlpha = false;
        mat.disableDepthWrite = true; mat.forceDepthWrite = mat.needDepthPrePass = false;
        mat.backFaceCulling = false; mat.twoSidedLighting = true;
      }
    }
  }

  // Restrict every light and caster to this character. The original
  // painted actors and the shared effects keep their existing light rig.
  function portraitLighting(hero, scene, B, legacy) {
    const cat = hero.id === 'cat07', lights = [], colour = (r,g,b) => new B.Color3(r,g,b);
    const h = hero.anchor.crown - hero.anchor.chin;
    let cube = null, shadow = null;
    function dispose() {
      shadow?.dispose(); cube?.dispose();
      for (const lamp of lights) lamp.dispose();
      for (const l of legacy) l.excludedMeshes = l.excludedMeshes.filter(m => !hero.meshes.includes(m));
    }
    try {
      try { cube = reflectionStudio(scene, B, cat); } catch { cube = null; }
      finishMaterials(hero, B, cube);
      for (const l of legacy) l.excludedMeshes = l.excludedMeshes.concat(hero.meshes);
      const lamp = (light, amount, rgb, shine) => {
        lights.push(light); light.setEnabled(false);
        light.includedOnlyMeshes = hero.meshes.slice();
        light.diffuse = rgb; light.specular = rgb.scale(shine); light.intensity = amount;
        return light;
      };
      const dir = (name,x,y,z) => new B.DirectionalLight(hero.id+name,new B.Vector3(x,y,z).normalize(),scene);
      const dome = lamp(new B.HemisphericLight(hero.id+' bounce',new B.Vector3(0,1,.31).normalize(),scene),
        .48,colour(.94,.96,1),0);
      dome.groundColor = colour(.76,.60,.63);
      const key = lamp(dir(' silk',-.51,-.58,-.82),2.04,colour(1,.92,.86),.56);
      const bounce = lamp(dir(' fill',.62,-.05,-.59),.61,colour(.75,.81,1),.31);
      const edge = lamp(dir(' edge',.69,-.39,.5),1.43,
        cat ? colour(1,.33,.54) : colour(1,.57,.31),.64);
      // A compact, face-following shadow map, with only the near occluders.
      // Avoid a second skinned draw of the whole character or wardrobe.
      const cast = hero.meshes.filter(m => /^M_(?:HairCap|Fringe|Lock|Hat|HatBrim|CatEar|RabbitEar)(?:[._]|$)/.test(m.name));
      const engine = scene.getEngine();
      if (cast.length && engine.webGLVersion >= 2 && engine.getCaps().depthTextureExtension) {
        try {
          key.shadowFrustumSize = h*2.25;
          key.shadowMinZ = h*.5; key.shadowMaxZ = h*5;
          shadow = new B.ShadowGenerator(512,key);
          shadow.usePercentageCloserFiltering = true;
          shadow.filteringQuality = B.ShadowGenerator.QUALITY_LOW;
          shadow.bias = .0008; shadow.normalBias = h*.004;
          shadow.setDarkness(.52);
          shadow.getShadowMap().renderList = cast;
          for (const m of hero.meshes)
            m.receiveShadows = /^M_(?:Head|Muzzle|Orbit|LidUpper|LidLower|Neck|LipUpper|LipLower|Glasses|Eye|Brow)(?:[._]|$)/.test(m.name);
        } catch { shadow?.dispose(); shadow = null; }
      }
      const eyes = hero.node('RV_Eyes');
      return {
        dispose,
        enable(on) { for (const light of lights) light.setEnabled(on); },
        tick(pulse,venue) {
          // Let the actual venue colour catch hair, glasses and fabric.
          // The skin key stays neutral and the silhouette follows the
          // slower cues, so no unfiltered spectrum can flash across a face.
          const farm=venue?.id==='willow3d',cool=unit(venue?.cool);
          const local=venue ? (farm?.41:.59) : 0;
          const a=unit(venue?.intensity),peak=unit(venue?.peak);
          const r=1-local*cool*(farm?.36:.85);
          const g0=cat?.33:.57,b0=cat?.54:.31;
          const g=g0+local*((farm?.55+.077*cool:.26+.55*cool)-g0);
          const blue=b0+local*((farm?.19+.77*cool:.086+.91*cool)-b0);
          edge.diffuse.copyFromFloats(r,g,blue);
          edge.specular.copyFromFloats(.64*r,.64*g,.64*blue);
          edge.intensity=1.43+.41*unit(pulse)+local*(.33*a+.47*peak);
          bounce.diffuse.copyFromFloats(.75+local*(.26-.42*cool),.81+local*(.16*cool-.12),1-local*.32*(1-cool));
          bounce.intensity=.61+local*(.085*peak+.031*a);
          if (!shadow) return;
          const p = eyes.computeWorldMatrix(true);
          p.getTranslationToRef(key.position);
          key.position.subtractFromFloatsToRef(key.direction.x*h*2.6,key.direction.y*h*2.6,key.direction.z*h*2.6,key.position);
        }
      };
    } catch (e) { dispose(); throw e; }
  }

  // The marker locations are the artist's, in the loaded idle pose. A tall hat can change
  // framing without making the jaw bigger or moving the target of a viewer reaction.
  function anchors(hero, B) {
    const pt = name => {
      const node = hero.node(name);
      if (!node || !node.isDescendantOf(hero.node('Head'))) throw Error('Missing head marker ' + name);
      node.computeWorldMatrix(true);
      const p = node.getAbsolutePosition().clone();
      if (![p.x, p.y, p.z].every(Number.isFinite)) throw Error('Invalid marker ' + name);
      return p;
    };
    const eye = pt('RV_Eyes'), mouth = pt('RV_Mouth'), crown = pt('RV_Crown').y;
    const chin = pt('RV_Chin').y, top = pt('RV_Top').y, height = crown - chin;
    if (!(top >= crown && crown > eye.y && eye.y > mouth.y && mouth.y > chin && height > 0.08 && height < 0.65))
      throw Error('Check face markers and metre scale');
    const fraction = Math.min(0.30, 0.30 * height / (top - eye.y));
    hero.anchor = { x: eye.x, y: eye.y, eye: eye.y, z: eye.z, chin, crown, top, mouth, measured: true, fraction };
    hero.box = { x0: -eye.x - height * 0.39, x1: -eye.x + height * 0.39, y0: chin, y1: crown };
    hero.restEyeBasis=hero.node('RV_Eyes').computeWorldMatrix(true).clone();
    const inverse = hero.node('Head').computeWorldMatrix(true).clone().invert();
    hero.faceLocal = B.Vector3.TransformCoordinates(eye, inverse);
    hero.mouthLocal = B.Vector3.TransformCoordinates(mouth, inverse);
    // Gifts3D adds its own measured clearance in front of the skull.
    hero.giftLocal = B.Vector3.TransformCoordinates(new B.Vector3(eye.x,eye.y,hero.node('Head').getAbsolutePosition().z),inverse);
  }

  // A board pose owns the expression. Keep measured articulation and real
  // blinks under it, including under Neutral. Only Shout takes over the jaw.
  function expression(name, b, i, articulation, gaze, w = 1) {
    const blinkL = b[i.eyeBlinkLeft], blinkR = b[i.eyeBlinkRight];
    for (let k=0; k<b.length; k++) if (!gaze[k]&&(!articulation[k] || name==='shout')) b[k]=0;
    b[i.eyeBlinkLeft] = blinkL; b[i.eyeBlinkRight] = blinkR;
    const gap=unit(b[i.jawOpen]-b[i.mouthClose]);
    const round=Math.max(b[i.mouthPucker],b[i.mouthFunnel]);
    const corner=1-.52*round;
    if (name === 'happy') {
      b[i.mouthSmileLeft] = b[i.mouthSmileRight] = 0.87*corner;
      b[i.cheekSquintLeft] = b[i.cheekSquintRight] = .72;
      b[i.eyeSquintLeft] = b[i.eyeSquintRight] = .76;
      b[i.browOuterUpLeft] = b[i.browOuterUpRight] = .31;
      b[i.browInnerUp] = .44;
    } else if (name === 'sad' || name === 'angry') {
      // The host pins the expression. Preserve the camera's
      // articulation, gaze and eyelid closures. Ease the corner pull as
      // the jaw opens, especially during a round vowel.
      const sad=name==='sad';
      const ease=corner*(1-.44*unit((gap-.05)/.33));
      b[i.browInnerUp]=sad?1:.035;
      b[i.browDownLeft]=b[i.browDownRight]=sad ? .03 : 1;
      b[i.browOuterUpLeft]=b[i.browOuterUpRight]=sad ? .03 : .43;
      b[i.mouthFrownLeft]=b[i.mouthFrownRight]=(sad ? .71 : .33)*ease;
      b[i.eyeSquintLeft]=b[i.eyeSquintRight]=sad ? .32 : .98;
      b[i.cheekSquintLeft]=b[i.cheekSquintRight]=sad ? .22 : .33;
      b[i.noseSneerLeft]=b[i.noseSneerRight]=sad ? .04 : .51;
    } else if (name === 'surprised') {
      b[i.browInnerUp] = b[i.browOuterUpLeft] = b[i.browOuterUpRight] = 0.85;
      b[i.eyeWideLeft] = b[i.eyeWideRight] = 0.8;
      // A small "oh": the jaw about a third of the way to a talking maximum, lips rounded, eased in by w.
      // A wider measured opening still wins, and mouthClose is untouched, so a lip seal can still close.
      b[i.jawOpen] = Math.max(b[i.jawOpen], .22*w);
      b[i.mouthFunnel] = Math.max(b[i.mouthFunnel], .38*unit((gap-.065)/.31)*(1-round), .30*w*(1-round));
    } else if (name === 'smug') {
      b[i.browOuterUpLeft] = 0.77; b[i.browDownRight] = 0.28;
      b[i.mouthSmileLeft] = 0.73*corner; b[i.eyeSquintLeft] = 0.33;
    } else if (name === 'bored') {
      b[i.eyeBlinkLeft] = Math.max(blinkL, 0.43); b[i.eyeBlinkRight] = Math.max(blinkR, 0.43);
      const press=.38*(1-unit(gap/.18))*(1-round);
      b[i.mouthPressLeft]=Math.max(b[i.mouthPressLeft],press);
      b[i.mouthPressRight]=Math.max(b[i.mouthPressRight],press);
    } else if (name === 'shout') {
      b[i.jawOpen] = .69; b[i.browDownLeft] = b[i.browDownRight] = 0.48;
      b[i.mouthStretchLeft] = b[i.mouthStretchRight] = 0.43;
    }
  }

  function makeFace(hero) {
    const Fid = G.VTFaceFidelity, Morph = G.VTFaceMorph;
    if (!Fid || !Morph || Morph.NAMES.length !== 52 || !Morph.NAMES.every((n, k) => Fid.NAMES[k] === n))
      throw Error('Face tracking channel map unavailable');
    const driver = Morph.babylon(hero.meshes);
    if (driver.found !== 52) throw Error('Missing Faceit targets: ' + driver.missing.join(', '));
    const I = Morph.IDX, names = Morph.NAMES, other = names.map(n => I[swap(n)]);
    const articulation=names.map(n=>/^(jaw|tongueOut|mouth(Close|Funnel|Pucker|Press|Roll|Shrug|LowerDown|UpperUp|Stretch))/.test(n));
    const gaze=names.map(n=>n.startsWith('eyeLook'));
    const target = new Float32Array(52), bs = new Float32Array(52), raw = new Float32Array(52), applied = new Float32Array(52);
    // Stage and Bold are display preferences. Keep raw, bs, lip sync,
    // ear springs and the 52 measured inputs identical across all modes.
    // Reuse the authored mesh deltas on all attached surfaces, including
    // mouth cavity and lash lines. Cache before the WebGL1 fallback unbinds.
    const stageKeys=[];
    for(const m of hero.meshes){
      const mm=m.morphTargetManager;
      for(let k=0;k<(mm?.numTargets||0);k++){
        const x=mm.getTarget(k);
        if(/^(mouthSmile|mouthFrown|eyeWide|browInnerUp|browOuterUp|browDown)/.test(x.name))
          stageKeys.push([I[x.name],x]);
      }
    }
    const stageMix=new Float32Array(4),stretch=new Float32Array(52);
    const sides=['Left','Right'];
    const ranges=[['mouthSmileLeft','mouthSmileRight'],['mouthFrownLeft','mouthFrownRight'],
      ['browOuterUpLeft','browOuterUpRight'],['browInnerUp'],['browDownLeft','browDownRight'],['eyeWideLeft','eyeWideRight']]
      .map(group=>group.map(n=>I[n]));
    const peak=new Float32Array(ranges.length),slew=new Float32Array(ranges.length);
    const response=new Float32Array(52),sideCue=new Float32Array(4);
    let stageVisible=false,stageQuiet=0,bold=false,softSmile=false,peakStamp=-Infinity;
    // GRADED STRENGTH (Show 3.1, Dec 18 late): the phone accents below lift a weak score (0.24 -> 0.69) and the Stage
    // mapping took that to its cap, so a small, a medium and a large expression all looked the same. One soft knee per
    // channel, read from the scores BEFORE the accents: a weak phone score still gets about double, a medium one about
    // 1.4x, a large one reaches full. stageGrade = [sad, joy, shock, anger], multiplies those accents and stageMix.
    const stageGrade=new Float32Array([1,1,1,1]),gradeIn=new Float32Array(52),sideGrade=new Float32Array([1,1]);
    const knee=(x,g)=>x<=0?0:Math.min(1,x*g/(1+(g-1)*x));
    function gradeStage(v,boldRange){
      for(let k=0;k<52;k++)gradeIn[k]=v[k]||0;
      const P=k=>gradeIn[k],pr=(a,b)=>(P(a)+P(b))*.5,mix=(a,b)=>.6*Math.max(a,b)+.4*Math.min(a,b),g=boldRange?4.2:3.1;
      stageGrade[0]=knee(mix(pr(I.mouthFrownLeft,I.mouthFrownRight),P(I.browInnerUp)),g);
      stageGrade[1]=knee(Math.max(pr(I.mouthSmileLeft,I.mouthSmileRight),.85*Math.max(P(I.mouthSmileLeft),P(I.mouthSmileRight))),g);
      stageGrade[2]=knee(mix(Math.max(P(I.browInnerUp),pr(I.browOuterUpLeft,I.browOuterUpRight)),
        Math.max(pr(I.eyeWideLeft,I.eyeWideRight),.8*P(I.jawOpen))),g);
      sideGrade[0]=knee(Math.abs(P(I.mouthSmileLeft)-P(I.mouthSmileRight))+.3*Math.max(P(I.mouthSmileLeft),P(I.mouthSmileRight)),g);      // smirk
      sideGrade[1]=knee(Math.abs(P(I.browOuterUpLeft)-P(I.browOuterUpRight))+.5*Math.abs(P(I.browDownLeft)-P(I.browDownRight)),g);      // one raised brow
      stageGrade[3]=knee(mix(pr(I.browDownLeft,I.browDownRight),Math.max(pr(I.mouthPressLeft,I.mouthPressRight),pr(I.noseSneerLeft,I.noseSneerRight))),g);
    }
    // Session-only, deliberate fitting. Capture only a sustained excursion
    // above calibrated rest during the host's private comparison. Share the
    // same range across a left/right pair to preserve a genuine asymmetric
    // performance. A weak signal or one bad frame must never become full scale.
    function resetRange(){
      peak.fill(0);slew.fill(0);response.fill(0);peakStamp=-Infinity;
    }
    function fitRange(v,stamp,checking,dt){
      const fresh=checking&&stamp>peakStamp;
      const elapsed=fresh?Math.max(0,Math.min(.08,(stamp-peakStamp)/1000)):0;
      if(!checking||stamp-peakStamp>175)slew.fill(0);
      if(fresh)peakStamp=stamp;
      for(let j=0;j<ranges.length;j++){
        const group=ranges[j],k=group[0];
        if(fresh){
          const x=Math.max(v[k],v[group[1]??k]);
          slew[j]+=(x-slew[j])*(1-Math.exp(-19*elapsed));
          peak[j]=Math.max(peak[j],Math.min(x,slew[j]));
        }
        // Leave small, ambiguous movement at unity. A host with a muted
        // score at their personal extreme receives modest extra travel.
        const gain=curve((peak[j]-.16)/.14)*(1-curve((peak[j]-.31)/.47))*.67;
        response[k]+=(gain-response[k])*(1-Math.exp(-dt*8));
        if(group.length>1)response[group[1]]=response[k];
      }
    }
    function clearStage(){
      stageMix.fill(0);sideCue.fill(0);stageVisible=false;stageQuiet=0;
      stretch.fill(0);bold=false;
    }
    function readStage(v,dt,voice,geo,emphasis,line){
      bold=emphasis;
      const rise=(a,b,x)=>curve((x-a)/(b-a));
      const pair=(x,y)=>Math.min(v[x],v[y]);
      const inner=v[I.browInnerUp],outer=pair(I.browOuterUpLeft,I.browOuterUpRight);
      const frown=pair(I.mouthFrownLeft,I.mouthFrownRight),smile=pair(I.mouthSmileLeft,I.mouthSmileRight);
      const cheeks=pair(I.cheekSquintLeft,I.cheekSquintRight);
      const alert=pair(I.eyeWideLeft,I.eyeWideRight);
      const down=pair(I.browDownLeft,I.browDownRight);
      const tension=Math.max(pair(I.noseSneerLeft,I.noseSneerRight),pair(I.mouthPressLeft,I.mouthPressRight),
        .63*pair(I.eyeSquintLeft,I.eyeSquintRight),.53*unit(geo?.browPinch));
      const gap=visibleGap(v),round=Math.max(v[I.mouthPucker],v[I.mouthFunnel]);
      const pout=rise(.24,.54,frown)*rise(.111,.33,inner)*(1-rise(.02,.10,gap));
      const rounded=rise(.083,.241,round)*(1-pout);
      stageQuiet=voice?0:(1-rise(.047,.154,gap))*(1-rounded);
      const blend=(k,x)=>{
        stageMix[k]+=(x-stageMix[k])*(1-Math.exp(-dt*(x>stageMix[k]?27:18)));
        if(stageMix[k]<.001)stageMix[k]=0;

      };
      // Track left and right independently. A calibrated landmark can
      // support weak scores, but only on the side whose score agrees.
      for(let i=0;i<2;i++){
        const A=sides[i],B=sides[1-i],a=i?'L':'R',b=i?'R':'L';
        for(let j=0;j<2;j++){
          const key=j?'browOuterUp':'mouthSmile',prop=j?'brow':'corner';
          const hi=v[I[key+A]],lo=v[I[key+B]];
          const diff=unit((geo?.[prop+a]||0)-(geo?.[prop+b]||0));
          const cue=Math.max(rise(.055,.30,hi-lo),rise(.10,.46,diff)*rise(.05,.23,hi)*rise(.02,.13,hi-lo));
          const n=2*j+i;
          sideCue[n]+=(cue-sideCue[n])*(1-Math.exp(-dt*(cue>sideCue[n]?30:18)));
        }
      }
      stageVisible=true;
      // Keep blended expressions while speaking. Inner brow plus both
      // corners distinguishes a sad syllable from simple vowel rounding.
      // On an open syllable the lip centres drop with the jaw and can
      // swallow a measured frown. Retain the raised inner brow when the
      // outer brows are at rest and at least one corner is still down.
      // The shared tracker compensates downward jaw motion for the
      // painted masks. On this rig a real frown can disappear partway
      // through a word. Check the upper seam relative to a relaxed frame
      // and require a matching inner brow, both corners and no smile.
      const low=Math.min(geo?.cornerL||0,geo?.cornerR||0);
      const high=Math.max(geo?.cornerL||0,geo?.cornerR||0);
      const tracked=restCount>=6&&line!=null&&sealLine!=null?
        rise(.015,.052,sealLine-line):0;
      const cornerLoss=Math.max(tracked,rise(.045,.101,-low))*
        (1-rise(.05,.18,high))*(1-rise(.23,.56,round));
      const speakingSad=rise(.05,.14,gap)*rise(.10,.245,inner)*
        (1-rise(.055,.23,Math.max(v[I.browOuterUpLeft],v[I.browOuterUpRight])))*
        Math.max(cornerLoss,rise(.04,.132,Math.max(v[I.mouthFrownLeft],v[I.mouthFrownRight])))*
        (1-rise(.08,.3,Math.max(v[I.mouthSmileLeft],v[I.mouthSmileRight])));
      blend(0,Math.max(.98*speakingSad,rise(.155,.41,frown)*rise(.095,.31,inner))*
        (1-rise(.11,.41,outer))*(1-rise(.05,.22,smile))*(1-.33*rounded));
      blend(1,rise(.23,.76,smile)*rise(.05,.23,cheeks)*(1-rise(.125,.39,frown)));
      // The cheek-driven brow follow above must not turn a laugh into
      // a surprised stare. Only the actual eye signal can override joy.
      const laughing=rise(.17,.44,smile)*rise(.07,.27,cheeks);
      blend(2,rise(.125,.40,inner)*rise(.105,.40,outer)*rise(.10,.43,Math.max(alert,gap))*
        (1-laughing*(1-rise(.28,.66,alert)))*(1-rise(.16,.45,down)));
      blend(3,rise(.15,.41,down)*rise(.065,.235,tension)*(1-rise(.12,.39,smile)));
    }
    function stageFace(v){
      const [sad,joy,shock,anger]=stageMix.map((m,i)=>m*stageGrade[i]);      // GRADED STRENGTH
      const cat=hero.id==='cat07',q=stageQuiet;
      stretch.fill(0);
      // The closed jaw, lip seal, funnel, pucker, mouth press and look
      // directions remain exactly measured. Never use this to create a gape.
      const lift=(k,x)=>{v[k]=Math.max(v[k],unit(x))};
      const boost=(k,strength=1)=>{
        const x=v[k],p=curve((x-.034)/.18)*strength*((bold?2.22:.93)+response[k]);
        // Monotone shoulder. Preserve the calibrated noise floor, lift
        // speech-time microexpressions and keep room above a soft smile.
        v[k]=x*(1+p)/(1+p*x);
      };
      const mouth=Math.max(v[I.mouthFunnel],v[I.mouthPucker]);
      const shape=(1-.83*curve((mouth-.08)/.52))*(.51+.49*q);
      const speaking=curve((visibleGap(v)-.026)/.16);
      // The quiet closed smile has its own small cheek and lid cue. A
      // resting corner, a vowel, a one-sided smirk or a pressed lip does
      // not qualify. Never alter the actual seal or force a toothy grin.
      const gentle=curve((Math.min(v[I.mouthSmileLeft],v[I.mouthSmileRight])-.078)/.128)*
        curve((Math.min(v[I.cheekSquintLeft],v[I.cheekSquintRight])-.06)/.21)*
        (1-curve((Math.max(v[I.mouthPressLeft],v[I.mouthPressRight],mouth)-.04)/.19))*
        (1-curve((visibleGap(v)-.007)/.067))*(1-anger)*(1-sad);
      const inner=I.browInnerUp;
      boost(inner,1-.64*joy);
      lift(inner,Math.max(.98*sad,shock,(bold?.84:.73)*joy,.18*gentle));
      stretch[inner]=Math.max((bold?.42:.25)*sad,(bold?.32:.13)*curve((v[inner]-.4)/.60));
      for(let i=0;i<2;i++){
        const side=sides[i],at=n=>I[n+side],blink=v[at('eyeBlink')],open=1-blink;
        const wide=at('eyeWide'),squint=at('eyeSquint'),cheek=at('cheekSquint');
        const brow=at('browDown'),up=at('browOuterUp');
        const down=at('mouthFrown'),grin=at('mouthSmile'),measured=v[grin];
        const smirk=sideGrade[0]*sideCue[i]*curve((v[grin]-.02)/.27);      // GRADED STRENGTH
        const cocked=sideGrade[1]*sideCue[i+2]*curve((v[up]-.02)/.25);
        // Keep the outside brow from out-climbing the inside on joy.
        // Preserve the lifted side of a deliberate, asymmetric eyebrow.
        v[up]*=1-.25*joy*(1-cocked);
        boost(up,1+.93*cocked-.77*joy);boost(brow);boost(wide,.59);
        lift(up,Math.max(shock,(bold?.57:.46)*joy,.38*anger,(bold?.82:.56)*cocked));
        lift(brow,.97*anger);
        stretch[brow]=Math.max((bold?.43:.29)*anger,(bold?.24:.10)*curve((v[brow]-.37)/.62));
        stretch[up]=(bold?.32:.15)*curve((v[up]-.42)/.57);
        v[wide]*=1-.78*sad;
        lift(wide,open*shock);
        stretch[wide]=Math.max((cat?.99:1.11)*shock,(bold?.65:.33)*curve((v[wide]-.36)/.60))*open;
        const squintCue=Math.max(.87*anger,.65*joy,.73*sad,.51*smirk,.33*gentle);
        lift(squint,squintCue*open*(1-.87*v[wide]));
        boost(squint,.92*smirk);
        lift(cheek,Math.max(.63*joy,.42*smirk,.25*anger,.22*sad)*open);
        lift(at('noseSneer'),.39*anger*(.61+.39*q));
        // A moving jaw tends to pull both measured corners down. Soften
        // that artifact on vowels unless brows corroborate the expression.
        v[down]*=1-.70*speaking*(1-Math.max(sad,anger,curve((v[inner]-.10)/.45)));
        boost(down,shape*(.29+.71*Math.max(sad,anger)));
        boost(grin,shape*(.49+.39*joy+smirk));
        v[grin]*=1-.64*anger;
        // Stretched lips on a surprised vowel are often also classified
        // as a smile. Keep the round vowel unless the cheeks confirm joy.
        v[grin]*=1-.5*shock*(1-joy)*speaking;
        v[down]*=1-.54*shock;
        lift(down,Math.max(shape*(.91*sad+.42*anger),.89*speaking*sad*(1-.74*mouth)));
        lift(grin,Math.max(shape*Math.max(.96*joy,(bold?.78:.53)*smirk),(bold?.61:.50)*gentle));
        stretch[down]=(cat?.24:.12)*Math.max(sad,bold?.8*anger:0)*shape;
        stretch[grin]=(cat?.17:.21)*Math.max(joy,smirk)*shape;
        if(softSmile){
          // Optional gentler smile. Keep most of the lift on a slight
          // smile and half of it on a broad one. Keep little in between,
          // so a medium smile no longer jumps to the widest grin.
          const keep=.6-.45*curve((measured-.3)/.4)+.35*curve((measured-.7)/.25);
          if(v[grin]>measured)v[grin]=measured+(v[grin]-measured)*keep;
          stretch[grin]*=keep;
        }
      }
    }
    // A deliberate pose only on the displayed rig. Neither the input
    // weights nor the recognition / calibration streams see a fake jaw.
    let tongueAt=-Infinity;
    const tongueParts=names.map((n,i)=>/^(mouth|jaw|cheekPuff)/.test(n)?i:-1).filter(i=>i>=0);
    const busyMouth=()=>{
      const kiss=G.RVHostKiss?.status?.();
      return kiss?.active||kiss?.blocked||G.RVHostGuests?.busy?.()||G.RVMochiLive?.hostBusy?.(hero.id);
    };
    const curve=x=>{const u=unit(x);return u*u*(3-2*u);};
    // Stage accents can lift both sides of the face. Leave ordinary noise
    // alone but retain direction when the actor clearly pulls just one side.
    // Only relax the weaker side. Never add an accent or change jaw closure.
    function keepSide(l,r,delta){
      const magnitude=Math.abs(delta);
      if(!(magnitude>.18))return;
      const weaker=delta>0?r:l, stronger=delta>0?l:r;
      const offset=.62*magnitude*curve((magnitude-.18)/.42);
      target[weaker]=Math.min(target[weaker],Math.max(0,target[stronger]-offset));
    }
    function playTongue(t){
      const age=t-tongueAt;
      if(!(age>=0&&age<1070))return;
      if(busyMouth()){tongueAt=-Infinity;return;}
      // Both assets need a .68 net opening at the incisors. Lead with the
      // jaw and draw the tip back before the lip seam closes. Suppress the
      // independent rolls, seals and pucker only for this requested cue.
      const open=curve(age/135)*(1-curve((age-900)/170));
      const extend=curve((age-135)/97)*(1-curve((age-803)/97));
      const roll=curve((age-232)/116)*(1-curve((age-687)/116));
      const tip=.83*extend+.17*roll;
      for(const i of tongueParts)applied[i]*=1-open;
      applied[I.jawOpen]+=.70*open;
      applied[I.tongueOut]=tip;
      applied[I.mouthSmileLeft]+=.29*open;
      applied[I.mouthSmileRight]+=.17*open;
      return roll;
    }
    // APPEAL (Dec 24 evening: viewers "just were frightened"). Measured: Stage drew the
    // wide eyes at 194 to 210 % of the sculpted limit, brows at 137 %, frown and smile at
    // 120 %, and a slight smile at almost the full grin. Past 100 % the shapes leave the
    // sculpt: whites all round the iris, bulging cheeks, a torn mouth. Each expression
    // still reads, but no weight reaches the ugly end, and two of them together share it.
    const CAPS=Object.entries({eyeWide:.50,browInnerUp:.80,browOuterUp:.70,browDown:.80,eyeSquint:.58,cheekSquint:.52,
      mouthSmile:1,mouthFrown:.66,noseSneer:.45,mouthStretch:.50,cheekPuff:.55,mouthDimple:.55,jawForward:.35,mouthShrugLower:.60})
      .flatMap(([n,c])=>names.map((x,i)=>x.startsWith(n)?[i,c]:null).filter(Boolean));
    const PAIR=names.map(n=>/Left$/.test(n)?names.indexOf(n.replace(/Left$/,'Right')):/Right$/.test(n)?names.indexOf(n.replace(/Right$/,'Left')):-1);
    const under=(x,cap)=>{const k=.68*cap;return x<=k?x:k+(cap-k)*Math.tanh((x-k)/(cap-k));};
    // A slight smile stays a slight smile. asked = the score before any accent.
    const asked=(x)=>1.45*x+.10;
    const most=new Float32Array(52);let kindly=0,appealAt=NaN;
    let blinkAt=-Infinity,blinkSeen=-Infinity,blinkNext=4300,blinkTurn=0;
    function appeal(v,t,theatrical){
      const live=Number.isFinite(t),step=live&&Number.isFinite(appealAt)?Math.max(0,Math.min(100,t-appealAt))/1000:1;
      if(live)appealAt=t;
      if(theatrical)for(const n of ['mouthSmile','cheekSquint','eyeSquint'])for(const s of sides){
        const k=I[n+s],want=asked(Math.max(gradeIn[I['mouthSmile'+s]]||0,n==='eyeSquint'?gradeIn[I['browDown'+s]]||0:0,gradeIn[k]||0));
        most[k]+=(want-most[k])*(1-Math.exp(-step*12));   // the raw score trembles, the limit must not
        v[k]=Math.min(v[k],most[k]);
      }
      // A one-sided scowl stays one-sided: the weaker side gives up at least as much.
      for(const [k,cap] of CAPS){
        const o=PAIR[k];if(o>=0&&o<k)continue;
        const m=o<0?v[k]:Math.max(v[k],v[o]),over=m-under(m,cap);
        if(over>0)for(const i of o<0?[k]:[k,o])v[i]=Math.max(0,v[i]-over*(1.5-.5*v[i]/m));
      }
      // Big cheeks and a full grin at once push the lower lids into the eyes.
      for(const s of sides){
        const grin=v[I['mouthSmile'+s]];
        v[I['cheekSquint'+s]]*=1-.30*curve((grin-.55)/.35);
      }
      if(!live)return;
      // Relaxed eyes. A fully open lid at rest is a stare. Lower it by a tenth, not on wide eyes.
      const closed=Math.max(v[I.eyeBlinkLeft],v[I.eyeBlinkRight]);
      if(closed>.55)blinkSeen=t;
      let shut=0;
      if(t-blinkAt<230){const a=(t-blinkAt)/230;shut=a<.36?curve(a/.36):1-curve((a-.36)/.64);}
      // The phone misses quick blinks at 15 pictures a second. When none came for a few
      // seconds the character blinks by itself, at uneven times, never in the middle of a wink.
      else if(t-Math.max(blinkSeen,blinkAt)>blinkNext&&closed<.35){
        if(Number.isFinite(Math.max(blinkSeen,blinkAt))){blinkAt=t;blinkTurn++;blinkNext=3100+2600*((blinkTurn*.618)%1);}else blinkSeen=t;
      }
      for(const s of sides){
        const b=I['eyeBlink'+s],w=v[I['eyeWide'+s]];
        const soft=.10*(1-curve(w/.22))*(1-v[b]);
        v[b]=Math.max(Math.min(1,v[b]+soft),shut);
        v[I['eyeWide'+s]]*=1-shut;v[I['eyeSquint'+s]]*=1-shut;
      }
      // A hint of a friendly mouth at rest, only on closed lips without another expression.
      const busy=Math.max(v[I.mouthFrownLeft],v[I.mouthFrownRight],v[I.browDownLeft],v[I.browDownRight],v[I.mouthPucker],v[I.mouthFunnel],v[I.jawOpen]);
      kindly+=((face.source==='idle'?0:.07)*(1-curve((busy-.10)/.25))-kindly)*(1-Math.exp(-step*2.5));
      for(const s of sides)v[I['mouthSmile'+s]]=Math.max(v[I['mouthSmile'+s]],kindly);
    }
    // STEADY (Dec 24 evening: "she's just spazzing out"). The small tremble of the scores
    // was drawn as it came, 15 times a second, and the first travel of the lips is
    // amplified. A change under the noise is followed slowly, a real one at once.
    const still=new Float32Array(52);let stillOn=false;
    function steady(v,seconds,on){
      if(!on||!stillOn){still.set(v);stillOn=on;return;}
      const shutting=v[I.jawOpen]-v[I.mouthClose]<.012;
      for(let k=0;k<52;k++){
        const d=v[k]-still[k],a=Math.abs(d),wide=articulation[k]?.08:.11;
        if(a>=wide||gaze[k]||k===I.eyeBlinkLeft||k===I.eyeBlinkRight||shutting&&articulation[k])still[k]=v[k];
        else {const u=1-a/wide;still[k]+=d*(1-Math.exp(-seconds/(.004+(articulation[k]?.08:.34)*u*u)));}
        v[k]=still[k];
      }
    }
    // Upper and lower lashes use the same additive blink paths as the lids.
    // At full closure their squint and widening deltas must both be zero.
    function applyPose(weights, parts, cueTime) {
      applied.set(weights);
      const theatrical=stageVisible&&Number.isFinite(cueTime)&&cueTime-tongueAt>=1070;
      if(theatrical)stageFace(applied);
      stretch.fill(0);
      if(!Number.isFinite(cueTime)||cueTime-tongueAt>=1070)appeal(applied,cueTime,theatrical);
      const l = unit(1-applied[I.eyeBlinkLeft]), r = unit(1-applied[I.eyeBlinkRight]);
      applied[I.eyeWideLeft] = Math.min(applied[I.eyeWideLeft], l);
      applied[I.eyeWideRight] = Math.min(applied[I.eyeWideRight], r);
      applied[I.eyeSquintLeft] *= l; applied[I.eyeSquintRight] *= r;
      const opening = applied[I.jawOpen];
      applied[I.mouthClose] = Math.min(opening, applied[I.mouthClose]);
      applied[I.tongueOut] = Math.min(applied[I.tongueOut], .60 * unit((opening-applied[I.mouthClose]-.14)/.25));
      const roll=Number.isFinite(tongueAt)&&Number.isFinite(cueTime)?playTongue(cueTime)||0:0;
      if(hero.tipCurl&&hero.tipCurl.influence!==roll)hero.tipCurl.influence=roll;
      if(hero.ooRim){
        // One weak camera score or a single audio guess cannot round
        // the lips. Require pursing, a funnel and a measured opening.
        const gate=curve((applied[I.mouthPucker]-.41)/.37)*
          curve((applied[I.mouthFunnel]-.16)/.26)*curve((applied[I.jawOpen]-applied[I.mouthClose]-.027)/.117);
        // The lower incisors travel with the jaw. Pair that movement
        // with equal closure to leave the measured opening unchanged.
        // A deep funnel and a pucker together expose the two bottom
        // teeth. Ease the overlap only when sounding a rounded vowel.
        // Measured lip separation and all other gestures are preserved.
        const open=unit(applied[I.jawOpen]-applied[I.mouthClose]);
        const room=gate*curve((open-.025)/.13);
        const lower=Math.min((.403+.096*curve((open-.27)/.20))*room,1-unit(applied[I.jawOpen]));
        applied[I.mouthFunnel]*=1-.47*room;
        applied[I.mouthPucker]*=1-.27*room;
        applied[I.jawOpen]+=lower;applied[I.mouthClose]+=lower;
        for(const key of hero.ooRim)if(key.influence!==gate)key.influence=gate;
      }
      if(hero.tongueSeat){
        // The original rest target still let a thin strip of pink sit above
        // the lower incisors. Fit the tongue to each host's arch on vowels.
        const depth=(hero.id==='cat07'? .00135+.006*unit(applied[I.jawOpen]) : .00165+.00655*unit(applied[I.jawOpen]))*(1-curve(applied[I.tongueOut]/.37));
        if(hero.tongueSeat.influence!==depth/.0083)hero.tongueSeat.influence=depth/.0083;
      }
      applied[I.mouthLeft]=lateralBound(hero.id,applied[I.mouthLeft],hero.sideArchesFitted);applied[I.mouthRight]=lateralBound(hero.id,applied[I.mouthRight],hero.sideArchesFitted);
      driver.apply(applied, parts);
      // The stock driver intentionally clamps all incoming data. The few
      // extra display deltas are bounded independently, then fully replaced
      // by driver.apply on the next tick, including a cut back to Normal.
      if(theatrical)for(const [k,x] of stageKeys)if(stretch[k]>0)x.influence=applied[k]*(1+stretch[k]);
    }
    // Optional private A/B monitor. Report only six rounded, bounded
    // display magnitudes. No device measurements or raw scores leave here.
    function meters(){
      const max=(...ids)=>Math.max(...ids.map(k=>applied[k]*(1+stretch[k])));
      const score=x=>Math.round(100*unit(x))*.01;
      return Object.freeze({
        mouth:score(visibleGap(applied)),
        smile:score(max(I.mouthSmileLeft,I.mouthSmileRight)),frown:score(max(I.mouthFrownLeft,I.mouthFrownRight)),
        blink:score(max(I.eyeBlinkLeft,I.eyeBlinkRight)),
        brow:score(max(I.browInnerUp,I.browDownLeft,I.browDownRight,I.browOuterUpLeft,I.browOuterUpRight)),
        gaze:score(max(I.eyeLookOutLeft,I.eyeLookInLeft,I.eyeLookUpLeft,I.eyeLookDownLeft,
          I.eyeLookOutRight,I.eyeLookInRight,I.eyeLookUpRight,I.eyeLookDownRight))
      });
    }
    let fid = Fid.create(), springs = Morph.rig(), last = -Infinity, head = null;
    let source = '', profile = 1, calibration = null;
    // Reflections baked into the camera picture affect the detector
    // itself. The board's display Mirror is a separate, later step.
    let pictureFlipped=null,activeRest=null,viewKind='',viewRun=null,skipRest=false;
    function clearView(){
      pictureFlipped=activeRest=viewRun=null;viewKind='';skipRest=false;
    }
    function restInView(saved,flipped){
      if(!saved||typeof saved.reflected!=='boolean'||flipped===null||saved.reflected===flipped)return saved;
      const mesh=saved.mesh;
      return {...saved,reflected:flipped,rest:other.map(k=>saved.rest[k]),sigma:other.map(k=>saved.sigma[k]),
        mesh:mesh?{puff:mesh.puff,sneerL:mesh.sneerR,sneerR:mesh.sneerL}:null};
    }
    const accents = new Float32Array(8);
    const timing = G.RVHostRest.faceClock();
    const lower = names.map((name,i)=>/^(mouth|jaw|tongue|cheek|noseSneer)/.test(name)?i:-1).filter(i=>i>=0);
    const safeScores = new Float32Array(52), held = new Float32Array(52);
    const history = Array.from({length:20},()=>({at:-Infinity,v:new Float32Array(52)}));
    let index=0, remembered=-Infinity, coveredAt=-Infinity, heldUntil=-Infinity;
    // Board press blend: which pose is up, when it changed, and the face it left from.
    const POSE_MS=300, poseFrom=new Float32Array(52), smooth=x=>{const u=unit(x);return u*u*(3-2*u);};
    let poseName='', poseAt=-Infinity;
    let recoveredAt=-Infinity, lostAt=-Infinity, waitingSince=null;
    function clearCover(){
      for(const h of history)h.at=-Infinity;
      index=0;remembered=coveredAt=heldUntil=-Infinity;held.fill(0);
    }
    function remember(at){
      if(!Number.isFinite(at)||at<=remembered)return;
      const h=history[index];h.at=remembered=at;
      for(const i of lower)h.v[i]=target[i];
      index=(index+1)%history.length;
    }
    function performanceSample(msg){
      const now=performance.now(),s=timing.performanceSample(msg,now);
      if(!s)return null;
      // A verified loss takes effect even if its binary companion is late
      // or absent. Do not restart the grace period on successive misses.
      if(!s.face && lostAt===-Infinity)lostAt=now;
      if(!s.face)waitingSince=null;
      else if(s.face.bs&&s.captured>last)waitingSince??=now;
      // The same pose sample can accompany many successive face frames.
      // Only a newer, aligned hand can renew a cover. Never freeze the
      // composite target, which can contain a flinch, shout, blink or kiss.
      if(s.handAt!==null&&s.covered){
        if(now>heldUntil+120){
          coveredAt=now;
          const limit=Math.min(s.captured,s.handAt)-44;
          let best=null;
          for(const h of history)if(h.at<=limit&&limit-h.at<200&&(!best||h.at>best.at))best=h;
          if(best)held.set(best.v);else held.fill(0);
        }
        heldUntil=Math.max(now+68,s.handAt+156);
        priorGap=null;lastMovement=-Infinity;
      }
      return s;
    }
    function cover(t,sampleAt){
      if(t>heldUntil+135&&sampleAt>heldUntil)return false;
      if(!Number.isFinite(heldUntil))return false;
      // The last clean jaw pose gradually closes under a long occlusion.
      // A real post-cover measurement is required to open it again.
      const remaining=1-unit((t-coveredAt-190)/360);
      const a=sampleAt>heldUntil?unit((t-heldUntil)/135):0;
      const w=a*a*(3-2*a);
      for(const i of lower)target[i]=target[i]*w+held[i]*remaining*(1-w);
      return true;
    }
    // The named landmark reader measures lids and corners that can be
    // missing from the camera's 52 scores. Match once, on reception, so
    // a later face packet cannot change this exposure between two draws.
    const cornerPairs=[I.eyeWideLeft,I.eyeWideRight,I.mouthFrownLeft,
      I.mouthFrownRight,I.cheekSquintLeft,I.cheekSquintRight];
    const lidCap=new Float32Array(52);
    let correction=null,lipGap=null;
    function eyelid(k,side,measured,mirrored,direct){
      const named=measured.bs,screenKey=names[other[k]];
      const v=Number.isFinite(named?.[screenKey])?named[screenKey]:measured.blink?.[side];
      if(Number.isFinite(v))target[k]=unit(v);
      if(direct)target[k]=Math.min(target[k],lidCap[mirrored?other[k]:k]);
    }
    function useLandmarks(measured,mirrored,direct){
      if(!measured)return;
      // The correction is already screen-relative. The anatomical left
      // of both rigs is drawn on the right of the audience picture.
      eyelid(I.eyeBlinkLeft,1,measured,mirrored,direct);
      eyelid(I.eyeBlinkRight,0,measured,mirrored,direct);
      const named=measured.bs,geo=measured.lm;
      if(direct)for(const k of cornerPairs){
        const v=named?.[names[other[k]]];
        if(Number.isFinite(v))target[k]=Math.max(target[k],unit(v));
      }
      // V1 carries only the eyelid gap and a separate blink array.
      if(!Number.isFinite(named?.eyeWideRight)&&Number.isFinite(geo?.eyeOpenR))
        target[I.eyeWideLeft]=unit((geo.eyeOpenR-1)*2);
      if(!Number.isFinite(named?.eyeWideLeft)&&Number.isFinite(geo?.eyeOpenL))
        target[I.eyeWideRight]=unit((geo.eyeOpenL-1)*2);
    }
    // Read the opening perpendicular to the lip seam. The centre and two
    // neighbours are already on each phone frame. Measure them before
    // smoothing so a quick syllable survives the score filters. Ratios
    // stay stable under camera roll and a change in subject distance.
    // A saved neutral always wins. If a host skips calibration, obtain
    // a local scale from a short run of relaxed, sealed lips. Freeze
    // that scale until the camera changes. Never train on an expression.
    let restCount=0,sealWidth=0,sealUpper=0,sealLine=null;
    function readLips(lm,w,h){
      if(!lm||!(w>0&&h>0))return null;
      const dx=(lm[291*3]-lm[61*3])*w,dy=(lm[291*3+1]-lm[61*3+1])*h;
      const width=dx*dx+dy*dy;
      if(width<144)return null;
      const distance=(a,b)=>((lm[3*b+1]-lm[3*a+1])*h*dx-(lm[3*b]-lm[3*a])*w*dy)/width;
      // Intersecting lip contours are a seal, not a second vowel.
      const sign=distance(2,152)<0?-1:1;
      const gap=(a,b)=>Math.max(0,sign*distance(a,b));
      const centre=gap(13,14),sides=(gap(82,87)+gap(312,317))*.5;
      if(centre>1||sides>1)return null;
      const aperture=centre+.36*(Math.min(centre+.023,Math.max(centre-.023,sides))-centre);
      const shape=G.RVHostRest?.mouthShape?.(lm,w,h);
      const line=sign*distance(61,13)+.16*aperture;
      if(shape&&restCount<6){
        const intensity=Math.max(raw[I.mouthSmileLeft],raw[I.mouthSmileRight],
          raw[I.mouthFrownLeft],raw[I.mouthFrownRight],raw[I.mouthPucker],raw[I.mouthFunnel]);
        const quiet=aperture<.012&&intensity<.075&&raw[I.jawOpen]<.06&&
          raw[I.mouthRollLower]<.10&&raw[I.mouthShrugLower]<.20&&
          Math.max(raw[I.mouthPressLeft],raw[I.mouthPressRight])<.42;
        if(!quiet||restCount&&(Math.abs(shape.width-sealWidth)>.018||Math.abs(shape.upper-sealUpper)>.013)){
          restCount=sealWidth=sealUpper=0;sealLine=null;
        }
        if(quiet){
          ++restCount;sealWidth+=(shape.width-sealWidth)/restCount;sealUpper+=(shape.upper-sealUpper)/restCount;
          sealLine=sealLine===null?line:sealLine+(line-sealLine)/restCount;
        }
      }
      const lipInset=(lm[14*3+2]-lm[13*3+2])*w/Math.sqrt(width);
      return {aperture,shape,lipInset,line};
    }
    // Wide vowels can have little jaw movement but a visibly open seam.
    // Match the same rim weights as the on-screen meter when deciding
    // whether a measured mouth is quiet enough for expression accents.
    function visibleGap(v){
      return unit(v[I.jawOpen]-v[I.mouthClose]+.16*(v[I.mouthUpperUpLeft]+v[I.mouthUpperUpRight])+
        .19*(v[I.mouthLowerDownLeft]+v[I.mouthLowerDownRight])+.31*v[I.mouthFunnel]);
    }
    // Convert actual aperture to the fitted sculpt's jaw travel. Treat
    // upper lift, lower drop and funnel as portions of that same opening.
    // Summing all four at full gain gave a gummy grin and the old global
    // jaw dead zone erased soft speech. This operates on the two native
    // models only. No microphone or synthetic talking cycle is required.
    function articulate(frame,measured,direct,compactSeal=false){
      const v=target,lm=measured?.lm;
      const shape=frame?.shape,rest=shape&&activeRest?.oral;
      let lips=frame?.aperture??null;
      // V1 repeated jawOpen in mouthOpen. Only V2 also measures lipPress.
      const calibrated=Number.isFinite(lm?.lipPress)&&Number.isFinite(lm.mouthOpen)
        ?Math.max(0,lm.mouthOpen):null;
      const raw=v[I.jawOpen],closed=Math.min(raw,v[I.mouthClose]);
      const jaw=raw-closed;
      const smile=Math.max(v[I.mouthSmileLeft],v[I.mouthSmileRight]);
      const lift=Math.max(v[I.mouthUpperUpLeft],v[I.mouthUpperUpRight]);
      const lower=Math.max(v[I.mouthLowerDownLeft],v[I.mouthLowerDownRight]);
      const funnel=v[I.mouthFunnel];
      const round=Math.max(funnel,v[I.mouthPucker]);
      const score=measured?.scoreOnly?unit(.88*jaw-.009):unit((jaw*(direct?1:.64)-.018)/.95);
      let open=.81*(1-Math.exp(-3.2*score));
      if(compactSeal)lips=0;
      // A current named V2 sample can have a small unfiltered lip reading
      // even when the raw mesh was shed. Never borrow it across exposures,
      // on a scores-only frame or in preference to direct measurements.
      else if(!direct&&lips===null&&calibrated!==null&&!measured.scoreOnly&&
        Number.isFinite(measured.lipGap)&&measured.lipGap>=0&&measured.lipGap<=1)
        lips=measured.lipGap;
      if(lips===null&&calibrated!==null){
        // The compact relay measures calibrated gap in eye spacings.
        // Approximately undo its 5% dead band and normalise to lip width.
        const width=.80+.22*Math.max(-1,Math.min(1,lm.mouthWide||0));
        lips=(.95*calibrated+.05)*.45/width*curve(calibrated/.032);
      }
      if(lips!==null){
        // A few millimetres of quiet speech would disappear when a
        // full portrait is downsampled to a vertical phone screen.
        // Preserve full-scale vowels, give the first opening more travel.
        // Keep a positive slope through the middle of a phrase. The
        // tiny-speech boost must not flatten consecutive open vowels.
        const soft=(.115-(hero.id==='cat07'?.047:.014)*curve((lips-.065)/.114))*curve((lips-.012)/.038);
        const gap=.80*(1-Math.exp(-3.43*Math.max(0,lips-.007)))+soft;
        const confident=calibrated===null?1:curve(Math.max(
          calibrated/.025,score/.055,(lips-.028)/.055));
        open=(gap+.16*Math.max(-.11,Math.min(.11,open-gap)))*confident*curve((lips-.01)/.023);
      }else{
        // Legacy score-only packets cannot confirm a seal or a tiny gap.
        open=Math.max(open,Math.min(.27,.22*lift+.24*lower+.15*funnel)*curve((jaw-.014)/.065));
      }
      const moving=curve(open/.12);
      // Preserve shape as well as aperture. A rounded vowel compresses
      // the corners and rolls the lips outward, while a spread vowel
      // exposes the upper incisors and moves the corners laterally. Read
      // the actual mouth width and height above the lip instead of giving
      // every measured opening the same upper-lip pose.
      const anchored=shape&&(rest||restCount>=6);
      const width=anchored?(shape.width/(rest?.width||sealWidth)-1)*3.6:(lm?.mouthWide||0);
      const neutralTop=anchored?(rest?.upper||sealUpper):.254;
      const upperMotion=shape?curve((neutralTop-shape.upper-.001)/.027):.36;
      const fullness=rest?curve((shape.thickness/rest.thickness-.01)/.13):
        shape?curve((shape.thickness-.183)/.033):0;
      const pinch=curve((-width-.073)/.36);
      const spread=curve((width-.025)/.29);
      const rounded=Math.max(curve((round-.055)/.33),pinch*(.39+.32*fullness+.29*curve(round/.24)))*(1-.94*spread);
      const narrow=rounded*moving*(1-smile);
      const side=spread*moving*(1-.91*rounded)*(1-.82*smile);
      const seal=1-curve(open/.095);
      const worried=curve((v[I.browInnerUp]-.085)/.19)*
        (1-curve((Math.max(v[I.browOuterUpLeft],v[I.browOuterUpRight])-.12)/.21));
      const stern=curve((Math.min(v[I.browDownLeft],v[I.browDownRight])-.15)/.25);
      v[I.mouthPucker]=Math.max(v[I.mouthPucker]*(1-.8*side),.86*narrow);
      v[I.mouthFunnel]=Math.min(1.19*open,
        Math.max(funnel*(1-.87*side),(.17+.37*curve(open/.52))*narrow))*moving;
      // A shallow gap plus a rolling lower lip can show the gum-free
      // edge of the incisors with very little jaw drop. Keep it separate
      // from the full compression of a bilabial seal and a round vowel.
      const roll=v[I.mouthRollLower],press=Math.max(v[I.mouthPressLeft],v[I.mouthPressRight]);
      const contact=shape?curve((frame.lipInset-.007)/.011)*curve((lips-.009)/.006):0;
      const tuck=shape?Math.max(contact,curve((lips-.013)/.023))*(1-curve((lips-.057)/.064))*
        curve((roll-.006)/.018)*(1-curve((press-.24)/.24))*(1-rounded)*(1-smile):0;
      v[I.mouthRollLower]=Math.max(roll,.51*tuck);
      const top=.69-.61*smile;
      const expose=shape ? .26*curve((lips-.064)/.125)*(1-.96*rounded)*(1-smile):0;
      // Divide the measured opening between the upper rim and the lower
      // face. A high lip or broad vowel exposes enamel. An open AH spends
      // more of that same travel on the jaw and leaves the cheeks relaxed.
      const reveal=shape ? (hero.id==='hatter15' ? .09+.49*upperMotion : .12+.55*upperMotion) : .155;
      const lipAccent=(reveal+.135*side)*curve(open/.27)*(1-.94*rounded)*(1-.66*smile);
      for(const suffix of sides){
        const at=n=>I[n+suffix],upper=at('mouthUpperUp'),lower=at('mouthLowerDown');
        const stretch=at('mouthStretch'),down=at('mouthFrown');
        v[upper]=Math.min(top,Math.max(v[upper]*.64+lipAccent,.36*tuck))*Math.max(moving,Math.sqrt(tuck));
        // A lip pulled down can reveal the lower incisors while the
        // mandible stays high. Preserve sidedness and never displace
        // teeth independently of the jaw.
        v[lower]=(.53*v[lower]+expose*curve((v[lower]-.019)/.083))*moving*(1-tuck);
        v[stretch]=Math.max(v[stretch]*(1-.84*narrow),(shape ? .49 : .60)*side);
        // Corner deltas unsupported by a tense brow are common on
        // vowels and thin-lipped consonants, especially in a side view.
        const confirmed=Math.max(worried,stern,curve((v[down]-.49)/.42)*seal);
        v[down]*=1-(1-confirmed)*(.69+.20*Math.max(moving,side,narrow));
      }
      const travel=.16*(v[I.mouthUpperUpLeft]+v[I.mouthUpperUpRight])+
        .19*(v[I.mouthLowerDownLeft]+v[I.mouthLowerDownRight])+.31*v[I.mouthFunnel];
      // Jaw compensation has a ceiling so a lifted lip cannot lock the jaw.
      // Mesh and compact v2 both measure a gap. The rims share that same
      // budget. Otherwise a high upper lip can still spend the full vowel
      // on a near-closed consonant. Keep the authored lip tuck for F and V.
      const budget=(.64+.22*tuck)*open;
      if(lips!==null && travel>budget && tuck<1){
        const rims=travel-.31*v[I.mouthFunnel];
        if(rims>1e-6){
          const scale=tuck+(1-tuck)*unit((budget-.31*v[I.mouthFunnel])/rims);
          for(const side of sides){
            v[I['mouthUpperUp'+side]]*=scale;
            v[I['mouthLowerDown'+side]]*=scale;
          }
        }
      }
      const net=Math.max(.054*tuck,open-Math.min(budget,travel));
      const close=Math.min(.25,.74*closed)*(1-.83*moving);
      v[I.jawOpen]=net+close;
      v[I.mouthClose]=close;
    }
    // A sudden high blink score on an unmistakably open eye is often a
    // downward glance. Keep the rapid closure path for a genuine blink.
    function guardLid(lm,w,h,key,outer,inner,hi,lo) {
      if(!(w>0&&h>0))return;
      const dx=(lm[outer*3]-lm[inner*3])*w,dy=(lm[outer*3+1]-lm[inner*3+1])*h;
      const d2=dx*dx+dy*dy;
      if(!(d2>16))return;
      const x=(lm[lo*3]-lm[hi*3])*w,y=(lm[lo*3+1]-lm[hi*3+1])*h;
      const gap=Math.abs(dx*y-dy*x)/d2;
      if(gap>.18)lidCap[key]=1-.82*unit((gap-.18)/.11);
      raw[key]=Math.min(raw[key],lidCap[key]);
    }
    let priorGap = null, lastMovement = -Infinity, gapStamp=-Infinity;
    // Reinforce only lip shapes already visible on a moving face. A room
    // microphone may pick up a song. Audio alone gets no mouth movement,
    // and these small render accents never reach the expression detector.
    function speech(v,t,voice) {
      const gap=unit(v[I.jawOpen]-v[I.mouthClose]);
      if(last>gapStamp){
        const elapsed=last-gapStamp,aperture=visibleGap(v);
        if(priorGap!==null&&elapsed<155&&Math.abs(aperture-priorGap)>Math.max(.018,.00087*elapsed))
          lastMovement=t;
        priorGap=aperture;gapStamp=last;
      }
      if (!voice?.on || !voice.talking || t-lastMovement>=195 || gap<.085) return;
      const press=Math.max(v[I.mouthPressLeft],v[I.mouthPressRight]);
      const strength=unit((gap-.085)/.16)*unit((.4-press)/.27)*unit((195-(t-lastMovement))/110);
      if (!strength) return;
      const s=unit(voice.sib), round=unit(voice.round)*(1-s);
      const wide=unit(voice.wide)*(1-round);
      const open=unit(voice.open)*(1-s);
      v[I.jawOpen]=unit(v[I.jawOpen]+strength*gap*(.14*open*(1-gap)-.08*s));
      v[I.mouthFunnel]=unit(v[I.mouthFunnel]*(1+.21*round*strength));
      v[I.mouthPucker]=unit(v[I.mouthPucker]*(1+.11*round*strength));
      const spread=1+strength*(.18*wide+.08*s);
      v[I.mouthStretchLeft]=unit(v[I.mouthStretchLeft]*spread);
      v[I.mouthStretchRight]=unit(v[I.mouthStretchRight]*spread);
    }
    // Keep small asymmetries and winks. Give a measured expression extra
    // shape only when neighbouring features agree. Never opens a mouth,
    // creates a blink or supplies a signal to the gesture detector.
    function contour(v, dt, phone, talking) {
      const ramp=(a,b,x)=>{const u=unit((x-a)/(b-a));return u*u*(3-2*u)};
      const pair=(a,b)=>(v[a]+v[b])*.5;
      const smooth=(i,cue)=>{
        const y=accents[i];
        return accents[i]=y+(cue-y)*(1-Math.exp(-dt*(cue>y?24:14)));
      };
      const add=(i,g)=>{v[i]=unit(v[i]+g*v[i]*(1-v[i]))};
      const up=pair(I.browOuterUpLeft,I.browOuterUpRight);
      const blink=Math.max(v[I.eyeBlinkLeft],v[I.eyeBlinkRight]);
      const [gS,gJ,gW,gA]=stageGrade;      // GRADED STRENGTH: each accent scaled by how hard the actor really is doing it
      const smile=gJ*smooth(0,ramp(.13,.55,pair(I.mouthSmileLeft,I.mouthSmileRight))*
        ramp(.05,.36,pair(I.cheekSquintLeft,I.cheekSquintRight)));
      const frown=gS*smooth(1,ramp(.09,.5,pair(I.mouthFrownLeft,I.mouthFrownRight))*
        ramp(.06,.4,v[I.browInnerUp]));
      const wide=gW*smooth(2,ramp(.12,.52,up)*ramp(.14,.55,v[I.browInnerUp])*
        ramp(.1,.55,Math.max(v[I.mouthFunnel],v[I.jawOpen],pair(I.eyeWideLeft,I.eyeWideRight))));
      const press=gA*smooth(3,ramp(.14,.53,pair(I.browDownLeft,I.browDownRight))*
        ramp(.08,.51,Math.max(pair(I.mouthPressLeft,I.mouthPressRight),pair(I.noseSneerLeft,I.noseSneerRight))));
      add(I.mouthSmileLeft,.52*smile);add(I.mouthSmileRight,.52*smile);
      add(I.cheekSquintLeft,.46*smile);add(I.cheekSquintRight,.46*smile);
      add(I.mouthFrownLeft,.62*frown);add(I.mouthFrownRight,.62*frown);
      add(I.browInnerUp,.46*Math.max(wide,frown));
      add(I.browOuterUpLeft,.42*wide);add(I.browOuterUpRight,.42*wide);
      add(I.eyeWideLeft,.53*wide*(1-blink));add(I.eyeWideRight,.53*wide*(1-blink));
      add(I.browDownLeft,.54*press);add(I.browDownRight,.54*press);
      add(I.noseSneerLeft,.32*press);add(I.noseSneerRight,.32*press);
      if(!phone)return;
      // MediaPipe often supplies no direct frown, even on a strong pout.
      // The named signal already restores calibrated corner travel from
      // the mesh. Require both corners and the inner brow before adding
      // weight. Leave a neutral mouth, a unilateral smirk and speech alone.
      const corner=Math.min(v[I.mouthFrownLeft],v[I.mouthFrownRight]);
      const grin=Math.min(v[I.mouthSmileLeft],v[I.mouthSmileRight]);
      const gap=visibleGap(v);
      const round=Math.max(v[I.mouthPucker],v[I.mouthFunnel]);
      // A closed, downturned pout often includes lip rounding. A rounded
      // vowel has an actual opening and must keep its spoken shape.
      const pout=ramp(.14,.34,corner)*ramp(.12,.31,v[I.browInnerUp])*(1-ramp(.02,.10,gap));
      const quiet=talking?0:(1-ramp(.065,.20,gap))*(1-ramp(.10,.32,round)*(1-pout));
      const sad=gS*smooth(4,quiet*ramp(.10,.32,corner)*ramp(.065,.25,v[I.browInnerUp])*
        (1-ramp(.055,.23,Math.max(v[I.mouthSmileLeft],v[I.mouthSmileRight])))*
        (1-ramp(.11,.40,up)));
      const glad=gJ*smooth(5,quiet*ramp(.11,.37,grin)*ramp(.045,.23,
        pair(I.cheekSquintLeft,I.cheekSquintRight))*(1-ramp(.1,.34,corner)));
      const alert=gW*smooth(6,ramp(.095,.32,up)*ramp(.11,.32,v[I.browInnerUp])*
        ramp(.095,.37,Math.max(gap,pair(I.eyeWideLeft,I.eyeWideRight))));
      const stern=gA*smooth(7,ramp(.13,.36,Math.min(v[I.browDownLeft],v[I.browDownRight]))*
        ramp(.09,.32,Math.max(pair(I.mouthPressLeft,I.mouthPressRight),
          pair(I.noseSneerLeft,I.noseSneerRight)))*(1-ramp(.13,.35,grin)));
      // Multiplicative accents have zero gain at rest and full scale.
      // Recheck the mouth gate after smoothing so an incoming syllable
      // keeps its original shape on the very first frame.
      for(const k of [I.mouthFrownLeft,I.mouthFrownRight])add(k,1.95*sad*quiet/(1+1.2*v[k]));
      for(const k of [I.mouthSmileLeft,I.mouthSmileRight])add(k,.85*glad*quiet*ramp(.13,.57,grin));
      for(const k of [I.cheekSquintLeft,I.cheekSquintRight])add(k,.89*glad*(1-blink));
      add(I.browInnerUp,1.86*Math.max(sad,alert));
      // A lifted cheek can be mistaken for a scowl. Relax only a
      // bilateral, cheek-supported smile and retain any intentional wink.
      const beam=smile*ramp(.23,.72,grin)*(1-ramp(.1,.43,corner));
      for(const k of [I.browDownLeft,I.browDownRight])v[k]*=1-.82*beam;
      for(const k of [I.browOuterUpLeft,I.browOuterUpRight])v[k]=Math.max(v[k],.69*beam);
      for(const k of [I.noseSneerLeft,I.noseSneerRight])v[k]*=1-.54*beam;
      v[I.cheekPuff]*=1-.77*beam;
      v[I.browInnerUp]=Math.max(v[I.browInnerUp],.52*beam);
      // Follow the cheek into the lower lid. Do not simulate a blink or
      // impose a squint on a smile if the host is intentionally wide-eyed.
      const lifted=beam*(1-ramp(.29,.70,pair(I.eyeWideLeft,I.eyeWideRight)));
      for(const k of [I.eyeSquintLeft,I.eyeSquintRight])add(k,1.30*lifted);
      for(const k of [I.eyeWideLeft,I.eyeWideRight])v[k]*=1-.65*Math.max(lifted,sad);
      for(const k of [I.browOuterUpLeft,I.browOuterUpRight])add(k,1.1*alert);
      for(const k of [I.eyeWideLeft,I.eyeWideRight])add(k,1.05*alert*(1-blink));
      for(const k of [I.browDownLeft,I.browDownRight])add(k,1.16*stern);
      for(const k of [I.noseSneerLeft,I.noseSneerRight])add(k,.64*stern*quiet);
    }
    // The lens already follows a damped, displayed head. After a short
    // acquisition, move just the eight iris shapes directly with that head.
    // Keep normal eye movement for cuts, gifts, gestures and unlocked gaze.
    let lockSince=null;
    const towards=(k,value,gain)=>{bs[k]+=(unit(value)-bs[k])*gain;};
    function alignIris(aim,t){
      if(!aim||face.source==='idle'){lockSince=null;return;}
      lockSince??=t;
      const u=unit((t-Math.max(lockSince,recoveredAt))/128);
      const gain=u*u*(3-2*u);
      // Equal distances in the sculpt. The outward key travels .030 and
      // the inward one .026, and both eyes turn as a pair toward the lens.
      const {x,y}=aim,out=.026/.030;
      towards(I.eyeLookOutLeft,x*out,gain);towards(I.eyeLookInRight,x,gain);
      towards(I.eyeLookOutRight,-x*out,gain);towards(I.eyeLookInLeft,-x,gain);
      towards(I.eyeLookUpLeft,y,gain);towards(I.eyeLookUpRight,y,gain);
      towards(I.eyeLookDownLeft,-y,gain);towards(I.eyeLookDownRight,-y,gain);
    }
    // MediaPipe's four directional scores are independent per eye. Low
    // lids can score as a strong downward look even when the measured
    // irises are centred. A shared aim is appropriate for this fixed
    // viewing distance. Each iris still keeps its own lid and blink.
    function followIris(v,eyes){
      const rawX=.5*(v[I.eyeLookOutLeft]+v[I.eyeLookInRight]-v[I.eyeLookInLeft]-v[I.eyeLookOutRight]);
      const rawY=.5*(v[I.eyeLookUpLeft]+v[I.eyeLookUpRight]-v[I.eyeLookDownLeft]-v[I.eyeLookDownRight]);
      const iris=eyes.gaze;
      // Preserve the small saccades lost to the rest-position shift.
      const x=(activeRest?rawX:.76*rawX+.24*iris[0])*(hero.id==='cat07'?1.065:1.11);
      const y=activeRest?rawY:.09*rawY+.85*iris[1];
      const out=.026/.030;
      v[I.eyeLookOutLeft]=unit(x*out);v[I.eyeLookInRight]=unit(x);
      v[I.eyeLookOutRight]=unit(-x*out);v[I.eyeLookInLeft]=unit(-x);
      v[I.eyeLookUpLeft]=v[I.eyeLookUpRight]=unit(y);
      v[I.eyeLookDownLeft]=v[I.eyeLookDownRight]=unit(-y);
    }
    let p = null;
    const face = {
      driver, bs, ms: 0, source: 'idle', pictureSample: null, expressionMeters:null,
      tongue() {
        const t=performance.now();
        if(!hero.presented||t-tongueAt<1150||busyMouth())return false;
        tongueAt=t;return true;
      },
      performanceSample,performanceAt:timing.performanceAt,
      set(params) { p = params; },
      reset() {
        clearStage();resetRange();face.expressionMeters=null;stillOn=false;blinkAt=blinkSeen=-Infinity;
        tongueAt=-Infinity;
        if(hero.tipCurl)hero.tipCurl.influence=0;
        face.pictureSample=null;
        bs.fill(0); target.fill(0); raw.fill(0); last = recoveredAt = lostAt = gapStamp = -Infinity;
        timing.reset();lockSince=null;clearCover();correction=null;lipGap=null;waitingSince=null;
        head = null; fid = Fid.create(); springs = Morph.rig();
        source = ''; profile = 1; calibration = null; clearView(); accents.fill(0);
        priorGap=null; lastMovement=-Infinity;
        hero.secondary?.reset();
        hero.lowerBody?.reset();
      },
      // Wire scores start with _neutral. Fidelity removes it and puts tongueOut last.
      // A guessed tongue would jut through closed lips, so use only a measured channel.
      feed(f) {
        const t=performance.now(),stamp=timing.rawSample(f,t);
        if(!stamp)return;
        const pair=timing.performanceAt(t);
        // The detector can find landmarks and still reject that exposure
        // for invalid geometry or a bad transform. Its binary copy must not
        // undo a paired loss. Standalone legacy packets remain usable.
        if(!finite(f?.bs,52)||(pair?.captured===stamp.captured&&!pair.face)){
          if(lostAt===-Infinity)lostAt=t;
          return;
        }
        const camera = f.source==='webcam' ? 'webcam' : f.source==='phone' ? 'phone' : 'legacy';
        const companion=pair?.captured===stamp.captured?pair.face:null;
        const flip=companion?.reflected;
        const sensor=typeof flip==='boolean'?flip:source===camera?pictureFlipped:null;
        const family=companion?.viewKind||(source===camera?viewKind:'');
        const run=Number.isSafeInteger(companion?.viewRun)?companion.viewRun:source===camera?viewRun:null;
        const skip=companion?companion.skipRest===true:source===camera&&skipRest;
        const fit=G.RVHostRest?.get(profile,camera)||null;
        const saved=skip||fit?.family&&family&&family!==fit.family?null:fit;
        // A raw OBS, display, or device packet is always tagged "webcam".
        // Do not carry filters through a cut merely because the tag agrees.
        const cut=source!==camera||pictureFlipped!==sensor||viewKind!==family||viewRun!==run;
        // Resuming the larger packets is not a lost face when the same camera
        // has kept the lips moving through its compact stream.
        const flowing=!cut&&calibration===saved&&face.source==='perf'&&
          Number.isFinite(face.pictureSample)&&t-face.pictureSample<145;
        if(stamp.restart||cut||calibration!==saved||stamp.captured-last>260){
          if(source&&cut){clearCover();tongueAt=-Infinity;}
          if(cut||calibration!==saved)resetRange();
          fid=Fid.create();pictureFlipped=sensor;viewKind=family;viewRun=run;
          activeRest=restInView(saved,sensor);
          restCount=sealWidth=sealUpper=0;sealLine=null;
          if(activeRest)fid.setCalibration(activeRest);
          source=camera; calibration=saved; last=-Infinity; head=null; accents.fill(0);
          clearStage();
          priorGap=null; lastMovement=gapStamp=-Infinity;if(!flowing)recoveredAt=t;
        }
        skipRest=skip;
        const occluded=stamp.captured<=heldUntil,mesh=finite(f.lm,1434)?f.lm:null;
        if(occluded){
          // Do not feed the hand's silhouette to the cheek/nose fusion
          // or let contaminated lip scores wind up their adaptive filters.
          safeScores.set(f.bs);
          for(const i of lower)if(i<51)safeScores[i+1]=activeRest?.rest[i]||0;
        }
        const out = fid.feed(camera==='legacy' ? 'phone' : camera, stamp.captured / 1000, {
          scores: occluded?safeScores:f.bs, mat: finite(f.mat, 16) ? f.mat : null, mesh: occluded?null:mesh,
          w: f.w, h: f.h, found: true, tongueOut: occluded?0:unit(f.tongueOut)
        });
        if (!out || !finite(out.bs, 52)) return;
        if(!flowing && lostAt!==-Infinity && t-lostAt>72)recoveredAt=t;
        lostAt=-Infinity;raw.set(out.bs);head=out.head;last=stamp.captured;
        correction=pair?.captured===last?pair.face:null;waitingSince=null;
        lipGap=occluded?null:readLips(mesh,f.w,f.h);
        lidCap[I.eyeBlinkLeft]=lidCap[I.eyeBlinkRight]=1;
        if(mesh){
          guardLid(mesh,f.w,f.h,I.eyeBlinkRight,33,133,159,145);
          guardLid(mesh,f.w,f.h,I.eyeBlinkLeft,263,362,386,374);
        }
      },
      head() {
        const t=performance.now();
        // Explicit loss uses the head animator's calibrated glide, never a
        // one-frame jump back to the last absolute camera rotation.
        return t-last<220&&lostAt===-Infinity?head:null;
      },
      apply(weights) { applyPose(weights || bs); },
      update(t, dt, avatar, perf, manual, reaction, voice, aim, reading) {
        G.RVHostRest?.read(avatar.hostRest);
        if(profile!==(avatar.hostProfile||1)){
          tongueAt=-Infinity;
          profile=avatar.hostProfile||1;source='';calibration=null;clearView();lockSince=null;
          resetRange();clearStage();face.expressionMeters=null;
          head=null;last=lostAt=lastMovement=gapStamp=-Infinity;priorGap=null;
          clearCover();raw.fill(0);target.fill(0);accents.fill(0);correction=null;lipGap=null;waitingSince=null;
        }
        const start=performance.now(),named=perf?.face?.bs;
        // A slow phone must not alternate between two calibrated faces
        // within one exposure. Match the exact local capture assigned by
        // faceClock, subject to its 340 ms age cap. A newer named frame
        // cannot extend a missing raw stream. Speech stays short-lived.
        const paired=named && perf.captured===last && timing.performanceAt(start)===perf;
        // The relay may shed larger binary packets while the compact face
        // still arrives. Allow one short arrival window, then follow the
        // newer named face rather than freezing a wink or a vowel.
        const behind=named&&perf.captured>last&&waitingSince!==null&&start-waitingSince>=27;
        // A deliberate Android scores-only frame has no pending mesh.
        const direct=!perf?.face?.scoreOnly&&!behind&&(start-last<220||paired)&&(lostAt===-Infinity||start-lostAt<72);
        const seconds = Math.min(0.1, Math.max(0, dt / 1000));
        let emotionLive=false,compactSeal=false;
        // A seal belongs to the exposure until it expires. Removing it
        // while that same sample is held reopens a mouth during a stall.
        const sealedNow=named&&perf.face.lipSeal===true&&!perf.face.scoreOnly&&
          Number.isFinite(perf.face.lm?.mouthOpen)&&Number.isFinite(perf.face.lm?.lipPress);
        {
          // Raw frames are unmirrored. The named fallback already uses SCREEN sides,
          // so the avatar's anatomical left is always the screen's right.
          if (direct) {
            const mirrored=typeof correction?.mirror==='boolean'?correction.mirror:avatar.mirror;
            for (let k = 0; k < 52; k++) target[k] = unit(raw[mirrored ? other[k] : k]);
            useLandmarks(correction,mirrored,true);
            if(last>heldUntil){
              // Keep the raw pose during its arrival window. A newer
              // confirmed seal on this same camera can close the lips now.
              compactSeal=sealedNow&&perf.captured>last&&start-perf.captured<145&&
                viewKind===perf.face.viewKind&&
                viewRun===(perf.face.viewRun??null);
              if(compactSeal)articulate(null,perf.face,false,compactSeal);
              else articulate(lipGap,correction,true);
            }
            face.source = 'fidelity';
          } else if (named) {
            for (let k = 0; k < 52; k++) target[k] = unit(named[names[other[k]]]);
            useLandmarks(perf.face,avatar.mirror,false);
            if(perf.captured>heldUntil){
              compactSeal=sealedNow;
              articulate(null,perf.face,false,compactSeal);
            }
            face.source = 'perf';
          } else {
            target.fill(0);
            target[I.eyeBlinkLeft] = unit(1 - p.eyeR_open); target[I.eyeBlinkRight] = unit(1 - p.eyeL_open);
            // No camera evidence. Keep the lips together even in loud music.
            target[I.jawOpen] = 0;
            face.source = 'idle';
          }
          const stamp=direct?last:named?perf.captured:-Infinity;
          face.pictureSample=Number.isFinite(stamp)?stamp:null;
          const occluded=cover(start,stamp);
          if(!occluded&&(direct||named))remember(stamp);
          // Only a confirmed, sustained look at chat with two physically
          // open lids. The signal's rolling maximum spans a short blink, so
          // use this specific exposure's clearance, not that held maximum.
          const eyes=direct?correction:perf?.face;
          if(!manual&&reading>0&&start-stamp<160&&eyes?.clearance>0&&
            eyes.blink?.[0]>.7&&eyes.blink?.[1]>.7&&eyes.gaze?.[1]<-.55&&
            !reaction?.brace&&!reaction?.flinch&&!reaction?.shock){
            const w=unit(reading)*unit(eyes.clearance);
            for(const k of [I.eyeBlinkRight,I.eyeBlinkLeft]){
              target[k]-=Math.max(0,target[k]-.38)*w;
            }
          }
          try { G.RVSmooth?.pre(target); } catch (_) { /* strength from the accented scores alone */ }   // TRACK GUARD: the scores as tracked, before the accents below lift a 0.25 to 0.7
          const phone=direct?source==='phone':!!named&&perf.face.viewKind==='phone';
          const measuredBrow=target[I.browDownLeft]-target[I.browDownRight];
          const measuredSneer=target[I.noseSneerLeft]-target[I.noseSneerRight];
          const measuredFrown=target[I.mouthFrownLeft]-target[I.mouthFrownRight];
          gradeStage(target,avatar.expressionRange==='bold');      // GRADED STRENGTH: how hard, before any accent
          if (!manual&&!occluded&&(direct||phone))
            contour(target,seconds,phone,voice?.talking===true||start-lastMovement<195);
          else accents.fill(0);
          // The mic can accent a measured vowel, never an authored mouth pose.
          if (manual!=='shout' && direct && lostAt===-Infinity && start-last<145 && !occluded) speech(target,t,voice);
          else { priorGap=null; lastMovement=-Infinity; }
          const stage=avatar.expressionRange==='stage'||avatar.expressionRange==='bold'||
            (!avatar.expressionRange&&avatar.expressionStage===true);
          const live=!manual&&!occluded&&(direct||named)&&start-stamp<180&&
            start-tongueAt>=1070&&!busyMouth()&&!(reaction?.flinch>.02||reaction?.shock>.02);
          // A current compact-only face can recover after a miss without
          // waiting for a future binary packet to reset the raw loss clock.
          emotionLive=!!live&&(!direct||lostAt===-Infinity);
          if(live&&(stage||avatar.fitExpressions===true))fitRange(target,stamp,avatar.fitExpressions===true,seconds);
          if(stage&&live){ try { G.RVSmooth?.raw(target); } catch (_) { /* no composite this frame */ } }      // TRACK GUARD: how hard the actor is really doing it
          softSmile=avatar.stageSmile==='soft';
          if(stage&&live)
            readStage(target,seconds,voice?.talking===true||start-lastMovement<195,eyes?.lm,avatar.expressionRange==='bold',direct?lipGap?.line:null);
          else if(stageVisible)clearStage();
          // TRACK GUARD readable lift: a slight smile, one raised brow and a nose wrinkle read at phone size. Stage and Bold only.
          if(stage&&live){
            // Composite reactions may lift the cheeks, corners, brows and
            // lids, but must never open a sealed smile or overwrite a vowel.
            const jaw=target[I.jawOpen],funnel=target[I.mouthFunnel];
            const left=target[I.mouthUpperUpLeft],right=target[I.mouthUpperUpRight];
            try { G.RVSmooth?.lift(target,I,hero.id); } catch (_) { /* the Stage face as it is */ }
            target[I.jawOpen]=jaw;target[I.mouthFunnel]=funnel;
            target[I.mouthUpperUpLeft]=left;target[I.mouthUpperUpRight]=right;
            keepSide(I.browDownLeft,I.browDownRight,measuredBrow);
            keepSide(I.noseSneerLeft,I.noseSneerRight,measuredSneer);
            keepSide(I.mouthFrownLeft,I.mouthFrownRight,measuredFrown);
          }
          if(G.RVLiveSpeech)G.RVLiveSpeech.apply(hero.id,target,I,{live,stamp,now:start,phone,mode:avatar.expressionRange});
          // Optional per-host speech size. Natural leaves every weight as it is.
          if(G.RVSpeechSize&&avatar.speechSize)G.RVSpeechSize.apply(hero.id,target,I,{size:avatar.speechSize,stamp,now:start,
            live:manual!=='shout'&&!occluded&&(direct||named)&&start-tongueAt>=1070&&!busyMouth()&&!(reaction?.flinch>.02||reaction?.shock>.02)});
          if ((manual||'')!==poseName) { poseName=manual||''; poseAt=start; poseFrom.set(bs); }
          if (manual) expression(manual, target, I, articulation, gaze, smooth((start-poseAt)/POSE_MS));
          if (avatar.eyes !== false || (!direct && !named) || reaction?.look > .02) {
            target[I.eyeLookOutLeft] = target[I.eyeLookInRight] = unit(p.gazeX);
            target[I.eyeLookInLeft] = target[I.eyeLookOutRight] = unit(-p.gazeX);
            target[I.eyeLookUpLeft] = target[I.eyeLookUpRight] = unit(p.gazeY);
            target[I.eyeLookDownLeft] = target[I.eyeLookDownRight] = unit(-p.gazeY);
          } else if(!manual&&direct&&finite(eyes?.gaze,2))followIris(target,eyes);
          if (!manual && reaction) {
            // The original painted expressions modify the drawn face, so
            // translate their short impact cues onto tracked Faceit channels.
            const brace=unit(reaction.brace), shock=unit(reaction.shock), hit=unit(reaction.flinch);
            target[I.browInnerUp] = Math.max(target[I.browInnerUp],.37*brace,.73*shock);
            // On the live stage the brow, lids and head sell the impact.
            // Never manufacture a vowel, split a lip seal or erase a blink.
            if(!reaction.stage)target[I.jawOpen] = Math.max(target[I.jawOpen],.39*shock);
            const joy=unit(reaction.joy);
            if(joy>0){
              const conflict=Math.max(target[I.mouthFrownLeft],target[I.mouthFrownRight],
                target[I.mouthPucker],target[I.mouthFunnel],target[I.mouthPressLeft],target[I.mouthPressRight]);
              const warmth=joy*unit((.44-conflict)/.34);
              const gap=unit(target[I.jawOpen]-target[I.mouthClose]);
              const smile=(occluded||voice?.talking||t-lastMovement<195) ? 0 : warmth*unit((.16-gap)/.13);
              const cat=hero.id==='cat07';
              target[I.mouthSmileLeft]=Math.max(target[I.mouthSmileLeft],(cat ? .48 : .54)*smile);
              target[I.mouthSmileRight]=Math.max(target[I.mouthSmileRight],(cat ? .48 : .31)*smile);
              target[I.browOuterUpLeft]=Math.max(target[I.browOuterUpLeft],(cat ? .19 : .4)*warmth);
              target[I.browOuterUpRight]=Math.max(target[I.browOuterUpRight],(cat ? .19 : .11)*warmth);
              for(const side of ['Left','Right']){
                const cheek=I['cheekSquint'+side];
                target[cheek]=Math.max(target[cheek],.32*warmth*(1-target[I['eyeWide'+side]]));
              }
            }
            for (const side of ['Left','Right']) {
              const wide=I['eyeWide'+side],blink=I['eyeBlink'+side],squint=I['eyeSquint'+side];
              const room=reaction.stage ? 1-target[squint] : 1;
              target[wide]=Math.max(target[wide],.22*brace*room,.64*shock*room);
              target[blink]=Math.max(target[blink],.92*hit);
              target[squint]=Math.max(target[squint],.36*hit);
            }
          }
          steady(target,seconds,!manual&&!occluded&&(direct||!!named)&&start-recoveredAt>130);
          target[I.tongueOut] *= unit((target[I.jawOpen] - 0.17) / 0.28) * 0.6;
          target[I.eyeWideLeft] *= 1 - target[I.eyeBlinkLeft];
          target[I.eyeWideRight] *= 1 - target[I.eyeBlinkRight];
        }
        const speed=18+24*unit((start-recoveredAt)/135);
        const trackingEase=1-Math.exp(-seconds*(face.source==='idle'?13:speed));
        const ease=manual?1-Math.exp(-seconds*18):trackingEase;
        // .80 of a real closure in 1/60 second at every refresh rate.
        const lidEase=1-Math.exp(-seconds*96.57);
        const sealed=target[I.jawOpen]-target[I.mouthClose]<.005;
        // Compact samples may skip the narrowing just before a seal.
        // Spread that last step over two display frames at 60 Hz.
        const closingSpeed=compactSeal?88:126;
        const lipEase=face.source==='idle'||manual==='shout'||start-recoveredAt<130
          ?trackingEase:1-Math.exp(-seconds*(sealed?closingSpeed:72));
        // A board press blends in and out over POSE_MS on an ease-in-out. Lip sync, lids and gaze keep their own speed.
        const posing=start-poseAt<POSE_MS, poseMix=smooth((start-poseAt)/POSE_MS);
        for (let k = 0; k < 52; k++) {
          const blink = (k === I.eyeBlinkLeft || k === I.eyeBlinkRight) && target[k] > bs[k];
          const speaking=articulation[k]&&manual!=='shout';
          const driven=gaze[k]||k===I.eyeBlinkLeft||k===I.eyeBlinkRight;
          if (posing&&!blink&&!speaking&&!driven) bs[k]=poseFrom[k]+(target[k]-poseFrom[k])*poseMix;
          else bs[k] += (target[k] - bs[k]) * (blink ? lidEase : speaking ? lipEase : driven ? trackingEase : ease);
          if (bs[k] < 0.001) bs[k] = 0;
        }
        alignIris(aim,start);
        // TRACK GUARD: a clear expression held on a live face is named (window.RVFaceEmotion, 'rv-face-emotion');
        // with Magic: Auto on it also asks for the matching flourish. Reads the shown weights, changes none.
        try { G.RVSmooth?.face(n=>bs[I[n]]||0,start,hero.id,emotionLive,voice?.talking===true&&start-lastMovement<195); } catch (_) { /* the face as it is */ }
        const parts = springs.step(seconds, bs);
        // Ear bases belong exclusively to the expression rig. The hat and
        // attached emblem stay rigid. Loose ear tips use separate child bones.
        parts.hat = 0;
        // The authored drop changes the entire rabbit ear silhouette. Fade
        // out the small brow-driven base tilt along with its tip springs.
        const gain = hero.secondary?.earGain ?? 1;
        parts.earL *= gain; parts.earR *= gain;
        const finalPose=G.RVHostGuests?.expression?.(hero,bs,I,manual)||bs;
        if(manual||start<=heldUntil)tongueAt=-Infinity;
        applyPose(G.RVHostKiss?.expression(hero,finalPose,I,manual)||finalPose, parts, start);
        face.expressionMeters=avatar.fitExpressions===true&&face.pictureSample!==null&&start-face.pictureSample<180&&
          (lostAt===-Infinity||(!direct&&named))&&!manual&&start>heldUntil?meters():null;
        hero.secondary?.step(seconds, bs, I);
        face.ms = performance.now() - start;
      }
    };
    return face;
  }

  // Retain the artist's actual hands. The tracker owns the pose label.
  // The rendered fingers follow measured joints in their authored axes.
  function nativeHands(hero, B) {
    const logic = G.VTHands3D?.logic;
    if (!logic || !hero.body) return null;
    const V=B.Vector3, Q=B.Quaternion, rad=Math.PI/180, hands=[];
    const rotate=(q,v)=>v.rotateByQuaternionToRef(q,new V());
    // Build one contact pose from the exported pad markers in wrist space.
    // Flex the last two joints until the reach fits, then aim the first one.
    // All of this is bind-time only, before Babylon's root reflection.
    function contact(d,point) {
      if(!d.tip)return null;
      const [a,b,c]=d.joints, aim=point.subtract(a.node.position), reach=aim.length();
      if(!(reach>.4*d.len && reach<d.len))return null;
      let lo=0,hi=1,mid,end,ray;
      for(let n=0;n<10;n++){
        const k=(lo+hi)*.5;
        mid=b.rest.multiply(Q.RotationAxis(B.Axis.X,b.max*k));
        end=c.rest.multiply(Q.RotationAxis(B.Axis.X,c.max*k));
        const tail=c.node.position.add(rotate(end,d.tip));
        ray=rotate(a.rest,b.node.position.add(rotate(mid,tail)));
        if(ray.length()>reach)lo=k;else hi=k;
      }
      if(Math.abs(ray.length()-reach)>.04*d.len)return null;
      const turn=Q.FromUnitVectorsToRef(ray.normalize(),aim.normalize(),new Q());
      return [turn.multiply(a.rest),mid,end];
    }
    for (const s of ['l', 'r']) {
      const source=hero.body.hands[s], wrist=source.node, digits=[];
      const forward=V.FromArray(source.fLocal).normalize(), palm=V.FromArray(source.nLocal).normalize();
      const across=V.Cross(palm,forward).normalize();
      const index=hero.node(wrist.name+'Index1'), little=hero.node(wrist.name+'Pinky1');
      if(!index||!little||across.lengthSquared()<.5)continue;
      const sign=V.Dot(across,index.position.subtract(little.position))<0?-1:1;
      const outward=across.scale(sign);
      ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].forEach((finger, i) => {
        const joints=[];
        let parent=wrist,orientation=Q.Identity();
        for (let n = 1; n <= 3; n++) {
          const node = hero.node(wrist.name + finger + n);
          if (!node || node.parent!==parent) return;
          const rest=node.rotationQuaternion.clone();
          orientation=orientation.multiply(rest);
          // These rigs aim +Y down each phalanx. Verify which local X
          // rotation bends toward the palm (+Z) separately for every joint.
          const bend=V.Dot(rotate(orientation,B.Axis.Z),palm)<0?-1:1;
          const degrees = (i === 0 ? [23, 40, 38] : [67, 86, 54])[n - 1];
          joints.push({node,max:bend*degrees*rad,rest});
          parent=node;
        }
        const axis=rotate(joints[0].rest,joints[1].node.position);
        const yaw=Math.atan2(V.Dot(axis,outward),V.Dot(axis,forward));
        const pad=i<2&&hero.node('RV_'+finger+'Tip.'+(wrist.name==='LeftHand'?'L':'R'));
        const tip=pad?.parent===parent?pad.position:null;
        const len=axis.length()+joints[2].node.position.length()+(tip?.length()||0);
        digits.push({joints,i,yaw,tip,len});
      });
      const [thumb,pointer]=digits;
      if(thumb?.tip&&pointer?.tip&&thumb.i===0&&pointer.i===1){
        const base=thumb.joints[0].node.position;
        const toward=index.position.add(outward.scale(.15*pointer.len)).add(palm.scale(.81*pointer.len)).subtract(base);
        const meet=base.add(toward.scale(Math.min(1,.93*thumb.len/Math.max(1e-6,toward.length()))));
        const pad=forward.scale(.012*pointer.len);
        const t=contact(thumb,meet.subtract(pad)),p=contact(pointer,meet.add(pad));
        if(t&&p){thumb.contact=t;pointer.contact=p;}
      }
      if (digits.length) hands.push({s,digits,palm,sign,stamp:-Infinity,missedAt:-Infinity,seen:-Infinity,accepted:-Infinity,sample:null});
    }
    if (!hands.length) return null;
    const soft=x=>{const t=unit(x);return t*t*(3-2*t);};
    // BODY2 PASS 2: the hand of a seated performer at rest (fingers together, gently curled, the little finger most).
    const LAP_HAND={curl:[.3,.32,.4,.48,.56],spread:-.12,thumbOut:.12,floor:[.1,.14,.18,.22,.27]};
    // A TRACKED hand (observed) is drawn exactly as measured (a pinch, fist, open hand or peace stays his);
    // only a hand not clearly seen is relaxed.
    function relaxedShare(s,observed){
      return G.RVNaturalBody?.on===false||observed?0:1;
    }
    const fanMin=[0,0,0,-15,-27],fanMax=[0,23,0,0,-1];
    const clampFan=(i,y)=>Math.max(fanMin[i],Math.min(fanMax[i],y));
    const bend=new Q(),fan=new Q(),base=new Q(),goal=new Q(),mixed=new Q();
    return {
      update(perf, t, dt) {
        for (const h of hands) {
          // One hand capture is repeated on many face frames. Never count
          // those copies as more evidence for a pose or renew a lost hand.
          const raw=perf?.hands?.[h.s], stamp=raw?.at??perf?.hands?.at??perf?.body?.at??perf?.at;
          const observedAt=perf?.hands&&Object.hasOwn(perf.hands,'observedAt')?perf.hands.observedAt:perf?.hands?.at;
          const mark=raw?stamp:observedAt;
          const floor=Math.max(h.stamp,h.missedAt);
          if(Number.isFinite(mark)&&mark>=0&&mark!==h.stamp&&mark!==h.missedAt){
            // Measure age in the same clock as the driven arm. A delayed
            // face packet must never close the fingers on a newer miss.
            const captured=G.VTBody.captureTime(perf,mark,t);
            if(Number.isFinite(captured)&&captured<=t&&captured>h.accepted&&t-captured<430){
              const rebased=mark<floor&&t-h.accepted>620;
              if(rebased){
                h.stamp=h.missedAt=h.seen=-Infinity;h.sample=null;
              }
              if(rebased||mark>floor){
                h.accepted=captured;
                if(raw&&!raw.ambiguous){
                  h.stamp=mark;h.seen=captured;h.sample=raw;
                }else{
                  h.missedAt=mark;
                }
              }
            }
          }
          if((!perf||t-h.seen>(h.missedAt>h.stamp?240:430))&&h.sample){
            h.sample=null;
          }
          const sample=h.sample,gp=!sample&&hero.body.gesture?.[h.s];
          const measured=Array.isArray(sample?.curl)&&sample.curl.length===5&&sample.curl.every(Number.isFinite);
          const confidence=sample?.conf??sample?.score??0;
          const observed=measured&&sample.whole===true&&confidence>=.62;
          // BODY2 PASS 2 (Dec 19 playtest: flat, splayed fingers at rest): with Natural body On a hand that is not
          // clearly seen, whose arm rests, or that lies low on the lap keeps a relaxed, slightly curled hand.
          const relax=sample?relaxedShare(h.s,observed):0, nat=G.RVNaturalBody?.on!==false&&!observed;   // nat: Natural body On AND not a tracked hand
          const detail=observed?soft((confidence-.62)/.19)*(1-relax):0;
          const joints=observed&&Array.isArray(sample.joints)&&sample.joints.length===19&&
            sample.joints.every(Number.isFinite)?sample.joints:null;
          // body-signal has already confirmed the label over successive
          // observations. No second hold on the rendered hand. During a
          // pinch only the pads change aim, the other three fingers remain
          // continuously driven by their own curls.
          const pinch=observed&&sample.pose!=='fist'&&sample.gap>=0?
            soft((.52-sample.gap)/.20)*soft((sample.open-.32)/.14):0;
          const pose=sample?.whole===false?null:sample?.pose||(gp?.w>.35?gp.pose:null);
          const target=h.target=logic.fingerTargets(sample,measured?null:pose,null,h.target);
          if(nat)for(let i=0;i<5;i++)target.curl[i]=Math.max(target.curl[i],LAP_HAND.floor[i]);   // never ruler-flat
          if(relax>0){
            for(let i=0;i<5;i++)target.curl[i]+=(LAP_HAND.curl[i]-target.curl[i])*relax;
            target.spread+=(LAP_HAND.spread-target.spread)*relax;
            target.thumbOut+=(LAP_HAND.thumbOut-target.thumbOut)*relax;
            target.vee*=1-relax;
          }
          const cue=observed&&Object.hasOwn(logic.POSES,pose)&&logic.POSES[pose];
          const opposition=measured&&Number.isFinite(sample.thumbOut)?
            soft((sample.thumbOut-.32)/.64):null;
          const rate=!sample ? .012 : sample.whole===false ? .018 : observed ? .044 : .028;
          const ease=1-Math.exp(-Math.min(100,Math.max(0,Number.isFinite(dt)?dt:16.7))*rate);
          for (const d of h.digits) {
            const i=d.i;
            let k=unit(target.curl[i]);
            if(cue&&i){
              // A small bias cleans up an intentional pose, never overriding
              // a disagreeing digit or straightening the thumb by label.
              const diff=cue.curl[i]-k;
              k+=diff*.29*detail*soft((.46-Math.abs(diff))/.31);
            }
            let yaw;
            if(!i){
              const opening=opposition===null?27+40*unit(target.thumbOut):(-7+72*opposition)*(1-relax)+(27+40*unit(target.thumbOut))*relax;
              yaw=(opening*(1-k)-20*k)*rad;
            }else{
              const vee=cue?.vee?soft((.42-Math.max(target.curl[1],target.curl[2]))/.3)*
                soft((Math.min(target.curl[3],target.curl[4])-.38)/.29):target.vee;
              yaw=(d.yaw*(.1+.9*unit(nat?Math.min(target.spread,.45):target.spread))+(i===1?12:i===2?-8:0)*vee*rad)*(1-k);   // BODY2 PASS 2: never fully splayed
              if(joints){
                // Measure relative to the middle finger. Limit convergence
                // to keep closely spaced fingers from crossing as they fold.
                const center=joints[16]*.32,rel=(joints[14+i]*.32-center);
                const degrees=clampFan(i,rel)+Math.max(-4,Math.min(4,center))*.52;
                yaw+=(degrees*rad-yaw)*.69*detail*soft((.79-k)/.63);
              }
            }
            Q.RotationAxisToRef(h.palm,h.sign*(yaw-d.yaw),fan);
            for(let n=0;n<3;n++){
              const j=d.joints[n],out=j.node.rotationQuaternion;
              let flex=k;
              if(joints){
                // Fit the independent knuckle and phalanx bends inside this
                // artist's curl limits. Keep a little tendon coupling at the
                // tip so one noisy joint cannot kink a straight finger.
                const bendSample=unit(joints[3*i+n]*.01);
                const follow=n===2 ? .61 : !i ? .72 : n ? .91 : .93;
                const angle=unit(k+follow*(bendSample-k));
                const coupled=n===2&&i?Math.min(angle,.23+.78*Math.max(k,unit(joints[3*i+1]*.01))):angle;
                flex=k+detail*(coupled-k);
              }
              Q.RotationAxisToRef(B.Axis.X,j.max*flex,bend);
              j.rest.multiplyToRef(bend,base);
              if(!n)fan.multiplyToRef(base,goal);else goal.copyFrom(base);
              if(pinch&&d.contact)Q.SlerpToRef(goal,d.contact[n],pinch,mixed);else mixed.copyFrom(goal);
              Q.SlerpToRef(out,mixed,ease,out);
              out.normalize();
            }
          }
        }
      }
    };
  }

  // Abort the local file read on a switch. Once Babylon starts decoding the
  // binary it owns those buffers, so let it finish and retire the unopened
  // container before the next character begins decoding.
  async function readModel(file, scene, B, signal) {
    const folder = 'assets/models/';
    if (!signal) return B.SceneLoader.LoadAssetContainerAsync(folder, file, scene);
    if (signal.aborted) return null;
    const response = await fetch(folder + file, { signal });
    if (!response.ok) throw Error('Model request failed (' + response.status + ')');
    const data = new Uint8Array(await response.arrayBuffer());
    if (signal.aborted) return null;
    return B.SceneLoader.LoadAssetContainerAsync(folder, data, scene, undefined, '.glb', file);
  }

  // One disabled container per selected model. Nothing can select a late
  // download or leave a partially constructed actor in the shared scene.
  async function load(id, scene, B, options = {}) {
    if (!enabled(id)) throw Error('Model not installed');
    const spec = { faceit: true, file: files[id], chain: ['Chest', 'Neck', 'Head'], share: [0.15, 0.25, 0.6] };
    const asset = await readModel(spec.file, scene, B, options.signal);
    if (!asset) return null;
    // PERF2 (Dec 19): the model is built over a few frames, not in one long turn while the old face is on air
    const breathe = () => new Promise(r => requestAnimationFrame(() => r()));
    let holder = null, lighting = null, disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      if (holder && current?.holder === holder) current = null;
      try { lighting?.dispose(); }
      finally {
        // This Babylon build clears the component arrays in dispose(), but
        // holds the container and its rootNodes until the scene goes away.
        try { asset.dispose(); }
        finally {
          asset.rootNodes.length = 0;
          holder?.dispose();
        }
      }
    }
    try {
      if (options.signal?.aborted) { dispose(); return null; }
      holder = new B.TransformNode(id + '-holder', scene);
      holder.setEnabled(false);
      const root = asset.meshes[0], skeleton = asset.skeletons[0], transformNodes = asset.transformNodes;
      if (!root || !skeleton || asset.cameras.length || asset.lights.length) throw Error('Expected a skinned character without cameras or lights');
      const meshes = asset.meshes.filter(m => m.getTotalVertices?.() > 0);
      const node = mapRig(asset, B);
      const need = ['Hips', ...spec.chain];
      for (const side of ['Left', 'Right']) for (const joint of ['Shoulder', 'Arm', 'ForeArm', 'Hand']) need.push(side + joint);
      for (const name of need) if (!node(name)) throw Error('Missing body joint ' + name);
      if (!node('Chest').isDescendantOf(node('Hips')) || !node('Neck').isDescendantOf(node('Chest')) || !node('Head').isDescendantOf(node('Neck')))
        throw Error('Check the Hips / Chest / Neck / Head chain');
      root.setEnabled(false);
      for (const m of meshes) { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; }
      for (const group of asset.animationGroups) group.stop();
      const idle = asset.animationGroups.find(g => g.name === 'RV_Idle' && g.to > g.from) || null;
      const nodes = spec.chain.map(node);
      const hero = { id, spec, root, holder, meshes, skeleton, transformNodes, node, nodes, idle, body: null, hands3d: null, dispose };
      if (idle) { idle.start(true); idle.pause(); idle.goToFrame(idle.from); }
      hero.rest = nodes.map(n => n.rotationQuaternion.clone());
      anchors(hero, B);
      fitUpperArch(hero, B);
      fitSpeechShapes(hero,B);
      fitEyeFocus(hero,B);
      fitLowerArch(hero, B);
      fitMuzzleNormals(hero,B);
      fitSpeechBoundaryNormals(hero,B);
      await breathe();
      if (options.signal?.aborted) { dispose(); return null; }
      hero.face = makeFace(hero);
      hero.secondary = G.RVHostSecondary?.create(hero, B) || null;
      if (options.body && G.VTBody) {
        await breathe();
        if (options.signal?.aborted) { dispose(); return null; }
        hero.body = G.VTBody.create(scene, hero, { gestures: options.gestures, fistSquash: 0, fistBulge: 0, openStretch: 0, restHands: hero.id === 'hatter15' });
        if (options.hands) hero.hands3d = nativeHands(hero, B);
        hero.lowerBody = G.RVLowerBody?.create(hero) || null;
        await breathe();
        if (options.signal?.aborted) { dispose(); return null; }
      }
      if (!enabled(id)) throw Error('Model no longer installed');
      // Keep the container hierarchy self-contained during its import.
      asset.addAllToScene();
      root.parent = holder;
      root.setEnabled(true);
      G.RVHostExtras?.bind(hero, scene, B);
      bindMorphs(hero, B); // after both face and wardrobe target references are bound
      const fitWrists = wristVolume(hero, B);
      lighting = portraitLighting(hero, scene, B, options.legacyLights || []);
      hero.lighting = lighting;
      hero.preparePortrait = (pulse,venue) => {
        for (const blend of hero.cpuMorphs) blend();
        fitWrists?.();
        lighting.tick(pulse,venue);
      };
      // PERF2: the glTF loader raises maxSimultaneousLights on EVERY material of the scene to the scene's light count
      // each time any model loads, so a parked host had its shaders made again in its first frame on stage (0.5-0.7 s).
      // A host's own material set is pinned above any count it will meet: the engine clamps it to its own limit, the
      // host is lit by its own four lights as before, and a later load leaves its shaders as they are.
      for (const m of hero.meshes) {
        const mat = m.material;
        for (const x of mat?.subMaterials || [mat]) if (x && typeof x.maxSimultaneousLights === 'number' && x.maxSimultaneousLights < 16) x.maxSimultaneousLights = 16;
      }
      hero.presented = false;
      return hero;
    } catch (e) {
      dispose(); throw e;
    }
  }

  G.RVFaceitHosts = {
    known, enabled, load,
    select(hero) {
      const next = hero?.spec.faceit ? hero : null;
      if (next === current) return;
      current?.face.reset();
      current?.lighting.enable(false);
      current = next;
      current?.lighting.enable(true);
    },
    performanceSample(frame,id) { return current?.id===id?current.face.performanceSample(frame):null; },
    face(frame) { if (current) current.face.feed(frame); }
  };
})(window);
