// 3D WORLD: SUBWAY BENEATH THE SEA (the owner's idea). A dark ride in acts, on a rail, from the front of a train:
//   LOAD     a chrome-and-crimson station, warm light; the train pulls out
//   DESCENT  the glass tube dips from the bright shallows into black; fish schools dance in step with the hi-hats
//   TUNNEL   narrow; the vote's route: octopuses tap and slap the glass, or sharks wheel round the tube; the tube
//            lights chase the kick down its length
//   REVEAL   the tube opens into a glass cavern; a shark glides past close; the lights drop and a leviathan crosses overhead
//   LULL     (the song's breakdown) a jellyfish garden, slow
//   BUILD    the train climbs; the creatures gather round the tube
//   DROP     a blackout on the beat of silence, then the train bursts out into the open night sea under the blood
//            moon; a whale breaches beside it, fish and mantas leap in time. Then it dives again: the next lap takes the other route.
// Inputs: his head looks out of the left / right windows; an open mouth bulges the glass (bubbles); a hand push
// scatters the fish; a gift summons a creature that swims alongside under the gifter's name; chat votes pick the route
// ('shark' / 'octopus'; also left / right, 1 / 2, a / b). `!act <name>` jumps to an act (for the render tools).
// Everything is thin instances and unlit shaders that write linear light (the host tone maps). No shadows, no lights.
window.VTWorld3D = window.VTWorld3D || { worlds: {}, register(w) { this.worlds[w.id] = w; } };
(function () {
  'use strict';
  const SEG = 3, NN = 72, BACK = 5;
  const ACT = { STATION: 0, DESCENT: 1, TUNNEL: 2, REVEAL: 3, LULL: 4, BUILD: 5, FINALE: 6 };
  const ACT_NAMES = ['station', 'descent', 'tunnel', 'reveal', 'lull', 'build', 'finale'];
  const RAD = [3.2, 3.8, 4.4, 14, 4.4, 3.8, 3.4], SLOPE = [0, -0.2, 0, 0, 0, 0.22, 0], RIB_EVERY = [0, 3, 2, 4, 3, 2, 5];
  let S = null;

  // ------------------------------------------------------------------ GLSL
  const COMMON = `precision highp float;
uniform vec3 uCam; uniform vec3 uFwd; uniform float uT; uniform vec4 uFog; uniform vec3 uAmb; uniform vec3 uKeyDir; uniform vec3 uKeyCol;
uniform float uHead; uniform vec4 uPulse; uniform vec4 uKick; uniform float uBulge;
float sq(float x){return x*x;}
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<FBM_N;i++){s+=a*vn(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return s;}
float caust(vec2 p,float t){vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=0.55*vec2(sin(q.y*1.6+t+float(i)*1.7),cos(q.x*1.4-t*0.8+float(i)*2.3));c+=pow(abs(sin(q.x*1.9)*sin(q.y*1.9)),0.35);}return pow(max(1.-c/3.,0.),3.)*5.;}
vec3 fogit(vec3 c,float d){return mix(uFog.rgb,c,exp(-d*uFog.w));}
float chase(float d){return exp(-sq((d-uKick.x*120.)/8.))*uKick.y;}
vec3 headlight(vec3 wp,vec3 N){vec3 L=uCam-wp;float d=length(L);L/=d;return vec3(1.,0.84,0.68)*uHead*max(dot(N,L),0.)*smoothstep(0.72,0.97,dot(-L,uFwd))/(1.+d*d*0.006);}
`;
  const INST_VS_HEAD = `attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vL;
`;
  const CREATURE_VS = COMMON + INST_VS_HEAD + `attribute vec4 cinfo; varying vec4 vI; uniform float uFloorY;
#ifdef M_OCTO
varying vec3 vO;
#endif
void main(){
#include<instancesVertex>
 vec3 p=position; float ph=cinfo.x; float amp=cinfo.y;
#ifdef M_FISH
 float s=0.5-p.z; p.x+=amp*((0.015+0.13*s*s)*sin(ph-s*5.0)+0.03*sin(ph+0.6)*p.z);
#endif
#ifdef M_WHALE
 float s=0.5-p.z; p.y+=amp*(0.02+0.17*s*s)*sin(ph-s*3.0);
#endif
#ifdef M_MANTA
 float a=abs(p.x); p.y+=amp*(1.1*a*a*sin(ph-a*3.5)+0.05*(0.5-p.z)*sin(ph-1.2));
#endif
#ifdef M_JELLY
 float pu=sin(ph); float bell=smoothstep(0.25,0.34,p.y); float skirt=1.-smoothstep(0.34,0.5,p.y);
 p.xz*=1.+amp*bell*(0.06+0.26*skirt)*pu; p.y+=amp*0.05*bell*cos(ph);
 float tt=clamp(0.33-p.y,0.,1.); p.xz+=amp*0.16*tt*vec2(sin(ph*0.5+p.y*7.),cos(ph*0.6+p.y*6.));
#endif
#ifdef M_KELP
 float hh=p.y; p.x+=amp*hh*hh*(0.12*sin(ph+hh*5.+cinfo.w)+0.05*sin(ph*1.7+hh*11.)); p.z+=amp*hh*hh*0.09*cos(ph*0.8+hh*4.+cinfo.w);
#endif
#ifdef M_OCTO
 float r=length(p.xz); float aa=atan(p.x,p.z); float arm=floor((aa+3.1416)/0.7854); float k=smoothstep(0.1,0.5,r);
 vO=vec3(r,fract((aa+3.1416)/0.7854)-0.5,normal.y);
 p+=normal*0.03*(1.-smoothstep(0.04,0.3,r)); p.y+=0.1*(1.-smoothstep(0.,0.22,r));
 float cu=k*k*(0.9+0.5*sin(uT*0.6+arm*1.9))*(arm<4.?1.:-1.); float cc=cos(cu), ss=sin(cu); p.xz=vec2(cc*p.x-ss*p.z,ss*p.x+cc*p.z);
 p.y+=0.1*k*k*sin(uT*0.9+arm*2.3);
 float tap=pow(max(0.,sin(ph+arm*2.4)),4.); p.y+=amp*0.3*k*k*tap; p.xz*=1.-0.14*amp*k*tap;
 p.xz+=0.012*k*vec2(sin(uT*1.3+arm+r*9.),cos(uT*1.1+arm*2.+r*8.));
 p*=1.+0.035*(1.-k)*sin(uT*2.1+cinfo.w);
#endif
 vec4 wp=finalWorld*vec4(p,1.);
#ifdef M_PLANT
 vec2 ob=finalWorld[3].xz; wp.y+=uFloorY+fbm(ob*0.045)*9.+vn(ob*0.21)*1.6-5.;
#endif
 vW=wp.xyz; vN=normalize(mat3(finalWorld)*normal); vUv=uv; vL=position; vI=cinfo; gl_Position=viewProjection*wp;
}`;
  const CREATURE_FS = COMMON + `varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vL; varying vec4 vI;
uniform sampler2D uTex; uniform vec3 uRim; uniform vec3 uGlowCol; uniform float uWet;
#ifdef M_OCTO
varying vec3 vO;
#endif
void main(){
 vec3 N=normalize(vN); vec3 V=uCam-vW; float d=length(V); V/=d; if(dot(N,V)<0.) N=-N;
 vec3 alb=pow(texture2D(uTex,vUv).rgb,vec3(2.2))*uWet;
#ifdef M_ROCK
 float rg=fbm(vW.xz*0.35+vW.y*0.5); alb=mix(vec3(0.008),vec3(0.07,0.06,0.055),rg*rg);
#endif
#ifdef M_KELP
 alb=vec3(0.006,0.02,0.012);
#endif
#ifdef M_CORAL
 alb=vec3(0.05,0.02,0.02);
#endif
#ifdef M_OCTO
 float under=step(0.15,abs(vO.z)); alb=mix(alb,vec3(0.5,0.24,0.2)*uWet,0.3*under);
 float lat=vO.y*0.7854*vO.x; float per=0.03; float rad=0.0095*(1.1-vO.x*1.3);
 float dsk=length(vec2(abs(abs(lat)-0.012*(1.2-vO.x)),(fract(vO.x/per)-0.5)*per));
 float suck=smoothstep(rad,rad*0.75,dsk)*under*smoothstep(0.05,0.1,vO.x); float ring=suck*smoothstep(rad*0.3,rad*0.55,dsk);
 alb=mix(alb,vec3(0.9,0.62,0.5),ring); alb=mix(alb,vec3(0.2,0.04,0.035),suck-ring);
 alb*=0.7+0.6*vn(vL.xz*70.);
#endif
 float wrap=dot(N,uKeyDir)*0.5+0.5; float ca=1.+uKick.w*caust(vW.xz*0.33,uT)*max(N.y,0.);
 vec3 col=alb*(uAmb*(0.55+0.45*N.y)+uKeyCol*wrap*wrap*ca);
 col+=alb*vec3(0.45,0.55,0.65)*caust(vW.xz*0.33,uT)*max(N.y,0.)*uKick.w*0.25;
 col+=alb*headlight(vW,N)*2.2;
 col+=alb*uPulse.rgb*0.45*(0.4+0.6*wrap)/(1.+d*0.1);
 float nv=max(dot(N,V),0.); float tl=uKick.z*smoothstep(0.65,1.,uHead)/(1.+d*d*0.008);
 col+=alb*(vec3(0.8,0.85,0.95)*(0.3+0.7*nv)*0.8+vec3(1.,0.08,0.05)*(1.-nv)*1.1)*tl;
 col+=vec3(0.7,0.72,0.8)*pow(nv,26.)*0.35*tl;
 float rim=pow(1.-max(dot(N,V),0.),3.);
 col+=uRim*rim*(0.25+0.75*clamp(dot(N,uKeyDir)+0.35,0.,1.));
 col+=uKeyCol*pow(max(dot(reflect(-V,N),uKeyDir),0.),36.)*0.7;
#ifdef M_JELLY
 float veins=pow(abs(sin(atan(vL.x,vL.z)*8.)),6.)*smoothstep(0.3,0.5,vL.y);
 col=alb*0.12+uGlowCol*(0.22+vI.z)*(0.25+1.6*rim+0.9*veins+0.5*smoothstep(0.2,-0.5,vL.y));
#else
 col+=uGlowCol*vI.z*(0.35+0.65*rim+0.5*wrap*wrap);
#endif
#ifdef M_ROCK
 float cz=smoothstep(0.56,0.74,vn(vW.xz*0.4+vW.y*0.6)); float cells=pow(vn(vW.xy*11.+vW.z*7.)*vn(vW.zy*13.-vW.x*5.),3.)*14.;
 col+=mix(vec3(0.02,1.,0.75),vec3(1.,0.06,0.04),step(0.5,vn(vW.xz*0.11)))*cells*cz*(0.3+uPulse.a*0.8+0.5*uKick.y);
#endif
#ifdef M_CORAL
 vec3 gc=mix(uGlowCol,vec3(1.,0.07,0.05),step(0.5,fract(vI.w*0.37)));
 col+=gc*(0.25+vI.z)*(0.2+0.9*rim+2.5*pow(vn(vL.xy*26.+vL.z*17.),3.));
#endif
 gl_FragColor=vec4(fogit(col,d),1.);
}`;
  const GLASS_VS = COMMON + INST_VS_HEAD + `varying float vA; varying float vV;
void main(){
#include<instancesVertex>
 vec4 wp=finalWorld*vec4(position,1.); vec3 rad=normalize((finalWorld*vec4(position.xy,0.,0.)).xyz);
 float dz=length(wp.xyz-uCam); wp.xyz+=rad*uBulge*0.55*exp(-dz*dz/70.);
 vW=wp.xyz; vN=rad; vA=atan(position.y,position.x); vV=position.z; vUv=uv; vL=position; gl_Position=viewProjection*wp;
}`;
  const GLASS_FS = COMMON + `varying vec3 vW; varying vec3 vN; varying float vA; varying float vV;
void main(){
 vec3 V=uCam-vW; float d=length(V); V/=d; float fr=pow(1.-abs(dot(normalize(vN),V)),2.5);
 float w=chase(d);
 float st=smoothstep(0.045,0.012,abs(vA-0.72))+smoothstep(0.045,0.012,abs(vA-2.42))+smoothstep(0.035,0.01,abs(vA+0.5))+smoothstep(0.035,0.01,abs(vA+2.64));
 float dash=smoothstep(0.06,0.1,fract(vV))*smoothstep(1.,0.96,fract(vV));
 vec3 sc=mix(vec3(1.,0.05,0.035),vec3(1.,0.7,0.55),clamp(w,0.,1.))*(0.3+3.*w+0.6*uPulse.a)*uKick.z;
 vec3 col=st*dash*sc*0.9;
 col+=fr*(uAmb*1.2+uPulse.rgb*0.22+vec3(0.8,0.8,0.85)*0.03*uHead/(1.+d*0.05));
 col+=fr*0.05*uKick.z*vn(vec2(vA*40.,vW.z*0.7+vW.x*0.7))*vec3(1.,0.5,0.45);
 col+=uBulge*vec3(0.25,1.,0.85)*exp(-d*d/60.)*(0.25+fr*2.2)*(0.6+0.4*sin(vV*40.+uT*9.));
 gl_FragColor=vec4(col*exp(-d*uFog.w*0.8),1.);
}`;
  const CHROME_VS = COMMON + INST_VS_HEAD + `
void main(){
#include<instancesVertex>
 vec4 wp=finalWorld*vec4(position,1.);
#ifdef BULGE
 vec3 rad=normalize((finalWorld*vec4(position.xy,0.,0.)).xyz); float dz=length(wp.xyz-uCam); wp.xyz+=rad*uBulge*0.5*exp(-dz*dz/70.);
#endif
 vW=wp.xyz; vN=normalize(mat3(finalWorld)*normal); vUv=uv; vL=position; gl_Position=viewProjection*wp;
}`;
  const CHROME_FS = COMMON + `varying vec3 vW; varying vec3 vN; varying vec3 vL; uniform vec3 uTint;
void main(){
 vec3 N=normalize(vN); vec3 V=uCam-vW; float d=length(V); V/=d; if(dot(N,V)<0.) N=-N;
 vec3 R=reflect(-V,N); float up=R.y*0.5+0.5;
 vec3 Rr=normalize(R+0.07*vec3(vn(vW.yz*9.)-0.5,vn(vW.xz*9.)-0.5,vn(vW.xy*9.)-0.5));
 vec3 e=mix(vec3(0.004,0.003,0.003),uAmb*2.+vec3(0.03,0.028,0.03),up*up);
 float box=smoothstep(0.42,0.56,abs(Rr.x))*smoothstep(0.99,0.86,abs(Rr.x))*smoothstep(0.6,0.25,abs(Rr.y));
 e+=vec3(1.,0.045,0.03)*box*(0.7+1.0*uPulse.a)*uKick.z;
 float slat=pow(abs(sin(Rr.z*13.+Rr.y*3.)),12.);
 e+=vec3(1.,0.1,0.06)*slat*smoothstep(0.15,0.5,abs(Rr.x))*0.5*uKick.z;
 float topb=smoothstep(0.5,0.78,Rr.y);
 e+=(vec3(0.42,0.48,0.55)*0.55+uKeyCol*2.)*topb*(0.4+0.6*vn(Rr.xz*6.+uT*0.2));
 e+=vec3(0.7,0.03,0.02)*smoothstep(-0.15,-0.7,Rr.y)*(0.35+0.5*uPulse.a)*uKick.z;
 e+=vec3(0.9,0.92,1.)*smoothstep(0.05,0.,abs(Rr.y+0.04))*0.3*uKick.z;
 e+=vec3(1.,0.2,0.12)*chase(d)*1.4*uKick.z;
 e+=uKeyCol*(pow(max(dot(R,uKeyDir),0.),14.)*3.+0.2*up);
 e+=headlight(vW,N)*0.22+vec3(1.,0.9,0.85)*uHead*pow(max(dot(N,V),0.),40.)*0.25/(1.+d*d*0.01);
 float fr=0.6+0.4*pow(1.-max(dot(N,V),0.),5.);
 vec3 col=e*fr*uTint;
#ifdef RIBSTRIP
 float rr=length(vL.xy); float led=smoothstep(0.03,0.012,abs(vL.z))*step(rr,1.012)+smoothstep(0.022,0.008,abs(rr-1.075))*step(0.05,abs(vL.z));
 led*=step(-0.7,vL.y);
 col+=mix(vec3(1.,0.04,0.025),vec3(1.,0.6,0.5),clamp(chase(d),0.,1.))*led*(0.9+1.4*chase(d)+0.7*uPulse.a)*uKick.z*1.5;
#endif
 gl_FragColor=vec4(fogit(col,d),1.);
}`;
  const FLOOR_FS = COMMON + `varying vec3 vW; varying vec3 vL;
void main(){
 vec3 V=uCam-vW; float d=length(V); V/=d; vec2 t=vW.xz*0.8;
 vec3 N=normalize(vec3((vn(t*3.)-0.5)*0.12+(vn(t*11.+4.)-0.5)*0.05,1.,(vn(t*3.+7.)-0.5)*0.12));
 float fr=0.05+0.95*pow(1.-max(dot(N,V),0.),4.); vec3 R=reflect(-V,N); float x=vL.x/0.69; float w=chase(d);
 vec3 red=mix(vec3(1.,0.04,0.025),vec3(1.,0.6,0.5),clamp(w,0.,1.))*(0.5+2.5*w+uPulse.a)*uKick.z;
 float streak=smoothstep(0.3,0.,abs(abs(x+R.x*0.7)-0.82))+0.4*smoothstep(0.1,0.,abs(abs(x+R.x*0.5)-0.5));
 float bars=pow(max(cos(vL.z*6.2832),0.),10.);
 vec3 col=vec3(0.003)+fr*(red*(streak*1.3+bars*0.7)+uAmb*2.+uKeyCol*0.5*pow(max(R.y,0.),2.)*(0.5+caust(vW.xz*0.5,uT)*uKick.w));
 col+=headlight(vW,N)*0.035+vec3(0.5)*smoothstep(0.03,0.,abs(abs(x)-0.94))*0.25*fr;
 float tile=smoothstep(0.48,0.5,abs(fract(vW.z*0.5+vW.x*0.02)-0.5)); col*=1.-0.5*tile;
 gl_FragColor=vec4(fogit(col,d),1.);
}`;
  const STATION_FS = COMMON + `varying vec3 vW; varying vec3 vN; uniform float uKind; uniform float uLamp;
float lamps(vec3 p,vec3 N){float lz=mod(p.z+2.,4.)-2.;float s=0.;
 for(int i=0;i<2;i++){vec3 L=vec3(i==0?-3.6:3.6,6.2,p.z-lz)-p;float d2=dot(L,L);s+=max(dot(N,normalize(L)),0.)*7./(4.+d2);}
 vec3 L2=vec3(0.,8.2,p.z)-p; s+=(0.25+0.75*max(dot(N,normalize(L2)),0.))*5./(6.+dot(L2,L2));
 return s;}
void main(){
 vec3 N=normalize(vN); vec3 V=uCam-vW; float d=length(V); V/=d; if(dot(N,V)<0.) N=-N;
 vec3 warm=vec3(1.,0.72,0.45)*uLamp; float L=lamps(vW,N); vec3 col;
 if(uKind<0.5){
  vec2 t=vW.xz*1.25; vec2 g=abs(fract(t)-0.5); float line=smoothstep(0.47,0.5,max(g.x,g.y));
  float chk=mod(floor(t.x)+floor(t.y),2.);
  vec3 alb=mix(vec3(0.05,0.045,0.045),vec3(0.11,0.012,0.014),chk*step(1.,vW.y))*(1.-0.6*line);
  float edge=smoothstep(2.75,2.6,abs(vW.x))*smoothstep(2.1,2.25,abs(vW.x))*step(1.,vW.y);
  col=alb*warm*L*2.2+vec3(1.,0.6,0.2)*edge*0.9*uLamp;
  vec3 R=reflect(-V,N); float lz=mod(vW.z+2.,4.)-2.;
  col+=warm*0.5*pow(max(R.y,0.),2.)*exp(-lz*lz*0.5)*(1.-line)*pow(1.-max(dot(N,V),0.),2.)*3.;
 } else if(uKind<1.5){
  vec2 t=vec2(vW.z*2.5,vW.y*2.5); vec2 g=abs(fract(t+vec2(0.5*floor(t.y),0.))-0.5); float line=smoothstep(0.45,0.5,max(g.x,g.y));
  float low=smoothstep(4.2,4.0,vW.y);
  vec3 alb=mix(vec3(0.34,0.3,0.26),vec3(0.3,0.016,0.02),low)*(1.-0.5*line*low);
  col=alb*warm*L*1.6;
  col+=warm*low*(1.-line)*pow(1.-max(dot(N,V),0.),3.)*0.5;
  col+=vec3(1.,0.55,0.25)*uLamp*smoothstep(0.25,0.,abs(vW.y-4.3))*0.5;
 } else if(uKind<2.5){
  col=vec3(1.,0.78,0.5)*3.2*uLamp;
 } else {
  col=vec3(0.32,0.012,0.018)*warm*L*2.5+warm*0.2*pow(1.-max(dot(N,V),0.),3.);
 }
 col+=headlight(vW,N)*0.25;
 gl_FragColor=vec4(fogit(col,d),1.);
}`;
  const DOME_VS = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vP;
void main(){vP=position; gl_Position=viewProjection*world*vec4(position,1.);}`;
  const WATER_FS = COMMON + `varying vec3 vP; uniform vec3 uTop; uniform float uRay;
void main(){
 vec3 d=normalize(vP); float up=d.y;
 vec3 col=mix(uFog.rgb,uTop,smoothstep(-0.15,0.95,up));
 vec2 q=d.xz/(max(up,0.)+0.3);
 float ray=pow(vn(q*2.5+vec2(uT*0.04,0.))*vn(q*6.-vec2(0.,uT*0.07)),1.3)*smoothstep(0.02,0.55,up);
 float ang=atan(d.x,d.z); float shaft=pow(vn(vec2(ang*6.+uT*0.03,1.))*vn(vec2(ang*15.-uT*0.05,4.)),1.4)*smoothstep(0.08,0.75,up)*3.5;
 ray=max(ray,shaft);
 col+=vec3(0.22,0.27,0.33)*pow(max(up,0.),8.)*uRay*0.25;
 col+=(uTop*3.+vec3(0.3,0.36,0.42))*ray*ray*uRay*2.;
 col+=uTop*caust(q*2.2,uT*0.7)*0.35*smoothstep(0.45,1.,up)*uRay;

 gl_FragColor=vec4(col,1.);
}`;
  const SKY_FS = COMMON + `varying vec3 vP; uniform vec3 uMoon; uniform float uMoonR; uniform float uMids; uniform vec4 uFlash[2];
float cl(vec2 uv,float cov){return clamp((fbm(uv)-cov)/0.28,0.,1.6);}
void main(){
 vec3 d=normalize(vP); float el=d.y; float md=dot(d,uMoon);
 vec3 col=vec3(0.008,0.003,0.004);
 float az=pow(max(dot(normalize(d.xz),normalize(uMoon.xz)),0.),3.);
 col+=vec3(0.55,0.06,0.02)*exp(-max(el,0.)*7.)*(0.12+0.88*az)*0.8;
 col+=vec3(1.,0.2,0.05)*pow(max(md,0.),48.)*0.55*(1.+uMids)+vec3(0.6,0.05,0.02)*pow(max(md,0.),6.)*0.22;
 vec2 sg=d.xz/(abs(el)+0.35)*90.; vec2 si=floor(sg); float sr=h21(si);
 col+=vec3(1.,0.85,0.8)*step(0.985,sr)*smoothstep(0.35,0.,length(fract(sg)-0.5))*(0.5+0.5*sin(uT*3.+sr*90.))*smoothstep(0.02,0.3,el)*0.9;
 vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoon)); vec3 my=cross(uMoon,mx);
 vec2 mp=vec2(dot(d,mx),dot(d,my))/uMoonR; float r2=dot(mp,mp);
 if(md>0.&&r2<1.){
  float z=sqrt(1.-r2); vec2 sp=mp*(1.+0.25*(1.-z));
  float maria=smoothstep(0.42,0.62,fbm(sp*1.7+7.3)); float a=0.95-0.5*maria;
  for(int k=0;k<2;k++){float sc=k==0?3.5:8.; vec2 g=sp*sc+float(k)*11.7; vec2 ci=floor(g); vec2 cf=fract(g)-0.5;
   vec2 o=vec2(h21(ci),h21(ci+7.1))*0.5-0.25; float rr=0.12+0.26*h21(ci+3.3); float dd=length(cf-o)/rr;
   a+=(smoothstep(1.15,0.95,dd)*smoothstep(0.7,0.95,dd)*0.28-smoothstep(0.9,0.3,dd)*0.16)*step(0.35,h21(ci+1.9));}
  a+=0.12*(fbm(sp*9.)-0.5);
  vec3 mc=mix(vec3(0.3,0.015,0.008),vec3(1.25,0.14,0.04),clamp(a,0.,1.))*pow(z,0.4)*(1.05+0.5*uMids);
  col=mix(col,mc,smoothstep(1.,0.97,r2));
 }
 vec2 p=d.xz/(max(el,0.)+0.1); vec2 uv=p*0.3+vec2(uT*0.012,uT*0.004);
 float cov=mix(0.36,0.6,smoothstep(0.02,0.5,el))+0.14*smoothstep(0.985,1.,md);
 float th=cl(uv,cov); float al=smoothstep(0.,0.45,th)*smoothstep(-0.02,0.05,el);
 float th2=cl(uv+normalize(uMoon.xz-d.xz+0.001)*0.07,cov);
 float near=pow(max(md,0.),5.);
 vec3 cc=vec3(0.02,0.006,0.006)+vec3(0.5,0.05,0.02)*0.1*exp(-max(el,0.)*5.);
 cc+=vec3(1.5,0.33,0.08)*(exp(-th*2.6)*near*1.5+clamp(th-th2,0.,1.)*(0.12+0.9*near));
 for(int i=0;i<2;i++){float f=pow(max(dot(d,uFlash[i].xyz),0.),18.)*uFlash[i].w; cc+=vec3(0.55,1.,0.92)*f*(0.25+0.9*th)*2.5; col+=vec3(0.3,0.6,0.55)*f*0.25;}
 col=mix(col,cc,al);
 float bank=0.04+0.1*fbm(vec2(atan(d.x,d.z)*5.,1.7)); float bk=smoothstep(bank,bank-0.035,el);
 col=mix(col,vec3(0.025,0.006,0.006)+vec3(1.2,0.22,0.05)*near*0.3*smoothstep(bank-0.04,bank,el),bk*0.9);
 gl_FragColor=vec4(col,1.);
}`;
  const GRID_VS_HEAD = `attribute vec3 position; uniform mat4 viewProjection; uniform vec2 uCamXZ; varying vec3 vW; varying vec2 vB; varying float vFold;
`;
  const OCEAN_VS = COMMON + GRID_VS_HEAD + `uniform vec4 uWave[8]; uniform vec4 uShock;
void main(){
 vec2 b=uCamXZ+position.xz; float r=length(position.xz); vec3 p=vec3(b.x,0.,b.y); float fold=0.;
 for(int i=0;i<6;i++){vec4 w=uWave[i]; float k=length(w.xy); float att=smoothstep(1.2,3.5,6.2832/k/(r*0.05+0.01));
  float ph=w.x*b.x+w.y*b.y-w.w*uT; float a=w.z*att; float q=0.75/(k*6.*max(w.z,0.01));
  p.xz+=q*a*(w.xy/k)*cos(ph); p.y+=a*sin(ph); fold+=q*k*a*sin(ph);}
 float sd=length(b-uShock.xy); float ring=exp(-sq((sd-uShock.z)/5.))*uShock.w; p.y+=ring*2.6;
 vW=p; vB=b; vFold=fold+ring*0.8; gl_Position=viewProjection*vec4(p,1.);
}`;
  const OCEAN_FS = COMMON + `varying vec3 vW; varying vec2 vB; varying float vFold;
uniform vec4 uWave[8]; uniform vec4 uShock; uniform vec3 uMoon; uniform vec3 uMoonCol; uniform vec4 uFlash[2]; uniform float uGlit; uniform float uBio;
void main(){
 vec3 V=uCam-vW; float d=length(V); V/=d;
 vec3 n=vec3(0.,1.,0.);
 for(int i=0;i<8;i++){vec4 w=uWave[i]; float ph=w.x*vB.x+w.y*vB.y-w.w*uT; float c=w.z*cos(ph); n.x-=w.x*c; n.z-=w.y*c;}
 float fade=1./(1.+d*0.02);
 vec2 e=vec2(0.12,0.); vec2 q=vB*0.9+vec2(uT*0.35,uT*0.22); vec2 q2=vB*2.3-vec2(uT*0.5,-uT*0.3);
 float h0=vn(q)+0.5*vn(q2); n.x-=((vn(q+e)+0.5*vn(q2+e*2.5))-h0)*3.2*fade; n.z-=((vn(q+e.yx)+0.5*vn(q2+e.yx*2.5))-h0)*3.2*fade;
 n=normalize(n);
 float fr=0.02+0.98*pow(1.-max(dot(n,V),0.),5.);
 vec3 R=reflect(-V,n); R.y=abs(R.y);
 float az=pow(max(dot(normalize(R.xz+0.0001),normalize(uMoon.xz)),0.),3.);
 vec3 refl=vec3(0.01,0.004,0.005)+vec3(0.55,0.06,0.02)*exp(-R.y*6.)*(0.1+0.9*az)*0.7+vec3(0.8,0.12,0.03)*pow(max(dot(R,uMoon),0.),6.)*0.5;
 for(int i=0;i<2;i++) refl+=vec3(0.5,1.,0.92)*pow(max(dot(R,uFlash[i].xyz),0.),6.)*uFlash[i].w*0.9;
 float rl=max(dot(R,uMoon),0.);
 float spec=pow(rl,28.)*0.5+pow(rl,220.)*7.;
 vec2 gc=vB*(3.+10.*fade); vec2 gi=floor(gc); vec3 n2=normalize(n+vec3(h21(gi)-0.5,0.,h21(gi+5.3)-0.5)*0.5);
 float tw=0.5+0.5*sin(uT*7.+h21(gi+9.)*40.);
 spec+=pow(max(dot(reflect(-V,n2),uMoon),0.),700.)*90.*uGlit*tw;
 vec3 deep=vec3(0.003,0.011,0.013);
 float crest=clamp(vW.y*0.35+0.4,0.,1.);
 vec3 sss=vec3(0.,0.2,0.17)*crest*crest*(0.2+0.8*pow(max(dot(V.xz,-normalize(uMoon.xz)),0.),2.))*0.6;
 vec3 col=mix(deep+sss,refl,fr)+uMoonCol*spec;
 float lace=fbm(vB*1.3+vec2(uT*0.1,0.));
 float foam=smoothstep(0.5,0.8,vFold+lace*0.45)*smoothstep(0.35,0.6,fbm(vB*4.+3.));
 float bio=pow(vn(vB*2.2+vec2(0.,uT*0.2)),5.)*(0.25+uBio*2.2)*fade*2.+foam*(0.4+uBio*1.5);
 col+=foam*vec3(0.36,0.2,0.17)*(0.4+uMoonCol*0.5)+vec3(0.02,0.95,0.75)*bio*0.5;
 float sd=length(vB-uShock.xy); float ring=exp(-sq((sd-uShock.z)/5.))*uShock.w;
 col+=ring*(vec3(0.1,1.,0.85)*1.6+vec3(0.6,0.4,0.35)*lace);
 for(int i=0;i<2;i++) col+=vec3(0.3,0.6,0.55)*uFlash[i].w*0.06*(0.4+n.y);
 vec3 hz=vec3(0.02,0.006,0.006)+vec3(0.5,0.06,0.02)*(0.1+0.9*pow(max(dot(normalize(-V.xz),normalize(uMoon.xz)),0.),3.))*0.55;
 col=mix(hz,col,exp(-d*0.0022));
 gl_FragColor=vec4(col,1.);
}`;
  const BED_VS = COMMON + GRID_VS_HEAD + `uniform float uFloorY;
void main(){
 vec2 b=uCamXZ+position.xz; float h=fbm(b*0.045)*9.+vn(b*0.21)*1.6-5.;
 vec3 p=vec3(b.x,uFloorY+h,b.y); vW=p; vB=b; vFold=h; gl_Position=viewProjection*vec4(p,1.);
}`;
  const BED_FS = COMMON + `varying vec3 vW; varying vec2 vB; varying float vFold;
void main(){
 vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(N.y<0.) N=-N;
 vec3 V=uCam-vW; float d=length(V); V/=d;
 float g=fbm(vB*0.9); vec3 alb=mix(vec3(0.012,0.011,0.011),vec3(0.07,0.062,0.058),g*g);
 float ca=caust(vB*0.3,uT);
 vec3 col=alb*(uAmb*0.8+uKeyCol*max(N.y,0.)*(0.5+uKick.w*ca));
 col+=alb*vec3(0.5,0.6,0.7)*ca*max(N.y,0.)*uKick.w*2.2;
 col+=alb*headlight(vW,N)*1.5;
 float sp=pow(vn(vB*9.),24.)*200.; col+=vec3(0.03,1.,0.8)*sp*(0.1+0.4*uKick.y)*0.4;
 float pch=smoothstep(0.5,0.75,vn(vB*0.09+3.)); float crack=smoothstep(0.035,0.,abs(vn(vB*0.55)-0.5))+0.5*smoothstep(0.03,0.,abs(vn(vB*1.3+9.)-0.5));
 col+=vec3(1.,0.06,0.03)*pch*crack*(0.6+0.4*sin(uT*1.4+vB.x*0.3))*(0.5+1.2*uPulse.a);
 col+=alb*uPulse.rgb*0.3/(1.+d*0.05);
 gl_FragColor=vec4(fogit(col,d),1.);
}`;
  const PART_VS = COMMON + `attribute vec3 position;
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
uniform mat4 view; uniform mat4 projection; uniform float uKillY; varying vec2 vUv; varying vec3 vC;
void main(){
 float age=uT-world0.w; float life=world1.w; float k=age/max(life,0.001);
 vec3 v0=world1.xyz; float drag=world3.x; float g=world3.y;
 float te=drag>0.001?(1.-exp(-drag*age))/drag:age;
 vec3 p=world0.xyz+v0*te+vec3(0.,-0.5*g*age*age,0.);
 p.xz+=world3.z*vec2(sin(age*1.7+world3.w*40.),cos(age*1.3+world3.w*70.));
 vec3 vel=v0*exp(-drag*age)+vec3(0.,-g*age,0.);
 vec4 vp=view*vec4(p,1.); vec3 vv=(view*vec4(vel,0.)).xyz;
 float sv=length(vv.xy); vec2 dir=sv>0.001?vv.xy/sv:vec2(0.,1.); vec2 perp=vec2(-dir.y,dir.x);
 float st=1.+world2.w*sv*0.07;
 vp.xy+=(perp*position.x+dir*position.y*st)*world2.x*(0.7+0.6*k);
 gl_Position=projection*vp;
 float fd=smoothstep(0.,0.05,k)*(1.-k)*(1.-k)*smoothstep(uKillY-0.5,uKillY+0.3,p.y);
 if(age<0.||k>=1.||life<=0.) {gl_Position=vec4(0.,0.,-10.,1.); fd=0.;}
 vC=mix(mix(vec3(1.,0.55,0.36),uKeyCol*1.2+vec3(0.25),0.5),vec3(0.06,1.,0.8),world2.y)*world2.z*fd/sqrt(st)*exp(-length(vp.xyz)*uFog.w*0.6);
 vUv=position.xy*2.;
}`;
  const PART_FS = `precision highp float; varying vec2 vUv; varying vec3 vC;
void main(){float d=dot(vUv,vUv); gl_FragColor=vec4(vC*exp(-d*3.5)*step(d,1.),1.);}`;

  // ------------------------------------------------------------------ helpers
  const COMMON_U = ['world', 'viewProjection', 'view', 'projection', 'uCam', 'uFwd', 'uT', 'uFog', 'uAmb', 'uKeyDir', 'uKeyCol', 'uHead', 'uPulse', 'uKick', 'uBulge'];
  function mkMat(name, vs, fs, o) {
    const B = S.B, st = B.Effect.ShadersStore, fbmN = S.med ? 3 : 4;      // lookfix: one octave less (the sky and the ocean are the full-screen cost)
    const pre = '#define FBM_N ' + fbmN + '\n' + (o.defines || []).map((d) => '#define ' + d + '\n').join('');
    st['sub3d_' + name + 'VertexShader'] = pre + vs; st['sub3d_' + name + 'FragmentShader'] = pre + fs;
    const m = new B.ShaderMaterial('sub3d-' + name, S.scene, { vertex: 'sub3d_' + name, fragment: 'sub3d_' + name }, {
      attributes: ['position', 'normal', 'uv'].concat(o.attrs || []), uniforms: COMMON_U.concat(o.uniforms || []), samplers: o.samplers || [],
      needAlphaBlending: !!o.add,
    });
    m.backFaceCulling = false;
    m.setFloat2 = (n, x, y) => m.setArray2(n, [x, y]); m.setFloat3 = (n, x, y, z) => m.setArray3(n, [x, y, z]); m.setFloat4 = (n, x, y, z, w) => m.setArray4(n, [x, y, z, w]);
    if (o.add) { m.alphaMode = B.Engine.ALPHA_ADD; m.disableDepthWrite = true; }
    S.mats.push(m); return m;
  }
  /** a model of the folder -> ONE clean mesh in Babylon space (nose +Z, up +Y, length 1) and its base colour texture */
  async function model(file, pick) {
    const B = S.B, res = await S.ctx.load(file), out = {};
    const withGeo = res.meshes.filter((m) => m.getTotalVertices && m.getTotalVertices() > 0);
    for (const src of withGeo) {
      if (pick && !pick(src.name)) continue;
      src.computeWorldMatrix(true); const wm = src.getWorldMatrix();
      const pos = src.getVerticesData('position'), nor = src.getVerticesData('normal'), uv = src.getVerticesData('uv'), idx = src.getIndices();
      const P = new Float32Array(pos.length), N = new Float32Array(pos.length), v = new B.Vector3();
      for (let i = 0; i < pos.length; i += 3) {
        B.Vector3.TransformCoordinatesFromFloatsToRef(pos[i], pos[i + 1], pos[i + 2], wm, v); P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z;
        if (nor) { B.Vector3.TransformNormalFromFloatsToRef(nor[i], nor[i + 1], nor[i + 2], wm, v); v.normalize(); N[i] = v.x; N[i + 1] = v.y; N[i + 2] = v.z; }
      }
      const mesh = new B.Mesh('sub3d-' + src.name, S.scene), vd = new B.VertexData();
      vd.positions = P; vd.indices = idx; vd.normals = N; if (uv) vd.uvs = uv; else vd.uvs = new Float32Array(pos.length / 3 * 2);
      if (!nor) B.VertexData.ComputeNormals(P, idx, N);
      vd.applyToMesh(mesh); mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
      const sm = src.material, tex = sm && (sm.albedoTexture || sm.diffuseTexture || sm.baseTexture) || null;
      out[src.name] = { mesh, tex };
      if (!out.first) out.first = out[src.name];
    }
    for (const m of res.meshes) { if (m.material) { m.material.dispose(true, false); m.material = null; } }
    for (const m of res.meshes.slice().reverse()) m.dispose(false, false);
    for (const t of res.transformNodes || []) t.dispose();
    return out;
  }
  /** a thin-instanced species: matrices + a vec4 each (phase, amplitude, glow, seed) */
  function species(mesh, mat, n) {
    const sp = { mesh, mat, n, m: new Float32Array(16 * n), c: new Float32Array(4 * n) };
    for (let i = 0; i < n; i++) sp.m[i * 16 + 15] = 1;
    mesh.material = mat; mesh.thinInstanceSetBuffer('matrix', sp.m, 16, false); mesh.thinInstanceSetBuffer('cinfo', sp.c, 4, false);
    S.species.push(sp); return sp;
  }
  function put(sp, i, x, y, z, yaw, pitch, roll, sc, ph, amp, glow) {
    const B = S.B; B.Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, S.q); S.v.set(x, y, z); S.sc.set(sc, sc, sc);
    B.Matrix.ComposeToRef(S.sc, S.q, S.v, S.M); S.M.copyToArray(sp.m, i * 16);
    const c = sp.c, k = i * 4; c[k] = ph; c[k + 1] = amp; c[k + 2] = glow; c[k + 3] = i * 1.37;
  }
  function hide(sp, i) { const m = sp.m, k = i * 16; for (let j = 0; j < 15; j++) m[k + j] = 0; m[k + 13] = -9999; }
  function flush(sp) { sp.mesh.thinInstanceBufferUpdated('matrix'); sp.mesh.thinInstanceBufferUpdated('cinfo'); }
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const ysOf = (r) => 1 + 0.12 * sm(3.3, 4.2, r) * (1 - sm(5.5, 7, r)), liftOf = (r) => 0.72 * (r * ysOf(r) - Math.min(r, 3.2));
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // ---- particles: ballistic sprites, computed in the vertex shader; the CPU only writes a particle when it is born
  function emit(x, y, z, vx, vy, vz, life, size, teal, bright, stretch, drag, grav, wob) {
    const P = S.part, k = P.cur * 16, m = P.m; P.cur = (P.cur + 1) % P.n; P.dirty = true;
    m[k] = x; m[k + 1] = y; m[k + 2] = z; m[k + 3] = S.t; m[k + 4] = vx; m[k + 5] = vy; m[k + 6] = vz; m[k + 7] = life;
    m[k + 8] = size; m[k + 9] = teal; m[k + 10] = bright; m[k + 11] = stretch; m[k + 12] = drag; m[k + 13] = grav; m[k + 14] = wob || 0; m[k + 15] = Math.random();
  }
  function burst(n, x, y, z, sp, up, o) {
    o = o || {}; n = S.med ? n >> 1 : n;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * sp, u = up * (0.35 + 0.65 * Math.random());
      emit(x + Math.cos(a) * (o.rad || 0) * Math.random(), y, z + Math.sin(a) * (o.rad || 0) * Math.random(), Math.cos(a) * r + (o.vx || 0), u, Math.sin(a) * r + (o.vz || 0),
        (o.life || 2.2) * (0.5 + 0.7 * Math.random()), (o.size || 0.35) * (0.4 + 1.2 * Math.random()), Math.random() < (o.teal === undefined ? 0.4 : o.teal) ? 1 : 0, (o.bright || 0.8) * (0.4 + Math.random()), o.stretch === undefined ? 1 : o.stretch, o.drag === undefined ? 0.5 : o.drag, o.grav === undefined ? 9.8 : o.grav, o.wob || 0);
    }
  }
  function clearParts() { const P = S.part; for (let i = 0; i < P.n; i++) P.m[i * 16 + 7] = 0; P.dirty = true; }

  // ---- the rail: nodes every SEG metres, made ahead of the train; an act change re-dresses the nodes not yet near
  function nodeAfter(p, kind, n) {
    const lap = S.lap, s = n * SEG, yawT = kind === ACT.STATION ? 0 : (kind === ACT.FINALE ? 0.1 * Math.sin(s / 140) : (0.42 * Math.sin(s / 85 + lap * 1.7) + 0.2 * Math.sin(s / 31 + lap)) * sm(0, 60, s - S.yawFrom));
    const yaw = lerp(p.yaw, yawT + S.swerve * sm(0, 30, s - S.swerveAt) * (1 - sm(40, 110, s - S.swerveAt)), 0.5), pitch = lerp(p.pitch, SLOPE[kind], 0.12), cp = Math.cos(pitch);
    return { n, kind, yaw, pitch, r: lerp(p.r, RAD[kind], kind === ACT.REVEAL || p.r > 6 ? 0.22 : 0.3), x: p.x + SEG * Math.sin(yaw) * cp, y: kind === ACT.FINALE ? 3.2 : p.y + SEG * Math.sin(pitch), z: p.z + SEG * Math.cos(yaw) * cp };
  }
  function resetRail(kind, y) {
    S.nodes = [{ n: 0, kind, yaw: 0, pitch: 0, r: RAD[kind], x: 0, y: y || 0, z: kind === ACT.STATION ? -30 : -BACK * SEG }];
    S.yawFrom = kind === ACT.STATION ? 24 * SEG : 0; S.swerve = 0; S.swerveAt = -1e6;
    while (S.nodes.length < NN) { const p = S.nodes[S.nodes.length - 1]; S.nodes.push(nodeAfter(p, kind === ACT.STATION && p.z > 38 ? ACT.DESCENT : kind, p.n + 1)); }
    S.f = kind === ACT.STATION ? 2.7 : BACK;
  }
  function redress(kind) {
    const from = Math.floor(S.f) + 7;
    for (let i = from; i < S.nodes.length; i++) S.nodes[i] = nodeAfter(S.nodes[i - 1], kind, S.nodes[i - 1].n + 1);
  }
  function advanceRail(kind) {
    while (S.f > BACK + 1) { S.nodes.shift(); S.f -= 1; const p = S.nodes[S.nodes.length - 1]; S.nodes.push(nodeAfter(p, kind, p.n + 1)); }
  }
  /** the rail's frame `ahead` metres in front of the train -> S.fr { x, y, z, yaw, pitch, r, kind } */
  function frameAt(ahead, out) {
    const f = clamp(S.f + ahead / SEG, 0, S.nodes.length - 1.001), i = Math.floor(f), t = f - i, a = S.nodes[i], b = S.nodes[i + 1], o = out || S.fr;
    o.x = lerp(a.x, b.x, t); o.y = lerp(a.y, b.y, t); o.z = lerp(a.z, b.z, t); o.yaw = lerp(a.yaw, b.yaw, t); o.pitch = lerp(a.pitch, b.pitch, t); o.r = lerp(a.r, b.r, t); o.kind = a.kind; return o;
  }
  /** a point in the rail's frame (side, up, ahead of that frame) -> S.w */
  function railPoint(fr, side, up) { const cy = Math.cos(fr.yaw), sy = Math.sin(fr.yaw); S.w.set(fr.x + side * cy, fr.y + up, fr.z - side * sy); return S.w; }

  function setAct(k) { if (S.act === k) return; S.act = k; S.actT = 0; if (k !== ACT.FINALE && k !== ACT.STATION) redress(k); }
  function pickRoute() {
    const v = S.votes; let r = v.shark === v.octo ? (S.lap % 2 === 0 ? 'octo' : 'shark') : (v.shark > v.octo ? 'shark' : 'octo');
    if (S.route === r && v.shark === v.octo && S.routeN > 0) r = r === 'shark' ? 'octo' : 'shark';
    S.route = r; S.routeN++; v.shark = 0; v.octo = 0;
    S.swerve = r === 'shark' ? -0.55 : 0.55; S.swerveAt = (S.nodes[Math.floor(S.f)].n + 8) * SEG;
    S.sign.set(r === 'shark' ? 'SHARK ROUTE' : 'OCTOPUS ROUTE'); S.signAge = 0;
  }
  function goSurface() {
    S.mode = 'surf'; S.act = ACT.FINALE; S.actT = 0; S.finT = 0; S.diving = -1; S.side = S.lap % 2 === 0 ? -1 : 1; S.breach = null; S.breachAt = 0.7; S.nextBreach = 99;
    resetRail(ACT.FINALE, 3.2); clearParts(); show();
    burst(900, 0, 0.2, 6, 9, 15, { rad: 4, size: 0.5, bright: 1.3, teal: 0.5, life: 2.6 });
    S.shock = { x: 0, z: 4, t: S.t };
  }
  function goUnder() {
    S.mode = 'under'; S.lap++; S.act = ACT.DESCENT; S.actT = 0; S.underT = 0; S.depthK = 0; S.diving = -1;
    resetRail(ACT.DESCENT, 0); clearParts(); show();
    for (let i = 0; i < 300; i++) emit((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, 4 + Math.random() * 30, 0, 1 + Math.random() * 2, -3, 3, 0.12, 0.5, 0.8, 0, 0.6, -1.5, 0.3);
  }
  function show() {
    const u = S.mode === 'under', st = u && S.lap === 0;
    S.dome.material = u ? S.waterMat : S.skyMat; S.grid.material = u ? S.bedMat : S.oceanMat;
    for (const m of S.station) m.setEnabled(st);
    S.glass.mesh.setEnabled(u);
  }

  VTWorld3D.register({
    id: 'subway3d', name: 'Subway Beneath the Sea',
    async create(ctx) {
      const B = ctx.BABYLON, scene = ctx.scene, med = ctx.quality === 'med';
      S = { ctx, B, scene, med, mats: [], species: [], t: 0, M: new B.Matrix(), q: new B.Quaternion(), v: new B.Vector3(), w: new B.Vector3(), sc: new B.Vector3(1, 1, 1), fr: {}, fr0: {}, fr1: {},
        mode: 'under', act: ACT.STATION, actT: 0, lap: 0, underT: 0, depthK: 0, route: 'octo', routeN: 0, votes: { shark: 0, octo: 0 }, speed: 0, f: BACK, nodes: [],
        kickPeak: 0, hat: 0, hatStep: 0, prevHighs: 0, scatter: 0, bulge: 0, mouthWas: 0, flash: [{ x: 0, y: 0.3, z: 1, i: 0 }, { x: 0, y: 0.3, z: 1, i: 0 }], lights: 1, black: 0, miniDrop: 0,
        gift: null, signAge: 99, levi: -1, pass: -1, passSide: 1, finT: 0, diving: -1, shock: { x: 0, z: 0, t: -99 }, breach: null, side: -1, lookY: 0, lookP: 0, roll: 0, handX: [0, 0], prevYaw: 0 };
      scene.fogMode = B.Scene.FOGMODE_NONE; ctx.camera.minZ = 0.2; ctx.camera.maxZ = 5000;
      // ---- the models
      const [whale, shark, fish, manta, jelly, octo, parts, station] = await Promise.all([model('whale.glb'), model('shark.glb'), model('fish.glb'), model('manta.glb'), model('jelly.glb'), model('octopus.glb'), model('tubeparts.glb'), model('station.glb')]);
      const cu = ['uTex', 'uRim', 'uGlowCol', 'uWet', 'uFloorY'], creature = (name, def, tex, rim, glow, wet) => { const m = mkMat(name, CREATURE_VS, CREATURE_FS, { defines: [].concat(def), attrs: ['cinfo'], uniforms: cu, samplers: ['uTex'] }); m.setTexture('uTex', tex); m.setColor3('uRim', rim); m.setColor3('uGlowCol', glow); m.setFloat('uWet', wet); return m; };
      const C3 = (r, g, b) => new B.Color3(r, g, b);
      S.NF = med ? 170 : 420; S.NJ = med ? 24 : 46;      // lookfix: fewer fish and jellies (still two schools, still a garden)
      S.fish = species(fish.first.mesh, creature('fish', 'M_FISH', fish.first.tex, C3(0.5, 0.4, 0.4), C3(1.3, 1.05, 0.95), 1.15), S.NF);
      S.shark = species(shark.first.mesh, creature('shark', 'M_FISH', shark.first.tex, C3(0.35, 0.3, 0.3), C3(1, 0.1, 0.06), 0.9), 4);
      S.whaleMat = creature('whale', 'M_WHALE', whale.first.tex, C3(0.9, 0.12, 0.05), C3(0.05, 1, 0.8), 0.8);
      S.whale = species(whale.first.mesh, S.whaleMat, 1);
      S.manta = species(manta.first.mesh, creature('manta', 'M_MANTA', manta.first.tex, C3(0.35, 0.3, 0.3), C3(1, 0.1, 0.06), 0.9), 3);
      S.jelly = species(jelly.first.mesh, creature('jelly', 'M_JELLY', jelly.first.tex, C3(0, 0, 0), C3(1, 0.07, 0.05), 1), S.NJ);
      S.octo = species(octo.first.mesh, creature('octo', 'M_OCTO', octo.first.tex, C3(0.9, 0.12, 0.08), C3(1, 0.12, 0.06), 1.5), 5);
      S.fp = new Float32Array(S.NF * 3); S.fs = new Float32Array(S.NF * 4);
      for (let i = 0; i < S.NF; i++) { S.fs[i * 4] = Math.random(); S.fs[i * 4 + 1] = Math.random(); S.fs[i * 4 + 2] = Math.random(); S.fs[i * 4 + 3] = Math.random(); S.fp[i * 3 + 2] = 30 + Math.random() * 40; S.fp[i * 3 + 1] = -3; }
      // ---- the tube
      const chromeU = ['uTint'];
      S.ribMat = mkMat('rib', CHROME_VS, CHROME_FS, { defines: ['BULGE', 'RIBSTRIP'], uniforms: chromeU }); S.ribMat.setColor3('uTint', C3(1, 0.97, 0.95));
      S.railMat = mkMat('rail', CHROME_VS, CHROME_FS, { uniforms: chromeU }); S.railMat.setColor3('uTint', C3(0.1, 0.095, 0.095));
      S.glassMat = mkMat('glass', GLASS_VS, GLASS_FS, { add: true });
      const inst = (mesh, mat) => { const sp = { mesh, mat, n: NN, m: new Float32Array(16 * NN) }; mesh.material = mat; for (let i = 0; i < NN; i++) hide(sp, i); mesh.thinInstanceSetBuffer('matrix', sp.m, 16, false); return sp; };
      const part = (k) => (parts[k] || parts[Object.keys(parts).find((n) => n.toLowerCase().indexOf(k) === 0 && n !== 'first')]).mesh;
      S.rib = inst(part('rib'), S.ribMat); S.glass = inst(part('glass'), S.glassMat); S.rails = inst(part('rails'), S.railMat); S.glass.mesh.alphaIndex = 5;
      const fl = new B.Mesh('sub3d-floor', scene), fv = new B.VertexData(); fv.positions = [-0.69, -0.735, 0, 0.69, -0.735, 0, 0.69, -0.735, 1, -0.69, -0.735, 1]; fv.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; fv.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; fv.indices = [0, 2, 1, 0, 3, 2]; fv.applyToMesh(fl); fl.isPickable = false; fl.alwaysSelectAsActiveMesh = true;
      S.floorMat = mkMat('floor', CHROME_VS, FLOOR_FS, {}); fl.material = S.floorMat; S.floorSp = { m: new Float32Array(16 * NN) }; fl.thinInstanceSetBuffer('matrix', S.floorSp.m, 16, false); S.floor = fl;
      // ---- the cavern's dressing: rock arches, a kelp forest, bioluminescent coral, all planted on the seabed by the vertex shader
      const n3 = (x, y, z) => { const h = (a, b, c) => hash(a * 1.31 + b * 17.7 + c * 113.3), xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi, L = (a, b, u) => a + (b - a) * u * u * (3 - 2 * u);
        return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), fx), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy), L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx), fy), fz); };
      const lump = (mesh, amp, f, swap) => { const P = mesh.getVerticesData('position'), Nn = mesh.getVerticesData('normal'), ix = mesh.getIndices();
        for (let i = 0; i < P.length; i += 3) { if (swap) { const y = P[i + 1]; P[i + 1] = P[i + 2]; P[i + 2] = y; const ny = Nn[i + 1]; Nn[i + 1] = Nn[i + 2]; Nn[i + 2] = ny; }
          const d = (n3(P[i] * f + 9, P[i + 1] * f + 9, P[i + 2] * f + 9) - 0.5) * amp + (n3(P[i] * f * 3 + 5, P[i + 1] * f * 3 + 5, P[i + 2] * f * 3 + 5) - 0.5) * amp * 0.4; P[i] += Nn[i] * d; P[i + 1] += Nn[i + 1] * d; P[i + 2] += Nn[i + 2] * d; }
        if (swap) for (let i = 0; i < ix.length; i += 3) { const a = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = a; }
        B.VertexData.ComputeNormals(P, ix, Nn); mesh.setVerticesData('position', P); mesh.setVerticesData('normal', Nn); mesh.setIndices(ix); mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; return mesh; };
      S.plantMats = []; const plant = (name, def, rim, glow) => { const m = creature(name, [def, 'M_PLANT'], fish.first.tex, rim, glow, 1); S.plantMats.push(m); return m; };
      S.arch = species(lump(B.MeshBuilder.CreateTorus('sub3d-arch', { diameter: 2, thickness: 0.36, tessellation: 30 }, scene), 0.2, 2.2, true), plant('arch', 'M_ROCK', C3(0.05, 0.07, 0.08), C3(0, 0, 0)), 7);
      S.NC = med ? 26 : 56; S.coral = species(lump(B.MeshBuilder.CreateIcoSphere('sub3d-coral', { radius: 0.5, subdivisions: 3 }, scene), 0.5, 2.6, false), plant('coral', 'M_CORAL', C3(0.02, 0.2, 0.16), C3(0.03, 1, 0.75)), S.NC);
      { const kp = [], ki = [], seg = 18, quad = (a, b, c, d) => { const o = kp.length / 3; kp.push(...a, ...b, ...c, ...d); ki.push(o, o + 1, o + 2, o, o + 2, o + 3); };
        for (let j = 0; j < seg; j++) { const y0 = j / seg, y1 = (j + 1) / seg, w = 0.006;
          quad([-w, y0, 0], [w, y0, 0], [w, y1, 0], [-w, y1, 0]);
          if (j > 2) { const sd = j % 2 ? 1 : -1, l = 0.075 * (1 - 0.6 * y0), tw = 0.5 * j; const cx = Math.cos(tw) * sd, cz = Math.sin(tw) * sd;
            quad([0, y0, 0], [cx * l * 0.5, y0 - 0.012, cz * l * 0.5], [cx * l, y0 + 0.03, cz * l], [cx * l * 0.45, y0 + 0.034, cz * l * 0.45]); } }
        const km = new B.Mesh('sub3d-kelp', scene), kv = new B.VertexData(), kn = []; B.VertexData.ComputeNormals(kp, ki, kn); kv.positions = kp; kv.indices = ki; kv.normals = kn; kv.uvs = new Float32Array(kp.length / 3 * 2); kv.applyToMesh(km); km.isPickable = false; km.alwaysSelectAsActiveMesh = true;
        S.NK = med ? 50 : 110; S.kelp = species(km, plant('kelp', 'M_KELP', C3(0.02, 0.12, 0.09), C3(0.02, 0.5, 0.35)), S.NK); }
      // ---- the station
      S.station = [];
      const stKind = { st_floor: 0, st_wall: 1, st_lamps: 2, st_bench: 3 };
      for (const name of Object.keys(station)) {
        if (name === 'first') continue; const mesh = station[name].mesh; mesh.alwaysSelectAsActiveMesh = false; S.station.push(mesh);
        const base = Object.keys(stKind).find((k) => name.indexOf(k) === 0);
        if (base) { const m = mkMat(name.replace(/[^a-z0-9_]/gi, ''), CHROME_VS, STATION_FS, { uniforms: ['uKind', 'uLamp'] }); m.setFloat('uKind', stKind[base]); m.setFloat('uLamp', 1); mesh.material = m; }
        else mesh.material = name.indexOf('st_rails') === 0 ? S.railMat : (S.stRibMat || (S.stRibMat = (() => { const m = mkMat('strib', CHROME_VS, CHROME_FS, { uniforms: chromeU }); m.setColor3('uTint', C3(1, 0.93, 0.88)); return m; })()));
      }
      // ---- the water / the sky, the sea bed / the ocean (one dome, one polar grid; the material changes with the place)
      S.dome = B.MeshBuilder.CreateSphere('sub3d-dome', { diameter: 2, segments: 20, sideOrientation: B.Mesh.BACKSIDE }, scene); S.dome.scaling.setAll(3600); S.dome.isPickable = false; S.dome.alwaysSelectAsActiveMesh = true;
      S.waterMat = mkMat('water', DOME_VS, WATER_FS, { uniforms: ['uTop', 'uRay'] });
      S.skyMat = mkMat('sky', DOME_VS, SKY_FS, { uniforms: ['uMoon', 'uMoonR', 'uMids', 'uFlash'] });
      const NA = med ? 110 : 180, NR = med ? 84 : 130, pos = new Float32Array((NA + 1) * (NR + 1) * 3), idx = [];
      for (let j = 0; j <= NR; j++) { const r = 0.5 * Math.pow(3000 / 0.5, j / NR); for (let i = 0; i <= NA; i++) { const a = (i / NA - 0.5) * 3.6, k = (j * (NA + 1) + i) * 3; pos[k] = Math.sin(a) * r; pos[k + 2] = Math.cos(a) * r; } }
      for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      S.grid = new B.Mesh('sub3d-grid', scene); const gv = new B.VertexData(); gv.positions = pos; gv.indices = idx; gv.applyToMesh(S.grid); S.grid.isPickable = false; S.grid.alwaysSelectAsActiveMesh = true;
      S.oceanMat = mkMat('ocean', OCEAN_VS, OCEAN_FS, { uniforms: ['uCamXZ', 'uWave', 'uShock', 'uMoon', 'uMoonCol', 'uFlash', 'uGlit', 'uBio'] });
      S.bedMat = mkMat('bed', BED_VS, BED_FS, { uniforms: ['uCamXZ', 'uFloorY'] });
      S.moon = new B.Vector3(Math.sin(0.17) * Math.cos(0.47), Math.sin(0.47), Math.cos(0.17) * Math.cos(0.47));
      S.waves = [[0.35, 95, 1.5], [-0.5, 58, 0.95], [0.9, 36, 0.6], [-1.2, 23, 0.36], [0.1, 14, 0.2], [1.6, 9, 0.12], [-0.8, 5.5, 0.07], [0.6, 3.4, 0.045]].map(([a, l, amp]) => { const k = 6.2832 / l; return { kx: Math.sin(a) * k, kz: -Math.cos(a) * k, amp, om: Math.sqrt(9.8 * k) }; });
      S.waveArr = new Float32Array(32);
      // ---- the particles
      const pn = med ? 2200 : 6500, pm = B.MeshBuilder.CreatePlane('sub3d-part', { size: 1 }, scene); pm.isPickable = false; pm.alwaysSelectAsActiveMesh = true; pm.alphaIndex = 30;
      S.partMat = mkMat('part', PART_VS, PART_FS, { add: true, uniforms: ['uKillY'] }); pm.material = S.partMat;
      S.part = { n: pn, m: new Float32Array(pn * 16), cur: 0, dirty: true, mesh: pm }; pm.thinInstanceSetBuffer('matrix', S.part.m, 16, false);
      // ---- the words
      S.sign = ctx.text('OCTOPUS ROUTE', { size: 0.62, style: 'chrome', depth: 5 }); S.sign.node.setEnabled(false);
      S.gName = ctx.text('A VIEWER', { size: 0.8, style: 'chrome', depth: 6 }); S.gLine = ctx.text('SUMMONED THE KRAKEN', { size: 0.46, style: 'crimson', depth: 4 }); S.gName.node.setEnabled(false); S.gLine.node.setEnabled(false);
      resetRail(ACT.STATION, 2.3); show();
      // every shader now, not on first use
      const ready = [];
      for (const sp of S.species) ready.push(sp.mat.forceCompilationAsync(sp.mesh, { useInstances: true }));
      for (const sp of [S.rib, S.glass, S.rails]) ready.push(sp.mat.forceCompilationAsync(sp.mesh, { useInstances: true }));
      ready.push(S.partMat.forceCompilationAsync(pm, { useInstances: true })); ready.push(S.floorMat.forceCompilationAsync(S.floor, { useInstances: true }));
      for (const m of S.station) ready.push(m.material.forceCompilationAsync(m));
      for (const m of [S.waterMat, S.skyMat]) ready.push(m.forceCompilationAsync(S.dome));
      for (const m of [S.oceanMat, S.bedMat]) ready.push(m.forceCompilationAsync(S.grid));
      await Promise.all(ready);
    },
    quality(q) { if (S) S.lowQ = q === 'med'; },

    update(dt, a) {
      if (!S) return;
      dt = Math.min(dt, 0.1); S.t += dt; S.actT += dt;
      const { B, ctx } = S, cam = ctx.camera, t = S.t, face = a.face || {}, under = S.mode === 'under';
      const kick = a.kick || 0, bass = a.bass || 0, mids = a.mids || 0, highs = a.highs || 0, energy = a.energy || 0, beatN = (a.beatN || 0) + (a.beat || 0), phase = a.phase || 'intro';
      S.kickPeak = Math.max(S.kickPeak * Math.exp(-dt * 2.2), kick);
      // the hi-hats: every rise of the top end is one step of the dance
      const rise = highs - S.prevHighs; S.prevHighs = lerp(S.prevHighs, highs, Math.min(1, dt * 14));
      S.hat = Math.max(S.hat * Math.exp(-dt * 9), rise > 0.07 ? 1 : 0); if (rise > 0.07 && S.hat === 1 && t - (S.hatAt || 0) > 0.1) { S.hatStep++; S.hatAt = t; }
      S.hatEase = lerp(S.hatEase || 0, S.hatStep, Math.min(1, dt * 16));
      // ---- viewers, his hands, his mouth
      for (const ev of a.events || []) {
        if (ev.type === 'gift') {
          const big = (ev.coins || 0) * (ev.count || 1) >= 30 || /kraken|lion|universe|galaxy|rocket/i.test(ev.kind || ''), kind = big ? 'kraken' : (S.giftN = (S.giftN || 0) + 1) % 2 ? 'shark' : 'manta';
          S.gift = { kind, t: 0, side: S.gift ? -S.gift.side : 1 };
          S.gName.set(String(ev.name || 'A VIEWER').toUpperCase().slice(0, 20)); S.gLine.set(kind === 'kraken' ? 'SUMMONED THE KRAKEN' : kind === 'shark' ? 'SUMMONED A SHARK' : 'SUMMONED A MANTA');
        } else if (ev.type === 'vote') {
          const c = String(ev.choice || ''); if (['shark', 'sharks', 's', 'left', 'l', 'a', '1'].includes(c)) S.votes.shark++; else if (['octopus', 'octo', 'o', 'kraken', 'right', 'r', 'b', '2'].includes(c)) S.votes.octo++;
        } else if (ev.type === 'cmd' && ev.cmd === 'act') {
          const k = ACT_NAMES.indexOf(String(ev.arg || '').trim());
          if (k === ACT.FINALE) { if (under) goSurface(); } else if (k > 0) { if (!under) goUnder(); S.lap = Math.max(S.lap, 1); show(); S.underT = 30; S.depthK = k === ACT.DESCENT ? 0.2 : 1; if (k === ACT.TUNNEL) pickRoute(); S.act = -1; setAct(k); for (let i = 1; i < S.nodes.length; i++) S.nodes[i] = nodeAfter(S.nodes[i - 1], k, S.nodes[i - 1].n + 1); }
        } else if (ev.type === 'cmd' && ev.cmd === 'route') { S.votes[String(ev.arg).trim() === 'shark' ? 'shark' : 'octo'] += 99; }
      }
      let push = 0;
      if (a.hands && a.hands.on) {
        for (const e of a.hands.events || []) if (e.type === 'push') push = 1;
        (a.hands.list || []).forEach((h, i) => { const v = Math.abs(h.x - S.handX[i]) / Math.max(dt, 0.001); S.handX[i] = h.x; if (v > 1.6 && v < 30) push = 1; });
      }
      S.scatter = Math.max(S.scatter * Math.exp(-dt * 1.1), push, S.miniDrop);
      const mouth = face.on ? face.mouth || 0 : 0; S.bulge = lerp(S.bulge, mouth, Math.min(1, dt * 7));
      if (mouth > 0.5 && S.mouthWas <= 0.5) { const fr = frameAt(5); for (let i = 0; i < (S.med ? 60 : 130); i++) { const an = Math.random() * 6.2832, rr = under ? fr.r * 0.96 : 3; emit(fr.x + Math.cos(an) * rr, fr.y + Math.sin(an) * rr, fr.z + Math.random() * 8, Math.cos(an) * 1.5, 1.2 + Math.random() * 2, S.speed * 0.6, 2.5, 0.1 + Math.random() * 0.14, 0.7, 1.4, 0, 0.8, under ? -2.5 : 6, 0.25); } }
      S.mouthWas = mouth;

      // ---- the acts
      if (under) {
        S.underT += dt;
        const A = S.act;
        if (a.drop && S.underT > 18 && A !== ACT.STATION) goSurface();
        else {
          if (a.drop) S.miniDrop = 1;
          if (A === ACT.STATION) { if (frameAt(0).z > 34) { S.act = ACT.DESCENT; S.actT = 0; S.underT = 0; } }
          else if (phase === 'build' && A !== ACT.BUILD && S.underT > 8) setAct(ACT.BUILD);
          else if (phase === 'breakdown' && A !== ACT.LULL && A !== ACT.BUILD && S.underT > 8) setAct(ACT.LULL);
          else if (A === ACT.DESCENT && S.actT > 15 && phase !== 'breakdown') { pickRoute(); setAct(ACT.TUNNEL); }
          else if (A === ACT.TUNNEL && S.actT > 24) setAct(ACT.REVEAL);
          else if (A === ACT.REVEAL && S.actT > 28) { pickRoute(); setAct(ACT.TUNNEL); }
          else if (A === ACT.LULL && ((phase !== 'breakdown' && S.actT > 9) || S.actT > 40)) setAct(ACT.REVEAL);
          else if (A === ACT.BUILD && phase !== 'build' && phase !== 'silence' && S.actT > 14) setAct(ACT.REVEAL);
        }
      } else {
        S.finT += dt;
        if (S.diving < 0 && S.finT > 22 && (phase !== 'drop' || S.finT > 46)) S.diving = 0;
        if (S.diving >= 0) { S.diving += dt; if (S.diving > 1.9) goUnder(); }
      }
      S.miniDrop *= Math.exp(-dt * 2.5);
      const un = S.mode === 'under', act = S.act, silence = phase === 'silence' && un && act !== ACT.STATION;
      S.black = lerp(S.black, silence ? 1 : 0, Math.min(1, dt * (silence ? 14 : 5)));

      // ---- the train: speed by the act and the song, along the rail
      const riser = a.riser || 0;
      let want = act === ACT.STATION ? Math.min(9, 0.4 + S.actT * S.actT * 0.16) : act === ACT.DESCENT ? 11 + 8 * energy : act === ACT.TUNNEL ? 15 + 10 * energy : act === ACT.REVEAL ? 8 + 3 * energy : act === ACT.LULL ? 3.6 : act === ACT.BUILD ? 9 + 16 * riser + 5 * energy : 17 + 9 * energy;
      if (silence) want = 2; if (S.breach) want *= 1 - 0.65 * Math.sin(Math.PI * clamp(S.breach.u, 0, 1));
      S.speed = lerp(S.speed, want + 14 * Math.exp(-(a.dropAge === undefined ? 99 : a.dropAge) * 1.6), Math.min(1, dt * 1.6));
      S.f += S.speed * dt / SEG; advanceRail(act === ACT.STATION ? ACT.DESCENT : act);
      const fr = frameAt(0, S.fr0), cy = Math.cos(fr.yaw), sy = Math.sin(fr.yaw);
      const look = a.look || [0, 0];
      S.lookY = lerp(S.lookY, (look[0] || 0) * 0.5, Math.min(1, dt * 4)); S.lookP = lerp(S.lookP, (look[1] || 0) * 0.16, Math.min(1, dt * 4));
      const dyaw = (fr.yaw - S.prevYaw) / Math.max(dt, 0.001); S.prevYaw = fr.yaw; S.roll = lerp(S.roll, clamp(-dyaw * 0.55, -0.2, 0.2), Math.min(1, dt * 3));
      const sway = Math.sin(t * 1.9) * 0.04 + Math.sin(t * 3.1) * 0.02, bob = Math.sin(t * 7.3) * 0.012 * Math.min(1, S.speed / 10) + kick * 0.03;
      let cyy = fr.y + bob, cpitch = -fr.pitch + S.lookP, eyeUp = 0;
      if (!un) {
        const rise = sm(0, 0.9, S.finT); cyy = lerp(-1.4, 3.2, rise) + bob; cpitch = -lerp(0.42, 0.12, sm(0.2, 1.6, S.finT)) + S.lookP;
        if (S.breach) cpitch -= 0.09 * Math.sin(Math.PI * clamp(S.breach.u, 0, 1));
        if (S.diving >= 0) { const d = sm(0, 1.8, S.diving); cyy = lerp(3.2, -1.6, d * d); cpitch += 0.5 * d; }
      }
      cam.position.set(fr.x + sway * cy, cyy + eyeUp, fr.z - sway * sy);
      cam.rotation.set(cpitch, fr.yaw + S.lookY + (S.breach ? 0.06 * S.breach.side * -1 * Math.sin(Math.PI * clamp(S.breach.u, 0, 1)) : 0), S.roll + S.lookY * -0.08);
      cam.fov = 1.0 + 0.08 * riser * (act === ACT.BUILD ? 1 : 0) + (un ? 0 : 0.06);
      const cp = Math.cos(cpitch), fx = Math.sin(cam.rotation.y) * cp, fy = -Math.sin(cpitch), fz = Math.cos(cam.rotation.y) * cp;

      // ---- the light of the place
      const dk = S.depthK = lerp(S.depthK, act === ACT.DESCENT ? Math.min(1, S.actT / 13) : act === ACT.BUILD ? 1 - 0.38 * Math.min(1, S.actT / 9) * (0.4 + 0.6 * riser) : act === ACT.REVEAL ? 0.72 : act === ACT.LULL ? 0.8 : 1, Math.min(1, dt * 1.2));
      const leviOn = S.levi >= 0 ? sm(0, 2, S.levi) * (1 - sm(11, 14, S.levi)) : 0;
      S.lights = lerp(S.lights, (act === ACT.LULL ? 0.3 : 1) * (1 - 0.88 * leviOn) * (1 - S.black), Math.min(1, dt * 4));
      const sh = 1 - dk, pulseAmt = (0.15 + 0.45 * mids + 1.0 * S.kickPeak + 2.0 * S.miniDrop) * S.lights;
      let fog, amb, keyDir, keyCol, head, top;
      if (!un) { fog = [0.02, 0.006, 0.006, 0.0022]; amb = [0.02, 0.012, 0.012]; keyDir = S.moon; keyCol = [1.5 + 0.8 * mids, 0.3, 0.07]; head = 0.6; top = [0, 0, 0]; }
      else if (act === ACT.STATION) { fog = [0.012, 0.008, 0.007, 0.004]; amb = [0.1, 0.07, 0.05]; keyDir = S.up || (S.up = new B.Vector3(0, 1, 0)); keyCol = [0.5, 0.36, 0.24]; head = 0.4; top = [0, 0, 0]; }
      else {
        const lv = 0.25 * leviOn + 0.1 * (act === ACT.REVEAL ? 1 : 0);
        fog = [0.003 + 0.012 * sh, 0.006 + 0.034 * sh + 0.006 * lv, 0.008 + 0.04 * sh + 0.007 * lv, lerp(0.04, 0.022, sh) * (act === ACT.REVEAL || act === ACT.LULL ? 0.6 : 1)];
        amb = [0.004 + 0.012 * sh, 0.007 + 0.03 * sh, 0.009 + 0.034 * sh]; keyDir = S.up || (S.up = new B.Vector3(0, 1, 0)); keyCol = [0.03 + 0.2 * sh + 0.05 * lv, 0.04 + 0.28 * sh + 0.08 * lv, 0.045 + 0.3 * sh + 0.085 * lv];
        head = (act === ACT.LULL ? 0.4 : 1.1) * (1 - 0.8 * leviOn); top = [0.05 + 0.3 * sh + 0.5 * leviOn, 0.07 + 0.45 * sh + 0.75 * leviOn, 0.08 + 0.5 * sh + 0.8 * leviOn];
      }
      const bl = 1 - S.black, pr = 1.0 * pulseAmt, pulse = [pr, 0.07 * pulseAmt, 0.05 * pulseAmt, pulseAmt];
      for (const m of S.mats) {
        m.setVector3('uCam', cam.position); m.setFloat3('uFwd', fx, fy, fz); m.setFloat('uT', t); m.setFloat4('uFog', fog[0] * bl, fog[1] * bl, fog[2] * bl, fog[3]); m.setFloat3('uAmb', amb[0] * bl, amb[1] * bl, amb[2] * bl);
        m.setVector3('uKeyDir', keyDir); m.setFloat3('uKeyCol', keyCol[0] * bl, keyCol[1] * bl, keyCol[2] * bl); m.setFloat('uHead', head * bl); m.setFloat4('uPulse', pulse[0], pulse[1], pulse[2], pulse[3]);
        m.setFloat4('uKick', a.kickAge === undefined ? 9 : a.kickAge, S.kickPeak, S.lights, un && act !== ACT.STATION ? 0.55 + sh * 1.3 : 0); m.setFloat('uBulge', S.bulge);
      }
      S.dome.position.copyFrom(cam.position);
      if (S.lap === 0 && un && S.station[0].isEnabled() && fr.z > 160) for (const m of S.station) m.setEnabled(false);
      S.grid.position.set(0, 0, 0);

      // ---- the tube round the rail
      const N = S.nodes, hideTube = !un && S.finT < 0.5;
      for (let i = 0; i < NN; i++) {
        const nd = N[i], k = nd.kind;
        if (i >= N.length - 1 || k === ACT.STATION || hideTube) { hide(S.rib, i); hide(S.glass, i); hide(S.rails, i); hide(S.floorSp, i); continue; }
        const rr = Math.min(nd.r, 3.2), ys = ysOf(nd.r), lift = liftOf(nd.r);
        B.Quaternion.RotationYawPitchRollToRef(nd.yaw, -nd.pitch, 0, S.q);
        S.v.set(nd.x, nd.y, nd.z); S.sc.set(rr, rr, SEG * 1.02); B.Matrix.ComposeToRef(S.sc, S.q, S.v, S.M); S.M.copyToArray(S.rails.m, i * 16);
        S.sc.set(Math.min(nd.r, 6), rr, SEG * 1.02); B.Matrix.ComposeToRef(S.sc, S.q, S.v, S.M); S.M.copyToArray(S.floorSp.m, i * 16);
        S.v.y += lift;
        if (k === ACT.FINALE || nd.r > 6) hide(S.glass, i); else { S.sc.set(nd.r, nd.r * ys, SEG * 1.02); B.Matrix.ComposeToRef(S.sc, S.q, S.v, S.M); S.M.copyToArray(S.glass.m, i * 16); }
        if (nd.n % RIB_EVERY[k] === 0) { S.sc.set(nd.r, nd.r * ys, 1.5); B.Matrix.ComposeToRef(S.sc, S.q, S.v, S.M); S.M.copyToArray(S.rib.m, i * 16); } else hide(S.rib, i);
      }
      for (const sp of [S.rib, S.glass, S.rails]) sp.mesh.thinInstanceBufferUpdated('matrix');
      S.floor.thinInstanceBufferUpdated('matrix');

      // ---- the fish: two schools in formation round the tube; every hi-hat is a step; a hand push scatters them
      const fishOn = un ? (act === ACT.STATION ? 0 : act === ACT.TUNNEL ? 0.85 : 1) : 1, NFa = S.lowQ ? S.NF >> 1 : S.NF;
      const f0 = frameAt(un ? 16 : 20, S.fr1), form = un ? (act === ACT.BUILD ? 2 : act === ACT.REVEAL || act === ACT.LULL ? 1 : (a.bar || 0) % 4 < 2 ? 0 : 1) : 3;
      const tight = act === ACT.BUILD ? 1 - 0.1 * riser : 1, fsz = 0.85;
      for (let i = 0; i < S.NF; i++) {
        if (i >= NFa || !fishOn || (i / NFa > fishOn)) { hide(S.fish, i); continue; }
        const s0 = S.fs[i * 4], s1 = S.fs[i * 4 + 1], s2 = S.fs[i * 4 + 2], s3 = S.fs[i * 4 + 3], school = i & 1 ? 1 : -1;
        let side, up, ahead;
        if (form === 0) { const ph = s0 * 6.2832 + t * 0.5 + S.hatEase * 0.35; ahead = ((s2 + t * 0.03 * school + 10) % 1 - 0.3) * 34; side = school * (f0.r + 0.8 + 2.4 * s1 * s1 + 0.6 * Math.sin(ph + ahead * 0.3)); up = 1.4 + 2.6 * Math.sin(ph * 1.3) * s3 + Math.sin(ahead * 0.25 + S.hatEase * 0.8) * 0.9; }
        else if (form === 1) { const an = s0 * 6.2832 + t * 0.35 * school + S.hatEase * 0.4, rr = Math.min(f0.r, 5) + 0.7 + 2.8 * s1 * s1; ahead = (s2 - 0.3) * 30 + 2 * Math.sin(S.hatEase * 0.8 + s0 * 6); side = Math.cos(an) * rr; up = Math.sin(an) * rr * 1.1 + liftOf(Math.min(f0.r, 5)); }
        else if (form === 2) { ahead = (s2 - 0.25) * 40; const an = ahead * 0.32 * school + t * 1.4 + S.hatEase * 0.4 + (i & 2 ? Math.PI : 0), rr = (f0.r + 1.1 + 1.8 * s1) * tight; side = Math.cos(an) * rr; up = Math.sin(an) * rr * 1.12 + liftOf(f0.r); }
        else { const hop = (beatN * 0.5 + s0 * 1.0 + school * 0.25) % 1; ahead = (s2 - 0.2) * 46; side = school * (4.5 + 9 * s1); up = -fr.y - 0.5 + (0.6 + 2.6 * s3) * Math.sin(Math.PI * hop) * (0.5 + 0.8 * energy); }
        if (S.scatter > 0.02) { const k = S.scatter * 5; side += (s1 - 0.5 + 0.5 * school) * k * 2; up += (s3 - 0.3) * k * 2; ahead += (s0 - 0.5) * k * 3; }
        const fa = frameAt((un ? 16 : 20) + ahead), w = railPoint(fa, side, up), k3 = i * 3, e = Math.min(1, dt * (3 + 5 * S.hat));
        const ox = S.fp[k3], oy = S.fp[k3 + 1], oz = S.fp[k3 + 2];
        let nx = ox + (w.x - ox) * e + fx * 0, ny = oy + (w.y - oy) * e, nz = oz + (w.z - oz) * e;
        if (Math.abs(w.x - ox) + Math.abs(w.z - oz) > 60) { nx = w.x; ny = w.y; nz = w.z; }
        S.fp[k3] = nx; S.fp[k3 + 1] = ny; S.fp[k3 + 2] = nz;
        const tv = S.speed * dt * 0.92, sY = Math.sin(fa.yaw), cY = Math.cos(fa.yaw), dx = nx - ox - sY * tv + (un ? cY * -school * 0.03 + sY * 0.014 : sY * 0.02), dy = ny - oy, dz = nz - oz - cY * tv + (un ? -sY * -school * 0.03 + cY * 0.014 : cY * 0.02), hl = Math.hypot(dx, dz) || 1;
        put(S.fish, i, nx, ny, nz, Math.atan2(dx, dz), -Math.atan2(dy, hl) * 0.8, 0, fsz * (0.7 + 0.7 * s3), t * (9 + 4 * s1) + s0 * 30 + S.hatEase * 1.5, 0.8 + 0.6 * S.hat, 0.35 * S.hat + S.scatter * 0.6 + (un ? 0 : 0.2));
      }
      flush(S.fish);

      // ---- the sharks: the shark route wheels them round the tube; in the cavern one glides past close
      if (un && act === ACT.REVEAL && S.pass < 0 && S.actT > 3 && S.levi < 0 && (S.actT % 13) < 0.5) { S.pass = 0; S.passSide = -S.passSide; }
      if (S.pass >= 0) { S.pass += dt; if (S.pass > 8) S.pass = -1; }
      for (let i = 0; i < 3; i++) {
        const on = un && ((act === ACT.TUNNEL && S.route === 'shark') || act === ACT.BUILD || (act === ACT.REVEAL && i > 0 && S.pass < 0));
        if (i === 0 && un && S.pass >= 0) {
          const u = S.pass / 8, ah = lerp(46, -9, u), fa = frameAt(ah), sd = S.passSide * lerp(9, 3.3, Math.sin(Math.PI * Math.min(1, u * 1.25))), w = railPoint(fa, sd, 0.9 - 1.2 * u);
          put(S.shark, 0, w.x, w.y, w.z, fa.yaw + Math.PI + S.passSide * 0.28 * Math.cos(Math.PI * u), 0.05, S.passSide * 0.2, 6.6, t * 3.2, 0.9, 0.12 * S.kickPeak);
        } else if (i === 1 && un && S.pass < 0 && S.levi < 0 && (act === ACT.TUNNEL || act === ACT.BUILD || (act === ACT.DESCENT && S.actT > 5))) {
          const fa = frameAt(16 + 2.5 * Math.sin(t * 0.23)), w = railPoint(fa, -0.6 * (fa.r + 1.3) + 0.5 * Math.sin(t * 0.31), liftOf(fa.r) + 0.8 * (fa.r * ysOf(fa.r) + 1.3) + 0.25 * Math.sin(t * 0.4));
          put(S.shark, 1, w.x, w.y, w.z, fa.yaw + Math.PI - 0.5 + 0.07 * Math.sin(t * 0.5), 0.12, 0.3, 6.8, t * 4.2, 0.9, 0.1 * S.kickPeak);
        } else if (on) {
          const far = act === ACT.REVEAL, an = t * (far ? 0.12 : 0.42) + i * 2.1, fa = frameAt(9 + i * 8 + 4 * Math.sin(t * 0.3 + i)), rr = far ? 13 + 4 * i : fa.r + 1.9 + 0.6 * Math.sin(t * 0.7 + i);
          const w = railPoint(fa, Math.cos(an) * rr, Math.sin(an) * rr * (far ? 0.35 : 1.1) + (far ? 3 : liftOf(fa.r)));
          put(S.shark, i, w.x, w.y, w.z, fa.yaw + 0.5 * Math.sin(an + 1.57), 0.3 * Math.cos(an), -0.5 * Math.sin(an), far ? 5 : 4.6, t * 5 + i * 2, 1, 0.2 * S.kickPeak);
        } else hide(S.shark, i);
      }
      // ---- the mantas
      for (let i = 0; i < 2; i++) {
        if (un && (act === ACT.REVEAL || act === ACT.BUILD || act === ACT.LULL)) {
          const sd = i ? 1 : -1, fa = frameAt(20 + 9 * i + 5 * Math.sin(t * 0.21 + i * 2)), w = railPoint(fa, sd * (7 + 3 * Math.sin(t * 0.17 + i)), 5.5 + 1.5 * Math.sin(t * 0.3 + i * 1.3));
          put(S.manta, i, w.x, w.y, w.z, fa.yaw + 0.2 * Math.sin(t * 0.25 + i), -fa.pitch * 0.6 + 0.1 * Math.sin(t * 0.4), 0.25 * Math.sin(t * 0.33 + i), 5.2, t * 2.1 + i, 1, 0.1);
        } else if (!un) {
          const hop = (beatN / 8 + i * 0.5) % 1, sd = i ? 1 : -1, fa = frameAt(26 + i * 10), w = railPoint(fa, sd * (9 + 2 * i), -fa.y - 1.5 + 6.5 * Math.sin(Math.PI * Math.min(1, hop * 1.6)));
          put(S.manta, i, w.x, w.y, w.z, fa.yaw - sd * 0.3, -1.2 * Math.cos(Math.PI * Math.min(1, hop * 1.6)), sd * hop * 2.5, 4.6, t * 6, 1.2, 0.2);
          if (hop < 0.03 && (S['mh' + i] || 0) > 0.5) burst(120, w.x, 0.1, w.z, 3.5, 7, { size: 0.3, teal: 0.6, bright: 1 });
          S['mh' + i] = hop;
        } else hide(S.manta, i);
      }
      // ---- the jellyfish garden: they hang round the tube on the LULL stretch of the rail
      for (let i = 0; i < S.NJ; i++) hide(S.jelly, i);
      if (un) {
        const NJa = S.lowQ ? S.NJ >> 1 : S.NJ;
        for (let i = 0, j = 0; i < N.length - 1 && j < NJa; i++) {
          const nd = N[i]; if (nd.kind !== ACT.LULL) continue;
          for (let c = 0; c < 2 && j < NJa; c++, j++) {
            const h = nd.n * 2 + c, an = hash(h) * 6.2832, rr = nd.r + 1.3 + 9 * hash(h + 0.3) * hash(h + 0.9), size = 1.1 + 3.2 * hash(h + 0.5) * hash(h + 0.7), bobY = Math.sin(t * 0.5 + h) * 0.5;
            const ph = t * (1.2 + 0.6 * hash(h + 0.2)) + h, glow = 0.25 + 0.9 * mids + 0.9 * S.kickPeak * (h % 3 === 0 ? 1 : 0.3) + 0.5 * Math.max(0, Math.sin(ph));
            put(S.jelly, j, nd.x + Math.cos(an) * rr * Math.cos(nd.yaw), nd.y + Math.sin(an) * rr * 0.8 + bobY + 1, nd.z - Math.cos(an) * rr * Math.sin(nd.yaw), hash(h + 0.4) * 6, 0.12 * Math.sin(t * 0.3 + h), 0.12 * Math.cos(t * 0.27 + h), size, ph, 1, glow);
          }
        }
      }
      // ---- the octopuses: on the glass of the octopus route; their arms lift before the beat and slap on it
      for (let i = 0; i < 4; i++) hide(S.octo, i);
      if (un && act !== ACT.STATION) {
        let j = 0; const tapPh = ((a.beat || 0) + 0.25) * 6.2832;
        for (let i = 0; i < N.length - 1 && j < 4; i++) {
          const nd = N[i]; if (nd.kind !== ACT.TUNNEL || S.route !== 'octo' || nd.n % 5 !== 2) continue;
          const h = nd.n, sd = (Math.floor(h / 5) % 2) ? 1 : -1, an = sd * (0.85 + 0.45 * hash(h)), rr = nd.r + 0.2, size = 4.6 + 1.6 * hash(h + 0.3);
          const ox = Math.sin(an) * rr, oy = liftOf(nd.r) + Math.cos(an) * rr * ysOf(nd.r);
          put(S.octo, j, nd.x + ox * Math.cos(nd.yaw), nd.y + oy, nd.z - ox * Math.sin(nd.yaw), nd.yaw + hash(h + 0.6) * 6.28, 0, -an, size, tapPh + h, 0.5 + 1.1 * bass + 0.8 * S.kickPeak, 0.12 + 0.5 * S.kickPeak); j++;
        }
      }
      // ---- the cavern's dressing rides the REVEAL and LULL stretch of the rail
      for (let i = 0; i < 7; i++) hide(S.arch, i); for (let i = 0; i < S.NC; i++) hide(S.coral, i); for (let i = 0; i < S.NK; i++) hide(S.kelp, i);
      if (un) {
        let ja = 0, jc = 0, jk = 0; const NKa = S.lowQ ? S.NK >> 1 : S.NK, NCa = S.lowQ ? S.NC >> 1 : S.NC;
        for (let i = 0; i < N.length - 1; i++) {
          const nd = N[i], cav = nd.kind === ACT.REVEAL, soft = nd.kind === ACT.LULL || nd.kind === ACT.DESCENT || nd.kind === ACT.BUILD; if (!cav && !soft) continue;
          const h = nd.n, cyw = Math.cos(nd.yaw), syw = Math.sin(nd.yaw);
          if (cav && h % 7 === 3 && ja < 7) { const off = (hash(h + 0.1) - 0.5) * 14; put(S.arch, ja++, nd.x + off * cyw, -4 - 5 * hash(h + 0.7), nd.z - off * syw, nd.yaw + (hash(h + 0.2) - 0.5) * 0.7, 0, (hash(h + 0.3) - 0.5) * 0.3, 27 + 10 * hash(h + 0.4), 0, 0, 0); }
          for (let c = 0; c < (cav ? 4 : 1) && jk < NKa; c++) { const hk = h * 4 + c, sd = hash(hk + 0.5) > 0.5 ? 1 : -1, off = sd * (cav ? 17 + 26 * hash(hk + 0.6) : 9 + 16 * hash(hk + 0.6)), al = (hash(hk + 0.8) - 0.5) * 3;
            put(S.kelp, jk++, nd.x + off * cyw + al * syw, -1, nd.z - off * syw + al * cyw, hash(hk) * 6.28, 0, 0, (cav ? 15 : 8) + 14 * hash(hk + 0.9), t * (0.7 + 0.4 * hash(hk + 0.3)), 0.6 + 0.6 * energy, 0.05 + 0.25 * S.kickPeak); }
          for (let c = 0; c < (cav ? 2 : 1) && jc < NCa; c++) { const hc = h * 2 + c + 0.31, sd = hash(hc + 0.5) > 0.5 ? 1 : -1, off = sd * (5 + 20 * hash(hc + 0.6) * hash(hc + 0.2)), sc = 1.4 + 3.2 * hash(hc + 0.4) * hash(hc + 0.1);
            put(S.coral, jc++, nd.x + off * cyw, sc * 0.2, nd.z - off * syw, hash(hc) * 6.28, 0, 0, sc, 0, 0, 0.35 + 0.8 * mids + 1.1 * S.kickPeak * (c ? 1 : 0.4) + 0.4 * Math.max(0, Math.sin(t * 1.3 + hc * 5))); }
        }
      }
      // ---- the leviathan: in the cavern the lights drop and it crosses overhead
      if (un && act === ACT.REVEAL && S.levi < 0 && S.actT > 9 && S.actT < 10) S.levi = 0;
      if (S.levi >= 0) { S.levi += dt; if (S.levi > 14 || !un) S.levi = -1; }
      if (un && S.levi >= 0) {
        const u = S.levi / 14, fa = frameAt(34 - 18 * u), w = railPoint(fa, lerp(-70, 70, u), 24);
        put(S.whale, 0, w.x, w.y, w.z, fa.yaw + 1.35, 0.02, 0.1, 78, t * 0.9, 1, 0);
      } else if (un) hide(S.whale, 0);

      // ---- the finale: the open night sea; the whale breaches beside the train against the moon
      if (!un) {
        if (!S.breach && (S.finT > S.breachAt || S.finT > S.nextBreach) && S.diving < 0) {
          const first = S.finT < 5, sd = first ? S.side : -S.lastSide, L = first ? 46 : 34, dist = (first ? 50 : 70) + S.speed * 1.2;
          const fa = frameAt(dist); S.breach = { u: 0, t: 0, side: sd, L, x: fa.x + sd * (first ? 15 : 22), z: fa.z, yaw: fa.yaw - sd * 1.2, D: first ? 4.6 : 4.0, splashed: false }; S.lastSide = sd; S.nextBreach = S.finT + 11 + 4 * Math.random(); S.breachAt = 1e9;
        }
        const br = S.breach;
        if (br) {
          br.t += dt; br.u = br.t / br.D; const u = br.u, L = br.L, e = sm(0, 1, u);
          const yc = -0.66 * L + 0.98 * L * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.04)), 0.75), th = lerp(1.3, 0.1, sm(0.15, 1, u)), roll = -br.side * lerp(0.2, 2.0, e);
          const adv = 0.34 * L * e, wx = br.x + Math.sin(br.yaw) * adv, wz = br.z + Math.cos(br.yaw) * adv;
          put(S.whale, 0, wx, yc, wz, br.yaw, -th, roll, L, t * 2.2, 0.55, 0.04 + 0.12 * S.kickPeak);
          if (u > 0.06 && u < 0.8) {
            const M = B.Matrix.FromArray(S.whale.m, 0), n = S.med ? 14 : 30;
            for (let i = 0; i < n; i++) { S.v.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.25, Math.random() - 0.5); B.Vector3.TransformCoordinatesToRef(S.v, M, S.w); if (S.w.y > 0.5) emit(S.w.x, S.w.y, S.w.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 3 * (1 - u), (Math.random() - 0.5) * 3, 1.6 + Math.random(), 0.22 + 0.3 * Math.random(), Math.random() < 0.55 ? 1 : 0, 0.9, 1.6, 0.2, 9.8, 0); }
            if (u < 0.3) burst(26, wx, 0.2, wz, 6, 12, { rad: L * 0.14, size: 0.4, bright: 1, life: 2 });
          }
          if (u > 0.8 && !br.splashed) { br.splashed = true; burst(1500, wx, 0.3, wz, 15, 24, { rad: L * 0.3, size: 0.6, bright: 1.5, teal: 0.45, life: 3.2, drag: 0.35 }); burst(260, wx, 1, wz, 6, 9, { rad: L * 0.25, size: 4.5, bright: 0.2, teal: 0.3, life: 3.5, stretch: 0, grav: 2, drag: 1 }); S.shock = { x: wx, z: wz, t }; S.flash[1].i = 1.4; }
          if (u >= 1.06) { S.breach = null; hide(S.whale, 0); }
        } else hide(S.whale, 0);
        // the bow spray on every kick, plankton glints, lightning in the clouds
        if (kick > 0.5 && t - (S.sprayAt || 0) > 0.18) { S.sprayAt = t; for (const sd of [-1, 1]) { const w = railPoint(frameAt(7), sd * 2.6, -fr.y + 0.1); burst(70, w.x, w.y, w.z, 2.2, 5.5, { vx: sd * 4 * cy, vz: S.speed * 0.5, size: 0.2, teal: 0.75, bright: 0.9 * kick, life: 1.5 }); } }
        if ((a.hit || kick > 0.85) && t - (S.boltAt || 0) > 0.45 && Math.random() < 0.6) { S.boltAt = t; const fl = S.flash[0], az = fr.yaw + (Math.random() < 0.5 ? -1 : 1) * (0.25 + 0.5 * Math.random()), el = 0.16 + 0.3 * Math.random(); fl.x = Math.sin(az) * Math.cos(el); fl.y = Math.sin(el); fl.z = Math.cos(az) * Math.cos(el); fl.i = 0.7 + 0.6 * Math.random(); }
        if (a.dropAge !== undefined && a.dropAge < 0.05) S.flash[1].i = 1.6;
      }
      for (const fl of S.flash) fl.i *= Math.exp(-dt * (5 + 6 * Math.abs(Math.sin(t * 43))));
      // marine snow rushing past the glass (under water), sparks of plankton over the waves (above)
      const snow = (un ? (act === ACT.STATION ? 0 : 5) : 3) * (S.med || S.lowQ ? 0.5 : 1) * Math.min(1.5, 0.3 + S.speed / 12);
      S.snowAcc = (S.snowAcc || 0) + snow * 60 * dt;
      while (S.snowAcc >= 1) { S.snowAcc--; const fa = frameAt(25 + Math.random() * 45), an = Math.random() * 6.2832, rr = (un ? fa.r + 0.6 : 2) + Math.random() * 12, w = railPoint(fa, Math.cos(an) * rr, un ? Math.sin(an) * rr : -fa.y + 0.3 + Math.random() * 5); emit(w.x, w.y, w.z, 0, un ? -0.12 : 0.3, 0, 5, 0.05 + 0.07 * Math.random(), un ? (Math.random() < 0.3 ? 1 : 0.4) : 1, (un ? 0.5 + sh : 0.9) * (0.5 + highs), un ? 3.5 : 2, 0, 0, 0.25); }

      // ---- a gift: the creature swims alongside under the gifter's name
      if (a.artistCard && S.gift) { S.gift=null; S.gName.node.setEnabled(false); S.gLine.node.setEnabled(false); }
      const g = S.gift; hide(S.shark, 3); hide(S.manta, 2); hide(S.octo, 4);
      if (g) {
        g.t += dt; const D = 11, u = g.t / D, inn = sm(0, 0.18, u) * (1 - sm(0.84, 1, u)), fa = frameAt(13), sd = g.side;
        const w = railPoint(fa, sd * lerp(12, fa.r + 1.1, inn), (un ? 0 : 0.6) + lerp(1, 3.0, inn) + 0.25 * Math.sin(t * 1.3)), ah = lerp(-10, 0, sm(0, 0.25, u)) + lerp(0, 16, sm(0.8, 1, u)), wx = w.x + Math.sin(fa.yaw) * ah, wy = w.y, wz = w.z + Math.cos(fa.yaw) * ah;
        if (g.kind === 'kraken') put(S.octo, 4, wx, wy + 0.4, wz, fa.yaw + Math.PI, -1.25, 0, 5.2, t * 3, 0.9, 0.35 + S.kickPeak);
        else if (g.kind === 'shark') put(S.shark, 3, wx, wy, wz, fa.yaw - sd * 0.12, 0, sd * 0.25, 5.4, t * 6, 1, 0.3 + S.kickPeak);
        else put(S.manta, 2, wx, wy, wz, fa.yaw - sd * 0.1, 0, sd * 0.2, 4.4, t * 3.4, 1, 0.3 + S.kickPeak);
        const tw = railPoint(frameAt(14), sd * 0.6 * inn, un ? 6.5 : 9.4);
        const fit = Math.min(1, 7.2 / Math.max(S.gName.width, S.gLine.width, 0.1));
        for (const [T, off] of [[S.gName, 0.42], [S.gLine, -0.3]]) { T.node.setEnabled(true); T.node.position.set(tw.x, tw.y + off * fit + (un ? 0 : fr.y * 0), tw.z); T.node.rotation.set(-0.25, fa.yaw + S.lookY * 0.3, 0); T.node.scaling.setAll(fit * (0.6 + 0.4 * inn)); T.alpha(inn); T.glow(1.3 + 1.5 * S.kickPeak); }
        if (g.t < 0.1) burst(160, wx, wy, wz, 4, 3, { size: 0.16, teal: 0.8, bright: 1.2, grav: un ? -1 : 6, life: 1.8 });
        if (u >= 1) { S.gift = null; S.gName.node.setEnabled(false); S.gLine.node.setEnabled(false); }
      }
      for (const sp of [S.shark, S.manta, S.jelly, S.octo, S.whale, S.arch, S.coral, S.kelp]) flush(sp);
      // the route's sign
      if (S.signAge < 5 && un) { S.signAge += dt; const u = S.signAge / 5, w = railPoint(frameAt(15), 0, 5.4); S.sign.node.setEnabled(true); S.sign.node.position.copyFrom(w); S.sign.node.rotation.set(-0.25, fr.yaw, 0); S.sign.alpha(sm(0, 0.1, u) * (1 - sm(0.8, 1, u))); S.sign.glow(1.4 + S.kickPeak); } else if (S.sign.node.isEnabled()) S.sign.node.setEnabled(false);

      // ---- per-material numbers
      if (S.part.dirty) { S.part.mesh.thinInstanceBufferUpdated('matrix'); S.part.dirty = false; }
      S.partMat.setFloat('uKillY', un ? -1e5 : -0.2);
      if (un) {
        S.waterMat.setFloat3('uTop', top[0] * bl, top[1] * bl, top[2] * bl); S.waterMat.setFloat('uRay', sh * 0.8 + 0.5);
        S.bedMat.setFloat2('uCamXZ', cam.position.x, cam.position.z); S.floorY = lerp(S.floorY === undefined ? fr.y - 60 : S.floorY, act === ACT.STATION ? fr.y - 60 : act === ACT.TUNNEL ? fr.y - 10 : fr.y - 11.5, Math.min(1, dt * 0.8)); S.bedMat.setFloat('uFloorY', S.floorY); for (const m of S.plantMats) m.setFloat('uFloorY', S.floorY);
      } else {
        const fa = [S.flash[0].x, S.flash[0].y, S.flash[0].z, S.flash[0].i, S.flash[1].x, S.flash[1].y, S.flash[1].z, S.flash[1].i];
        S.skyMat.setVector3('uMoon', S.moon); S.skyMat.setFloat('uMoonR', 0.165 * (1 + 0.5 * S.bulge)); S.skyMat.setFloat('uMids', mids + S.bulge); S.skyMat.setArray4('uFlash', fa);
        S.swell = lerp(S.swell === undefined ? 0.7 : S.swell, 0.55 + 0.9 * bass, Math.min(1, dt * 1.5));
        for (let i = 0; i < 8; i++) { const w = S.waves[i]; S.waveArr[i * 4] = w.kx; S.waveArr[i * 4 + 1] = w.kz; S.waveArr[i * 4 + 2] = w.amp * (i < 4 ? S.swell : 0.8 + 0.6 * S.kickPeak); S.waveArr[i * 4 + 3] = w.om; }
        const O = S.oceanMat, age = t - S.shock.t;
        O.setFloat2('uCamXZ', cam.position.x, cam.position.z); O.setArray4('uWave', S.waveArr); O.setFloat4('uShock', S.shock.x, S.shock.z, age * 34, age < 6 ? Math.exp(-age * 0.7) : 0);
        O.setVector3('uMoon', S.moon); O.setFloat3('uMoonCol', 1.6, 0.36, 0.09); O.setArray4('uFlash', fa); O.setFloat('uGlit', 0.5 + 1.8 * highs); O.setFloat('uBio', S.kickPeak);
      }
      // ---- the post chain: the blackout, the flood of crimson, the lull
      const flood = un ? 0 : Math.exp(-S.finT * 0.9);
      ctx.post.set({ exposure: (un ? (act === ACT.STATION ? 1.0 : act === ACT.BUILD ? 0.8 : 0.92) : 1.05 + 0.8 * flood) * (1 - 0.97 * S.black) * (S.diving >= 0 ? 1 - 0.85 * sm(0.9, 1.9, S.diving) : 1) * (un && S.underT < 1.2 && S.lap > 0 ? 0.15 + 0.85 * S.underT / 1.2 : 1), bloom: 0.55 + 0.35 * S.kickPeak + 0.9 * flood + 0.6 * S.miniDrop, vignette: un ? 2.2 : 1.2 });
    },
    dispose() { if (S) { for (const T of [S.sign, S.gName, S.gLine]) { try { T.dispose(); } catch (e) { /* gone */ } } } S = null; },
  });
})();
