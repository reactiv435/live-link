// A one-pass change of background beneath the cast. We retain one old
// background on the GPU for the short move. No host pixels are copied,
// no second render loop is started and no framebuffer goes to the CPU.
(function (root) {
'use strict';
const glsl=`
// Artist and overlays are always drawn after this pass. Return premultiplied
// coverage of the outgoing room, with emitted light confined to the boundary.
float rvLine(float distanceToLine,float radius) {
  float s=abs(distanceToLine)/max(radius,.0003);
  return 1./(1.+s*s);
}
float rvGrain(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec4 rvVeil(sampler2D oldImage,vec2 uv,vec2 resolution,float time01,int mode) {
  float t=clamp(time01,0.,1.);
  if(t<=0.)return texture(oldImage,uv);
  if(t>=1.)return vec4(0.);
  float p=t*t*(3.-2.*t);
  if(mode==3)return texture(oldImage,uv)*(1.-p);
  vec2 o=uv-.5;
  float feather=smoothstep(0.,.17,t)*smoothstep(0.,.19,1.-t);
  float px=max(1./resolution.x,.0008);
  float keep=1.-p;
  vec3 glow=vec3(0.);
  vec2 lens=uv;
  if(mode==1) {
    // A soft, slow diagonal light leak through a velvet darkroom shutter.
    float h=uv.x*.64+uv.y*.36-.5;
    keep=1.-smoothstep(.13,.87,t-.30*h);
    vec2 lag=o*.006*feather;
    vec4 soft=texture(oldImage,uv-lag)+texture(oldImage,uv+lag);
    vec4 layer=mix(texture(oldImage,uv),soft*.5,.35*feather);
    float light=rvLine(t-.48-h*.28,.135)*feather;
    return layer*keep+vec4(vec3(.053,.016,.023)*light,0.);
  }
  // Time-eased, constant-velocity middle with enough overscan to leave
  // the four corners and the top and bottom clear at rest.
  float r=mix(t,p,.48);
  vec3 crimson=vec3(.94,.045,.169);
  vec3 rose=vec3(1.,.47,.31);
  vec3 gold=vec3(1.,.689,.30);
  vec3 edge=vec3(1.,.90,.69);
  float d,span;
  if(mode==2){
    vec2 v=o*resolution/min(resolution.x,resolution.y);
    float rd=length(v);
    float outer=length(.5*resolution/min(resolution.x,resolution.y));
    float radius=(outer+.55)*r-.14;
    d=rd-radius;
    span=rd;
    keep=smoothstep(-.14,.14,d);
    float arc=rvLine(d,.024);
    lens=uv-(o/(.17+rd))*.012*arc;
    float k=atan(v.y,v.x+.0001);
    glow+=crimson*rvLine(d,.11)*.24+gold*rvLine(d,.0035+px)*.46;
    for(int n=0;n<3;n++){
      float phi=k+float(n)*1.0472-t*.75;
      float a=cos(phi);
      float width=.085+.14*a*a;
      float f=d+.034+width*(1.-a*a)-.105*a*a;
      float potential=.12+.88*pow(max(0.,cos(2.*phi+t*6.283185)),5.);
      vec3 tone=n==1?crimson:gold;
      glow+=tone*(.19+.62*potential)*rvLine(f,.0022+px)+tone*.10*rvLine(f,.021);
      glow+=edge*rvLine(f,.014)*pow(max(0.,cos(phi+t*3.1)),84.)*.69;
    }
  } else {
    float y=uv.y-.5;
    float phi=4.6*y+2.15*t-.75;
    float bow=.107*sin(phi)-y*.40;
    float sweep=r*2.40-.70;
    d=uv.x+bow-sweep;span=y;
    float twist=sin(y*6.6-t*3.7+1.45);
    float band=.076+.096*twist;
    float core=rvLine(d,.018);
    keep=smoothstep(-.14,.13,d);
    vec2 shift=vec2(.022,-.012)*(core+rvLine(d-band,.024)*.8);
    lens=uv-shift;
    float ribbon=smoothstep(-.005,.006,d)*smoothstep(-.01,.01,band-d);
    float silk=rvLine(d-band*.7,.014);
    float streak=rvLine(d+.045+.034*twist,.0021+px);
    float diffuse=rvLine(d,.085)+.42*rvLine(d-band,.085);
    glow=crimson*(.30*diffuse+.19*ribbon+.14*silk)+rose*.32*core;
    glow+=edge*rvLine(d,.0023+px)*.78+gold*rvLine(d-band,.0016+px)*.53;
    glow+=mix(crimson,gold,.5+.5*twist)*.38*streak;
    glow+=vec3(.22,.38,.71)*rvLine(d+.065-.038*twist,.0014+px)*.45;
    glow+=gold*.19*rvLine(d-.14*twist-.124,.0027);
    float glint=rvLine(y+.22-.46*t,.037)*rvLine(d,.09);
    glow+=edge*.58*glint;
  }
  if(abs(d)<.32){
    vec2 sheet=vec2((d+.39*t)*26.,(span+.06*t)*146.);
    vec2 cell=floor(sheet);
    float v=rvGrain(cell);
    if(v>.73){
      vec2 delta=fract(sheet)-vec2(.45,.22+.56*rvGrain(cell.yx+122.));
      float mote=rvLine(delta.y,.132)*rvLine(delta.x,.14)*rvLine(d,.125);
      glow+=mix(rose,gold,v)*mote*.77;
    }
  }
  vec4 old=texture(oldImage,clamp(lens,.0005,.9995));
  // Shoulder rolloff rather than an additive white flash.
  vec3 energy=glow*feather;
  energy=energy/(1.+energy*.59);
  return vec4(old.rgb*keep+energy,clamp(old.a*keep+.10*energy.r,0.,1.));
}
`;
const vertex=`#version 300 es
precision highp float;
out vec2 sceneUv;
void main(){
 vec2 a=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 sceneUv=a;
 gl_Position=vec4(2.*a-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 sceneUv;
out vec4 showColor;
uniform sampler2D rvPlate;
uniform vec2 rvResolution;
uniform int rvMode;
uniform float rvProgress;
`+glsl+`
void main(){showColor=rvVeil(rvPlate,sceneUv,rvResolution,rvProgress,rvMode);}
`;
const modes=['prism','velvet','atom','quiet'];
const pick=(name,reduced=false)=>reduced?3:Math.max(0,modes.indexOf(name));
const span=n=>[1.05,1.30,1.24,.40][n]||1.05;
// own: {fragment, names} lays the plate back another way (the Vanish spell).
function create(gl,own) {
  if(!gl||!gl.createVertexArray||!gl.copyTexSubImage2D)return null;
  let program,texture,slots,vao,width=0,height=0,ready=false,dead=false;
  function free(){
    if(gl&&!gl.isContextLost()){
      if(texture)gl.deleteTexture(texture);
      if(vao)gl.deleteVertexArray(vao);
      if(program)gl.deleteProgram(program);
    }
    program=texture=vao=slots=null;ready=false;width=height=0;
  }
  function init(){
    if(dead||gl.isContextLost())return false;
    if(program)return true;
    const handles=[];
    try{
      program=gl.createProgram();
      for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,own?.fragment||fragment]]){
        const stage=gl.createShader(kind);handles.push(stage);gl.shaderSource(stage,src);gl.compileShader(stage);gl.attachShader(program,stage);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const reason=handles.map(s=>gl.getShaderInfoLog(s)||'').join(' ');
        throw Error(reason||gl.getProgramInfoLog(program)||'background program');
      }
      slots=['rvPlate','rvProgress','rvMode','rvResolution',...(own?.names||[])].map(id=>gl.getUniformLocation(program,id));
      vao=gl.createVertexArray();
      if(!vao)throw Error('scene geometry');
      return true;
    }catch(e){
      try{console.warn('Room transition unavailable',String(e.message).slice(0,110))}catch{}
      dead=true;free();return false;
    }finally{for(const h of handles)if(h)gl.deleteShader(h);}
  }
  function savePlate(width0,height0,image){
    if(!init()||width0<2||height0<2)return false;
    if(!image&&gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)!==null)return false;
    const prev=gl.getParameter(gl.TEXTURE_BINDING_2D);
    const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    try{
      if(!texture)texture=gl.createTexture();
      if(!texture)return false;
      gl.bindTexture(gl.TEXTURE_2D,texture);
      if(!width||width!==width0||height!==height0||image){
        for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
          [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
        if(image){
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width0,height0,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        width=width0;height=height0;
      }
      if(!image)gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height);
      ready=true;
      return true;
    }catch(_){ready=false;return false}
    finally{
      if(image)gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);
      gl.bindTexture(gl.TEXTURE_2D,prev);
    }
  }
  function drop(){
    if(texture&&!gl.isContextLost())gl.deleteTexture(texture);
    texture=null;ready=false;width=height=0;
  }
  // forget: the caller's engine sets its own card up again afterwards, so the
  // settings that only the card itself knows are neither asked for nor put back.
  function render(mode,progress,entrance=false,set=null,forget=null){
    if(!ready||!texture||!program||gl.isContextLost()||progress>=1)return false;
    if(gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)!==null)return false;
    const old=k=>gl.getParameter(k);
    const caps=[gl.BLEND,gl.SCISSOR_TEST,gl.STENCIL_TEST,gl.DEPTH_TEST,gl.CULL_FACE,gl.RASTERIZER_DISCARD];
    const flags=caps.map(n=>gl.isEnabled(n));
    const asks=!forget,view=asks&&old(gl.VIEWPORT),p=old(gl.CURRENT_PROGRAM),v=old(gl.VERTEX_ARRAY_BINDING);
    const col=asks&&old(gl.COLOR_WRITEMASK),unit=old(gl.ACTIVE_TEXTURE)-gl.TEXTURE0;
    const img=old(gl.TEXTURE_BINDING_2D),filter=old(gl.SAMPLER_BINDING);
    const f=asks&&[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(old);
    const eq=asks&&[gl.BLEND_EQUATION_RGB,gl.BLEND_EQUATION_ALPHA].map(old);
    try{
      caps.forEach((n,i)=>i?gl.disable(n):gl.enable(n));
      gl.blendEquationSeparate(gl.FUNC_ADD,gl.FUNC_ADD);
      gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,entrance?gl.ZERO:gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.colorMask(true,true,true,true);
      gl.bindVertexArray(vao);gl.useProgram(program);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.bindSampler(unit,null);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.uniform1i(slots[0],unit);gl.uniform1f(slots[1],Math.min(1,Math.max(0,progress)));
      gl.uniform1i(slots[2],mode);gl.uniform2f(slots[3],gl.drawingBufferWidth,gl.drawingBufferHeight);
      set?.(slots);
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    }finally{
      gl.bindTexture(gl.TEXTURE_2D,img);gl.bindSampler(unit,filter);
      gl.useProgram(p);gl.bindVertexArray(v);
      if(asks){gl.colorMask(...col);gl.blendFuncSeparate(...f);gl.blendEquationSeparate(...eq);gl.viewport(...view);}
      caps.forEach((n,i)=>flags[i]?gl.enable(n):gl.disable(n));
      forget?.();
    }
  }
  return {init,save:()=>savePlate(gl.drawingBufferWidth,gl.drawingBufferHeight,null),
    from:image=>savePlate(image.naturalWidth||image.width,image.naturalHeight||image.height,image),
    black:()=>savePlate(1+1,2,new ImageData(new Uint8ClampedArray([0,0,0,255,0,0,0,255,0,0,0,255,0,0,0,255]),2,2)),
    render,drop,dispose:free,has:()=>ready};
}
root.RVSceneGlass=Object.freeze({glsl,create,pick,span,modes});
})(globalThis);
