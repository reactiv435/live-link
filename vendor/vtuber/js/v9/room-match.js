// Vanish on a real camera paints a picture of the empty room over the host.
// This finds where that picture lies in what the camera shows now. A phone that
// was nudged, or that zooms a little when it focuses on a face, is followed, so
// the room does not jump. A phone that moved further, or another room, is not.
// Pictures are 48 x 84 fields of RGBA. Numbers only: nothing is drawn, kept or
// sent from here.
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVRoomMatch=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const {min,max,hypot,floor,abs}=Math,W=48,H=84,STILL=Object.freeze([0,0,0,0]);
  // SLIP: 4.5 % of the width. SOUR: shades that may be left, NOISY: shades that
  // mean nothing. EDGE: how much a field must differ from its neighbour before
  // it can tell that something moved; the glow of a lamp stays below that.
  // SHARE: how many of these edges the saved picture must have in the same
  // place. PULL: how much proof a shift, a zoom and a turn need. With little to
  // go by, the phone is taken to stand still.
  const SLIP=1.08,SOUR=5,NOISY=2,EDGE=4,SHARE=.6,PULL=[10,10,50000,50000];
  // One picture as w x h fields, red, green, blue and grey, softened a little,
  // so that less than one field can be seen.
  function soften(src,n,w,h){
    const a=new Float32Array(w*h*4),t=new Float32Array(w*h*4),r=w*4;
    for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++,o+=4){
      let p=0,q=0,b=0;for(let v=0;v<n;v++)for(let u=0;u<n;u++){const i=((y*n+v)*W+x*n+u)*4;p+=src[i];q+=src[i+1];b+=src[i+2];}
      a[o]=p/(n*n);a[o+1]=q/(n*n);a[o+2]=b/(n*n);a[o+3]=(a[o]+a[o+1]+a[o+2])/3;
    }
    for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++){const l=x?4:0,m=x<w-1?4:0;for(let j=0;j<4;j++,o++)t[o]=(a[o-l]+2*a[o]+a[o+m])/4;}
    for(let y=0,o=0;y<h;y++){const l=y?r:0,m=y<h-1?r:0;for(let x=0;x<r;x++,o++)a[o]=(t[o-l]+2*t[o]+t[o+m])/4;}
    return a;
  }
  // saved and now: the two pictures. h: where the host stands, in 360 x 640.
  // was: the last answer. It is kept until another one is clearly better, so a
  // raised arm does not move the room, and a phone that stands still costs little.
  // Gives {gain,fix}, today's light and where to look in the saved picture
  // (sideways, down, closer, turned, in 1/24 of the width), or null.
  // Every yield is a place to stop: the page does one small piece between two
  // pictures of the show, and no picture waits for the sums.
  function* find(saved,now,h,was){
    function* level(n){
      const w=W/n,hh=H/n,k=2/n,A=soften(saved,n,w,hh);yield;
      const B=soften(now,n,w,hh),r=w*4,m=7.5*n,all=[];yield;
      // Only what is beside and above the host, one field away because of the softening.
      for(let y=0;y<hh;y++){
        const py=(y+.5)*7.62*n,high=py<h.eye-1.3*h.faceH-m,half=(py>h.eye+.5*h.faceH-m?2:1.15)*h.faceW+m;
        if(high||py<518)for(let x=0;x<w;x++)if(high||abs((x+.5)*7.5*n-h.x)>=half)all.push(y*w+x);
      }
      const N=all.length,X=new Float32Array(N),Y=new Float32Array(N),v=new Float64Array(N);
      for(let i=0;i<N;i++){X[i]=(all[i]%w+.5)/k-12;Y[i]=((all[i]/w|0)+.5)/k-21;}
      // How the saved room changes from field to field: right, down, and how strongly.
      const S=new Float32Array(w*hh*3);
      for(let y=0,o=0,z=0;y<hh;y++){const u=y?r:0,d=y<hh-1?r:0;for(let x=0;x<w;x++,o+=4,z+=3){
        const l=x?4:0,q=x<w-1?4:0;let e=0;for(let j=0;j<3;j++)e+=hypot(A[o+q+j]-A[o-l+j],A[o+d+j]-A[o-u+j]);
        S[z]=(A[o+q+3]-A[o-l+3])/2*k;S[z+1]=(A[o+d+3]-A[o-u+3])/2*k;S[z+2]=e/6;}}
      yield;
      // go: where in the saved picture f says field i lies. at: its colour there.
      let o=0,a=0,b=0;
      const go=(f,i)=>{
        const x=max(0,min(w-1,(X[i]+f[0]+f[2]*X[i]-f[3]*Y[i]+12)*k-.5)),y=max(0,min(hh-1,(Y[i]+f[1]+f[2]*Y[i]+f[3]*X[i]+21)*k-.5)),p=min(w-2,x|0),q=min(hh-2,y|0);
        a=x-p;b=y-q;o=q*w+p;return (o+(a>.5?1:0)+(b>.5?w:0))*3;
      };
      const at=j=>{const q=o*4+j;return (A[q]*(1-a)+A[q+4]*a)*(1-b)+(A[q+r]*(1-a)+A[q+r+4]*a)*b;};
      // Today's light, compared where the two pictures lie now.
      const light=(f,j)=>{for(let i=0;i<N;i++){go(f,i);v[i]=(B[all[i]*4+j]+4)/(at(j)+4);}v.sort();return max(.6,min(1.65,v[N>>1]||1));};
      return {N,B,S,all,X,Y,go,at,light,v};
    }
    const fine=yield* level(1);if(fine.N<60)return {gain:[1,1,1],fix:STILL,cost:0};
    // Is it right? Most edges must be found where they belong.
    function* judge(f){
      const {N,B,S,all,go,at,v}=fine,gain=[];for(let j=0;j<3;j++){gain.push(fine.light(f,j));yield;}
      let edges=0,found=0,cost=0,left=0;
      for(let i=0;i<N;i++){
        const s=S[go(f,i)+2],q=all[i]*4;let e=0;for(let j=0;j<3;j++)e+=abs(B[q+j]-min(255,at(j)*gain[j]));e/=3;v[i]=e;
        const o=max(0,e-NOISY);cost+=o*o/(o*o+36);if(s>EDGE){edges++;if(e<3+.35*s)found++;}
      }
      v.sort();const n=floor(N*.75);for(let i=0;i<n;i++)left+=v[i]/n;
      yield;return {ok:left<SOUR&&(edges<8||found>=edges*SHARE),cost,gain};
    }
    let fix=STILL,best=yield* judge(STILL);
    if(was?.fix){
      if(was.fix.some(q=>q)){const j=yield* judge(was.fix);if(j.cost<=best.cost){fix=was.fix;best=j;}}
      if(best.ok&&best.cost<=was.cost*1.3+2)return {gain:best.gain,fix,cost:min(best.cost,was.cost)};
    }
    // Small steps towards the best fit, first on a coarse picture. What no shift
    // explains, an arm or a pet, counts less and less.
    let f=fix;
    for(const [part,steps] of [[yield* level(2),[40,25,16,12,10]],[fine,[12,9,7,6]]]){
      const {N,B,S,all,X,Y,go,at}=part;let g=1;
      for(let n=0;n<steps.length;n++){
        const c=steps[n];if(n%2===0)g=part.light(f,3);
        const M=PULL.map((p,i)=>[0,1,2,3,4].map(q=>q===i?p:q===4?-p*f[i]:0)),r=[0,0,0,0,0];
        for(let i=0;i<N;i++){
          const z=go(f,i);if(S[z+2]<EDGE)continue;
          const d=B[all[i]*4+3]-min(255,at(3)*g),q=d*d/(c*c),wt=1/((1+q)*(1+q));if(wt<.01)continue;
          const x=X[i],y=Y[i],gx=S[z]*g,gy=S[z+1]*g;r[0]=gx;r[1]=gy;r[2]=gx*x+gy*y;r[3]=gy*x-gx*y;r[4]=d;
          for(let a=0;a<4;a++){const t=wt*r[a],R=M[a];for(let b=a;b<5;b++)R[b]+=t*r[b];}
        }
        for(let a=1;a<4;a++)for(let b=0;b<a;b++)M[a][b]=M[b][a];
        for(let i=0;i<4;i++)for(let m=0;m<4;m++)if(m!==i){const q=M[m][i]/M[i][i];for(let b=i;b<5;b++)M[m][b]-=q*M[i][b];}
        f=f.map((q,i)=>q+M[i][4]/M[i][i]);yield;
      }
    }
    const j=yield* judge(f);if(j.cost<best.cost*.85){best=j;fix=f;}
    let slip=0;for(const X of [-12,12])for(const Y of [-21,21])slip=max(slip,hypot(fix[0]+fix[2]*X-fix[3]*Y,fix[1]+fix[2]*Y+fix[3]*X));
    return best.ok&&slip<SLIP?{gain:best.gain,fix,cost:best.cost}:null;
  }
  // All of it at once, for whoever has the time.
  function match(...a){const run=find(...a);for(;;){const q=run.next();if(q.done)return q.value;}}
  return Object.freeze({find,match,W,H,STILL});
});
