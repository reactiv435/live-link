// The host's own badge, as one clean picture for the cards.
// The website sends only a name and the address of a picture (badge_name, badge_image_url): never how many frames it holds.
// So the picture itself is looked at: when it is a sheet of nearly equal cells (an animation strip) ONE cell is taken, the
// fullest one. A wide or tall picture stands whole. Nothing usable gives null: the card then shows the show's own medal.
(function(root){
'use strict';
const S=120,OUT=320;
/** px: S x S RGBA. {cols,rows,cell} when it is a sheet, else null */
function sheet(px,w,h){
  const v=new Float32Array(S*S*3);let mean=[0,0,0];
  for(let i=0;i<S*S;i++){const a=px[i*4+3]/255;for(let k=0;k<3;k++){const c=px[i*4+k]*a;v[i*3+k]=c;mean[k]+=c/(S*S)}}
  let base=0;for(let i=0;i<v.length;i++)base+=Math.abs(v[i]-mean[i%3])/v.length;
  if(base<1.5)return null;
  // moved by one cell the whole picture nearly meets itself: asked first, cheaply, for columns and rows apart
  const meets=(n,down)=>{if(n===1)return true;const by=Math.round(S/n);let e=0,q=0;
    for(let y=0;y<S-(down?by:0);y+=2)for(let x=0;x<S-(down?0:by);x+=2){const i=(y*S+x)*3,j=i+(down?by*S:by)*3;e+=Math.abs(v[i]-v[j])+Math.abs(v[i+1]-v[j+1])+Math.abs(v[i+2]-v[j+2]);q+=3}
    return e/q<base*.75};
  const across=[],down=[];for(let n=1;n<=12;n++){across[n]=meets(n,false);down[n]=meets(n,true)}
  const fits=[];
  for(let cols=1;cols<=12;cols++)for(let rows=1;rows<=12;rows++){
    const n=cols*rows,shape=(w/cols)/(h/rows);
    if(!across[cols]||!down[rows]||n<2||shape<.6||shape>1.67)continue;
    const cw=S/cols,ch=S/rows,nx=Math.max(4,Math.min(12,Math.floor(cw))),ny=Math.max(4,Math.min(12,Math.floor(ch))),m=nx*ny*3,cells=[];
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      const d=new Float32Array(m);let q=0;
      // between the pixels, or a cell of 14.4 pixels would never meet its neighbour
      for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        const fx=Math.min(S-1.001,Math.max(0,(c+(x+.5)/nx)*cw-.5)),fy=Math.min(S-1.001,Math.max(0,(r+(y+.5)/ny)*ch-.5)),X=Math.floor(fx),Y=Math.floor(fy),u=fx-X,z=fy-Y,i=(Y*S+X)*3;
        for(let k=0;k<3;k++)d[q++]=(v[i+k]*(1-u)+v[i+3+k]*u)*(1-z)+(v[i+S*3+k]*(1-u)+v[i+S*3+3+k]*u)*z;
      }
      let own=0,far=0;const av=[0,0,0];for(let i=0;i<m;i++)av[i%3]+=d[i]*3/m;
      for(let i=0;i<m;i++){own+=Math.abs(d[i]-av[i%3])/m;far+=Math.abs(d[i]-d[i%3])/m}
      cells.push({d,own,far});
    }
    const full=cells.map(c=>c.own>base*.4);
    if(full.filter(Boolean).length<Math.max(Math.min(n,3),n*.7))continue;      // (a logo on a plain ground: its cells are mostly empty)
    const side=[],under=[];
    for(let i=0;i<n;i++)for(const j of [(i+1)%cols?i+1:-1,i+cols<n?i+cols:-1]){
      if(j<0||!full[i]&&!full[j])continue;
      let e=0;for(let k=0;k<m;k++)e+=Math.abs(cells[i].d[k]-cells[j].d[k])/m;(j===i+1?side:under).push(e);
    }
    const mid=a=>a.length?a.sort((p,q)=>p-q)[a.length>>1]:0,off=Math.max(mid(side),mid(under));
    if(!side.length&&!under.length||off>base*(n<3?.25:.54))continue;
    let cell=0;cells.forEach((c,i)=>{if(c.far>=cells[cell].far*.995)cell=i});
    fits.push({cols,rows,cell,off});
  }
  // the true grid is the closest match; a coarser one (two frames to a cell) matches as well: the finest of the close ones
  const many=fits.some(f=>f.cols*f.rows>2)?fits.filter(f=>f.cols*f.rows>2):fits,least=Math.min(...many.map(f=>f.off)),f=many.filter(f=>f.off<=least*1.3+base*.01).sort((a,b)=>b.cols*b.rows-a.cols*a.rows)[0];
  return f?{cols:f.cols,rows:f.rows,cell:f.cell}:null;
}
/** frame data, should the website ever send it: whole numbers that fit the picture, else null */
function told(i,w,h){
  const c=i?.cols,r=i?.rows,n=i?.count??c*r;
  return Number.isInteger(c)&&Number.isInteger(r)&&Number.isInteger(n)&&c>0&&r>0&&c*r>1&&c<=64&&r<=64&&n>0&&n<=c*r&&w%c===0&&h%r===0&&Math.abs(Math.log(w/c/(h/r)))<.52?{cols:c,rows:r,cell:n-1}:null;
}
function canvas(s){const c=root.document.createElement('canvas');c.width=c.height=s;return c}
/** one frame, whole, in the middle of a square canvas; null when there is no picture */
function clean(img,info){
  const w=img?.naturalWidth||img?.width||0,h=img?.naturalHeight||img?.height||0;
  if(!w||!h||img.complete===false)return null;
  let px=null;
  try{
    // in two steps: straight from 2880 to 120 the browser skips pixels, and forty equal frames no longer look equal
    const big=canvas(S*4),b=big.getContext('2d');b.imageSmoothingQuality='high';b.drawImage(img,0,0,S*4,S*4);
    const c=canvas(S),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(big,0,0,S,S);px=g.getImageData(0,0,S,S).data;
  }catch{px=null}
  const seen=px?.length>=S*S*4,f=(seen?sheet(px,w,h):null)||told(info,w,h);
  if(!f&&!seen&&(info||w/h>=3||h/w>=3))return null;      // (it may be a strip and cannot be looked at)
  if(!f&&w/h>1.6)return null;      // (a wide plaque in the round medal is a small bar nobody can read)
  const cols=f?.cols||1,rows=f?.rows||1,cell=f?.cell||0,cw=w/cols,ch=h/rows,k=OUT/Math.max(cw,ch);
  try{
    const c=canvas(OUT),g=c.getContext('2d');g.imageSmoothingQuality='high';
    g.drawImage(img,(cell%cols)*cw,Math.floor(cell/cols)*ch,cw,ch,(OUT-cw*k)/2,(OUT-ch*k)/2,cw*k,ch*k);
    return c;
  }catch{return null}
}
root.RVBadgePicture=Object.freeze({clean,sheet,told,SIZE:S});
if(typeof module!=='undefined'&&module.exports)module.exports=root.RVBadgePicture;
})(typeof window!=='undefined'?window:globalThis);
