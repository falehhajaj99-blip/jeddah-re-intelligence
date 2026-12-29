import * as THREE from 'three';
import { WORLD, tileSize, tileX, tileZ, tileOf, hash, clamp } from './geo.js';
import { withAir, AIR_PARS } from './sky.js';
import { withRelief, withSurface, ROOM } from './pbr.js';

const IMG = (z, x, y) => `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const CZ = 16, CS = tileSize(CZ); // a block of city is one zoom 16 tile, about 570 m wide

/* ---------- pictures of the ground ---------- */
/** One texture put together from satellite tiles on the graphics card, without holding up the page. */
function groundTexture(renderer, z, x, y, up, aniso) {
  const gl = renderer.getContext(), n = 2 ** up, px = 256 * n, st = renderer.state, tex = new THREE.Texture(), g = gl.createTexture(), stop = new AbortController();
  let dead = false;
  st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, g);
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(px) + 1, gl.SRGB8_ALPHA8, px, px);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex && aniso > 1) gl.texParameterf(gl.TEXTURE_2D, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, renderer.capabilities.getMaxAnisotropy()));
  const p = renderer.properties.get(tex); p.__webglTexture = g; p.__webglInit = true;
  const put = (bmp, i, j) => {
    if (dead) return; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, g);
    const K = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT, gl.UNPACK_COLORSPACE_CONVERSION_WEBGL], was = K.map((k) => gl.getParameter(k));
    gl.pixelStorei(K[0], false); gl.pixelStorei(K[1], false); gl.pixelStorei(K[2], 4); gl.pixelStorei(K[3], gl.NONE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i * 256, j * 256, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, bmp); K.forEach((k, q) => gl.pixelStorei(k, was[q]));
  };
  const jobs = []; let bad = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) jobs.push(fetch(IMG(z + up, x * n + i, y * n + j), { signal: stop.signal }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((b) => createImageBitmap(b)).then((b) => { put(b, i, j); b.close(); }).catch(() => { bad++; }));
  const ready = Promise.all(jobs).then(() => { if (dead) return false; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, g); gl.generateMipmap(gl.TEXTURE_2D); return bad < jobs.length / 3; });
  return { tex, ready, up, free() { if (dead) return; dead = true; stop.abort(); gl.deleteTexture(g); renderer.properties.remove(tex); } };
}

/* ---------- shaders ---------- */
const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;

const FACADE = /* glsl */`
uniform sampler2D uSat;uniform vec3 uOrg;uniform float uNight;
uniform float uPx;float fwz(float x){return fwidth(x)*uPx;}
varying vec4 vB;varying vec3 vF;varying float vTop;varying vec3 vWN;
${NOISE}
${ROOM}
/* how much of a pixel a repeated band covers: sharp close up, its true average far away, never flickering */
float fp(float x,float a,float b,float w){w=max(w,1e-4);float y=x-.5*w,z=x+.5*w;return ((floor(z)-floor(y))*(b-a)+clamp(fract(z)-a,0.,b-a)-clamp(fract(y)-a,0.,b-a))/w;}
vec3 wallTone(float s){return s<.26?vec3(.74,.70,.63):s<.50?vec3(.66,.56,.42):s<.68?vec3(.56,.46,.34):s<.84?vec3(.55,.53,.50):s<.94?vec3(.44,.32,.22):vec3(.60,.42,.31);}
struct Wall{vec3 col;float rough;float metal;vec3 em;vec2 b;float open;float l;};
Wall facade(float u,float v,float W,vec4 B,vec3 N,vec3 wp,vec3 roof){
  float H=B.z,st=B.y,s0=B.x,s1=fract(s0*7.131),s2=fract(s0*23.77),s3=fract(s0*51.93),s4=fract(s0*97.31),s5=fract(s0*173.3);
  float fh=st==2.?3.7:3.4,nf=max(1.,floor((H-.7)/fh));fh=(H-.9)/nf;
  bool curtain=st==2.&&(s5>.52||H>45.);
  float bays=max(1.,floor(W/(curtain?1.6:mix(2.7,4.3,s2)))),bw=W/bays,x=u/bw,y=v/fh,wx=fwz(u)/bw,wy=fwz(v)/fh;
  float far=smoothstep(.22,.8,max(wx,wy)),par=step(nf,y);
  vec3 base=mix(wallTone(s1),roof,.22),trim=mix(base*.62,wallTone(s4)*.95,.5);
  float id=floor(x)+floor(y)*57.+floor(dot(N.xz,vec2(3.1,7.7))*3.),hc=h21(vec2(id,s0*917.)),hd=h21(vec2(id+3.7,s0*311.));
  Wall o;o.rough=.86;o.metal=0.;o.em=vec3(0.);o.b=vec2(0.);o.open=1.;o.l=step(.5,s2);
  float dirt=vn(vec2(u*.9+s0*90.,v*.16))*.6+vn(vec2(u*3.1,v*2.7+s0*40.))*.4;
  vec3 c=base*(.86+.24*dirt);
  float hw=mix(.17,.29,s3),y0=.27,y1=mix(.70,.80,s5),win=0.,shop=0.;vec3 tint=vec3(.34,.39,.43);
  if(st==3.){ /* sheds: ribbed metal */
    c=mix(vec3(.60,.60,.58),roof,.35)*(.86+.14*sin(u*18.)*(1.-smoothstep(.05,.3,fwz(u)*3.)))*(.85+.2*dirt);o.rough=.55;o.metal=.25;o.l=4.;o.b.x=cos(u*18.)*.55*(1.-smoothstep(.05,.3,fwz(u)*3.));
    float g=fp(u/7.,.25,.75,fwz(u)/7.)*fp(v,.0,1.,fwz(v))*step(v,4.2);c=mix(c,vec3(.25,.27,.29),g*.8);
  }else if(curtain){
    float m=fp(x,.03,.97,wx),sp=fp(y,.0,.24,wy);win=m*fp(y,.26,.98,wy)*(1.-par);tint=s4<.5?vec3(.26,.36,.46):vec3(.42,.36,.28);
    c=mix(vec3(.50,.50,.50),tint*.30,m*sp);o.rough=mix(.4,.16,m*sp);o.metal=.5*m*sp;o.b=vec2(groove(u,bw,.09,fwz(u)),0.)*.5;
  }else{
    float strip=step(.56,s4)*step(.5,st+s5*.4),band=fp(x,.5-hw-.10,.5+hw+.10,wx);
    c=mix(c,trim,band*strip*.85*(1.-par));
    c*=1.-.16*fp(y,.0,.035,wy)*(1.-strip*band);
    float inx=fp(x,.5-hw,.5+hw,wx),iny=fp(y,y0,y1,wy);win=inx*iny*(1.-par);
    { /* the reveal: the wall turns in at the edge of each window, and the pane behind it is shaded by the lintel and one jamb */
      float X=(abs(fract(x)-.5)-hw)*bw,Yt=(fract(y)-y1)*fh,Yb=(y0-fract(y))*fh,nr=(1.-smoothstep(.04,.22,max(fwz(u),fwz(v))))*(1.-par);
      o.b.x+=sign(fract(x)-.5)*smoothstep(.10,.0,abs(X))*step(Yt,0.)*step(Yb,0.)*-.7*nr;o.b.y+=(smoothstep(.09,.0,abs(Yt))-smoothstep(.09,.0,abs(Yb)))*-.7*step(X,0.)*nr;
      o.open=mix(1.,mix(.35,1.,smoothstep(0.,.42,-Yt)*smoothstep(-.02,.22,-X)),win*nr);
      o.b.y+=groove(v,fh,.05,fwz(v))*.5*(1.-win);}
    float fr=fp(x,.5-hw-.035,.5+hw+.035,wx)*fp(y,y0-.045,y1+.035,wy)*(1.-par)-win;c=mix(c,strip>.5?c*.72:vec3(.80,.77,.71),clamp(fr,0.,1.)*.75);
    if(st==4.&&s2>.35){ /* rawasheen: wooden window screens of the old houses */
      float r=fp(x,.5-hw-.09,.5+hw+.09,wx)*fp(y,.12,.93,wy)*(1.-par);vec3 w=mix(vec3(.16,.085,.04),vec3(.10,.17,.15),step(.8,s4));
      w*=.75+.5*fp(u*9.,.2,.8,fwz(u)*9.)*fp(v*9.,.2,.8,fwz(v)*9.);c=mix(c,w,r);win*=.35;o.rough=.7;}
    else if(st==1.&&s4<.34){ /* flats with balconies: every other bay is a deep opening with a railing */
      float k=step(.5,fract(floor(x)*.5+s2)),b=k*fp(x,.10,.90,wx)*fp(y,.05,.86,wy)*(1.-par)*(1.-far)+far*.36*(1.-par);
      float rail=fp(y,.05,.34,wy);c=mix(c,mix(c*.16,trim*(.55+.4*fp(u*7.,.3,.7,fwz(u)*7.)),rail),b);win*=1.-b*.9;}
    /* window air conditioners */
    float ac=step(.58,hd)*(1.-far)*fp(x,.5+hw+.03,min(.5+hw+.20,.99),wx)*fp(y,.13,.30,wy)*(1.-par)*step(st,2.);c=mix(c,vec3(.66,.65,.62)*(.6+.4*fp(v*14.,.2,.8,fwz(v)*14.)),ac);
    if((st==2.||(st==1.&&s5>.55))&&nf>1.5){ /* shops on the ground floor */
      float g=step(y,1.);shop=g*fp(x,.05,.95,wx)*fp(y,.03,.70,wy);float sg=g*fp(x,.03,.97,wx)*fp(y,.74,.94,wy);
      vec3 sc=.5+.5*cos(6.283*(h21(vec2(floor(x),s0*77.))+vec3(0.,.33,.67)));sc=mix(vec3(dot(sc,vec3(.33))),sc,.45);c=mix(c,sc*.30+.05,sg);win=mix(win,0.,g);win+=shop;o.em+=sg*sc*uNight*1.3;}
  }
  win=clamp(win,0.,1.);
  /* light behind the glass. Close up, the ray through the pane is followed into the room to its walls, floor and lamp */
  float p=clamp(uNight*(st==2.?.62:.46),0.,.8),lit=max(mix(step(1.-p,hc),p,far),shop*step(.05,uNight));
  vec3 warm=mix(vec3(1.,.56,.24),vec3(1.,.80,.56),hd),room=vec3(.5);
  float in_=smoothstep(.17,.09,max(wx,wy))*win;vec3 day=vec3(0.);
  if(in_>.01){
    vec4 rm=roomIn(vec2(fract(x)*bw,fract(y)*fh),vec3(bw,fh,4.6),N,wp,hd);
    float cur=smoothstep(.0,.03,abs(fract(x)-.5)-hw*mix(.35,.95,hd))*(1.-shop)*step(st,2.);vec3 cl=vec3(.72,.62,.48)*(.75+.25*sin(u*40.));
    room=mix(vec3(.5),mix(rm.rgb,cl,cur*.85),in_);
    /* by day the room is lit through its own window and grows dim further in */
    float fr=1.-abs(dot(normalize(wp-cameraPosition),N));day=mix(rm.rgb*exp(-rm.a*.42),cl*.75,cur*.85)*(1.-fr*fr*fr)*in_*(1.-uNight);
  }
  o.em+=win*warm*room*lit*(st==2.?2.6:2.1)*smoothstep(0.,.12,uNight)*mix(1.,.3,uNight);
  o.em+=day*(curtain?.10:.17);vec3 dark=tint*.42;
  o.col=mix(c,mix(tint,tint*.6,smoothstep(.0,.1,y1-fract(y))*.0),win);o.col=mix(o.col,dark,win*.5);
  o.rough=mix(o.rough,.07+.05*hc,win);o.metal=mix(o.metal,mix(.82,.55,in_),win);
  /* no two panes hang quite true, and none is perfectly flat */
  o.b=mix(o.b,(vec2(hc,hd)-.5)*.05+(vec2(vn(vec2(u,v)*1.1),vn(vec2(v,u)*1.1+9.))-.5)*.035,win*(1.-far));
  o.col*=mix(.55,1.,smoothstep(-.5,9.,v));
  return o;}`;

function cityMaterial(U, poly) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.FrontSide });
  m.userData.u = { uSat: { value: null }, uOrg: { value: new THREE.Vector3() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u, { uNight: U.uNight, uPx: U.uPx });
    withAir(s, U); withRelief(s, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aB;varying vec4 vB;varying vec3 vF;varying float vTop;varying vec3 vWN;${poly ? 'attribute vec3 aF;' : 'attribute vec3 aIn;'}`)
      .replace('#include <begin_vertex>', poly ? `vec3 transformed=position;vB=aB;vF=vec3(aF.xy.x,position.y,aF.y);vTop=aF.z;vWN=normal;`
        : `vec3 S=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
           vec3 transformed=position;transformed.xz-=sign(position.xz)*aIn.x*.24/S.xz;transformed.y+=aIn.y/S.y;
           vec3 T_=cross(vec3(0.,1.,0.),normal);float w_=dot(abs(T_),S);vB=aB;vF=vec3((.5+dot(position,T_))*w_,transformed.y*S.y,w_);vTop=aIn.z;vWN=normalize(mat3(instanceMatrix)*(normal/(S*S)));`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${FACADE}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec2 su=(vWP.xz-uOrg.xy)/uOrg.z;vec3 roof_=pow(texture2D(uSat,su).rgb,vec3(.80));Wall w_;
        if(vTop>.5){float g=vn(vWP.xz*1.7)*.5+vn(vWP.xz*6.)*.5;w_.col=(vB.z>42.?mix(roof_,vec3(.42),.75):roof_*.92+.01)*(.86+.28*g);if(vTop>1.5)w_.col=mix(w_.col,vec3(.66,.61,.53),.55);w_.rough=.92;w_.metal=0.;w_.em=vec3(0.);w_.b=vec2(0.);w_.open=1.;w_.l=2.;}
        else w_=facade(vF.x,vF.y,vF.z,vB,normalize(vWN),vWP,textureLod(uSat,su,5.).rgb);
        bool top_=vTop>.5;Relief r_=relief(top_?(abs(vWN.y)>.5?vWP.xz:vec2(vWP.x+vWP.z,vWP.y))/1.9:vF.xy/(w_.l>3.5?1.2:2.3)+vB.x*37.,floor(w_.l+.5));float solid_=smoothstep(.45,.15,w_.metal)*smoothstep(.12,.45,w_.rough);
        vec2 slope_=r_.n*(top_?.8:.75)*solid_+w_.b;float open_=mix(1.,r_.o,solid_)*w_.open;w_.col*=mix(1.,.52+.52*r_.o,solid_)*mix(1.,w_.open,.55);w_.rough=clamp(w_.rough+r_.r*.34*solid_,.04,1.);
        diffuseColor.rgb=w_.col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=w_.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=w_.metal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=w_.em;');
  };
  m.customProgramCacheKey = () => (poly ? 'city-poly' : 'city-box');
  return m;
}

function groundMaterial(U, far) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, depthFunc: far ? THREE.LessEqualDepth : THREE.AlwaysDepth });
  m.userData.u = { uSat: { value: null }, uOrg: { value: new THREE.Vector3() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u, { uTime: U.uTime, uPx: U.uPx }); withAir(s, U); withRelief(s, U);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\nuniform sampler2D uSat;uniform vec3 uOrg;uniform float uTime,uPx;${NOISE}
#define MIRK sea_
#define MIRR 420.
      /* the sea: seven trains of waves running before the north-westerly, each at the speed its length gives it. What is too fine to draw becomes roughness instead.
         xy: slope, z: height, w: slope lost */
      /* open water in the picture: near black but never quite grey, or clearly blue-green */
      float water(vec3 c){float l=dot(c,vec3(.33)),r=(min(c.g,c.b)-c.r)/(l+.0006);return max(smoothstep(.016,.007,l)*smoothstep(.04,.14,r),smoothstep(.12,.32,r)*smoothstep(.16,.07,l));}
      float vq(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
      vec4 swell(vec2 p,float t,float px){vec4 o=vec4(0.);float L=26.,s=.012;p+=(vec2(vq(p*.017),vq(p*.017+7.))-.5)*13.+(vec2(vq(p*.09+3.),vq(p*.09+19.))-.5)*1.6;float n1=vq(p*.031+t*.03),n2=vq(p*.13-t*.04),n3=vq(p*.4+5.);
        for(int i=0;i<14;i++){float f=float(i),a=.92+sin(f*f*1.7+f*2.4+.6)*1.25,k=6.2831853/L,w=smoothstep(.42,.16,px/L);vec2 d=vec2(cos(a),sin(a));float h=dot(p,d)*k-t*sqrt(9.81*k)+f*1.7,am=s*(.25+1.5*(i%3==0?n1:i%3==1?n2:n3)*(.5+n2));
          o.xy+=d*cos(h)*am*w;o.z+=sin(h)*am/k*w;o.w+=am*am*.5*(1.-w);L*=.775;s*=1.12;}return o;}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec2 q_=(vWP.xz-uOrg.xy)/uOrg.z;float b_=log2(uPx);vec3 c_=texture2D(uSat,q_,b_).rgb;/* give edges in the picture their bite back */c_=max(c_+(c_-texture2D(uSat,q_,b_+2.2).rgb)*.55,c_*.45);float D_=length(vWP-cameraPosition);
        float lum_=dot(c_,vec3(.33));float foam_=0.;float sea_=smoothstep(.004,.03,min(c_.b,c_.g)-c_.r*1.12)*(1.-smoothstep(.22,.4,lum_));
        /* open water is near black in the picture: read it over 25 m, so that no shadow of a house passes for it */
        float wide_=float(textureSize(uSat,0).x),lod_=max(log2(wide_*25./uOrg.z),log2(max(length(fwidth(q_))*wide_,1e-6)));vec3 b3=textureLod(uSat,q_,lod_).rgb,b6=textureLod(uSat,q_,max(lod_-2.3,0.)).rgb;float near_=1.-water(b3);
        sea_=max(sea_*step(near_,.98),max(smoothstep(.75,.35,near_),water(b6)*max(smoothstep(.998,.88,near_),smoothstep(.30,.55,(min(b6.g,b6.b)-b6.r)/(dot(b6,vec3(.33))+.004))))*smoothstep(.10,.045,lum_));
        /* grain that the picture is too coarse to hold, only close up */
        float nr_=1.-smoothstep(30.,260.,D_);c_*=1.+nr_*(vn(vWP.xz*2.3)*.22+vn(vWP.xz*9.)*.22-.22);
        c_=pow(c_,vec3(.74))*1.22;diffuseColor.rgb=c_;vec4 sw_=vec4(0.);
        if(sea_>.01){ /* the picture's own frozen ripples are blurred away; its colour still tells how deep the water is */
          float px_=max(length(fwidth(vWP.xz))*uPx,.02);sw_=swell(vWP.xz,uTime,px_);float sh_=smoothstep(.03,.13,b3.g);
          vec3 w3=mix(vec3(.003,.020,.036),mix(vec3(.010,.105,.115),b3*vec3(.5,1.05,1.),.45),sh_);w3+=vec3(.004,.050,.048)*clamp(sw_.z*1.6+.15,0.,1.)*(.4+sh_);
          float lace=vn(vWP.xz*.55+sw_.xy*14.)*.45+vn(vWP.xz*1.9-uTime*.12)*.33+vn(vWP.xz*6.3+uTime*.2)*.22,wash_=near_*smoothstep(.46,.72,lace+.12*sin(near_*14.-uTime*.8+vn(vWP.xz*.05)*7.)),cap_=smoothstep(.60,.84,lace)*smoothstep(.60,.85,vn(vWP.xz*.045+uTime*.05))*smoothstep(.0,.12,sw_.z);
          foam_=clamp(wash_*.55+cap_*.35,0.,1.)*(1.-smoothstep(500.,2500.,D_));diffuseColor.rgb=mix(c_,mix(w3,vec3(.62),foam_),sea_);}
        /* what the ground is made of, read from its colour: dark and grey is asphalt, green is planting, the rest sand */
        float grey_=1.-smoothstep(.02,.07,max(c_.r,max(c_.g,c_.b))-min(c_.r,min(c_.g,c_.b))),tar_=grey_*smoothstep(.30,.14,lum_),leaf_=smoothstep(.01,.05,c_.g-max(c_.r,c_.b))*smoothstep(.34,.2,lum_);
        Relief r_=relief(vWP.xz/(tar_>.5?1.7:3.1),tar_>.5||leaf_>.5?2.:lum_>.42?0.:3.);float am_=(1.-sea_)*(1.-smoothstep(120.,420.,D_));
        vec2 slope_=r_.n*mix(mix(.95,.55,tar_),1.3,leaf_)*am_;float open_=mix(1.,r_.o,am_);diffuseColor.rgb*=mix(1.,.45+.62*r_.o,am_);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(clamp(mix(.95,.74,tar_)+r_.r*.3*am_,.3,1.),clamp(sqrt(sqrt(.0016+sw_.w*1.6))*.62+foam_*.5,.07,.9),sea_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec2 g_=sw_.xy*sea_;normal=normalize(normal+mat3(viewMatrix)*vec3(-g_.x,0.,-g_.y));}');
  };
  m.customProgramCacheKey = () => `ground${far ? 'F' : ''}`;
  return m;
}

/* ---------- shapes shared by every building ---------- */
function boxShape(detail) {
  const P = [], N = [], K = [], I = [];
  const quad = (a, n, k) => { const s = P.length / 3; a.forEach((p, i) => { P.push(...p); N.push(...n); K.push(...k[i]); }); I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  const c = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]], O = [0, 0, 0], RIM = [0, 0, 2], RIN = [1, 0, 2], LOW = [1, -0.95, 2], ROOF = [1, -0.95, 1];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4], n = [(ax + bx), 0, (az + bz)];
    quad([[ax, 0, az], [bx, 0, bz], [bx, 1, bz], [ax, 1, az]], n, [O, O, O, O]);
    if (detail) { // the parapet: its top and its inner face
      quad([[ax, 1, az], [bx, 1, bz], [bx, 1, bz], [ax, 1, az]], [0, 1, 0], [RIM, RIM, RIN, RIN]);
      quad([[bx, 1, bz], [ax, 1, az], [ax, 1, az], [bx, 1, bz]], n.map((v) => -v), [LOW, LOW, RIN, RIN]);
    }
  }
  quad([[-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]], [0, 1, 0], detail ? [ROOF, ROOF, ROOF, ROOF] : [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aIn', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); return g;
}

const joined = (L) => { const g = new THREE.BufferGeometry(), I = []; let n = 0; for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(L.flatMap((q) => [...q.attributes[k].array]), 3)); for (const q of L) { I.push(...[...q.index.array].map((i) => i + n)); n += q.attributes.position.count; q.dispose(); } g.setIndex(I); return g; };
const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

export function createCity({ renderer, scene, U, hi, fileUrl, onError, marks }) {
  const simple = boxShape(false), full = boxShape(true), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  const kitMat = new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.7 }); kitMat.onBeforeCompile = (s) => { withAir(s, U); withSurface(s, U, 0, 1.3, 0.7); }; kitMat.customProgramCacheKey = () => 'kit';
  const depthMat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); // shadows of the real shape, with its parapet and lower roof
  depthMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIn;').replace('#include <begin_vertex>', 'vec3 S=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vec3 transformed=position;transformed.xz-=sign(position.xz)*aIn.x*.24/S.xz;transformed.y+=aIn.y/S.y;'); };
  const whiteMat = kitMat.clone(); whiteMat.color.setRGB(0.60, 0.575, 0.52); whiteMat.onBeforeCompile = kitMat.onBeforeCompile; whiteMat.customProgramCacheKey = kitMat.customProgramCacheKey;
  const boxG = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tankG = new THREE.CylinderGeometry(0.5, 0.5, 1, hi ? 10 : 6).translate(0, 0.5, 0), domeG = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const partMat = kitMat.clone(); partMat.color.setRGB(1, 1, 1); const tint = new THREE.Color(), CELL = CS / 4, FAR = { balc: hi ? 420 : 300, bars: hi ? 300 : 210 };
  // balconies and ledges grow out of the wall as the falcon nears, so that none has to be drawn where it would be thinner than a dot
  const grows = (far) => { const m = partMat.clone(); m.onBeforeCompile = (s, r) => { kitMat.onBeforeCompile(s, r); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{float k=smoothstep(${far.toFixed(1)},${(far * 0.74).toFixed(1)},distance(cameraPosition,(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz));transformed.z=(transformed.z+.5)*k-.5-.04*(1.-k);}`); }; m.customProgramCacheKey = () => 'part' + far; return m; };
  const balcMat = grows(FAR.balc), barMat = grows(FAR.bars);
  // a balcony one unit wide, high and deep: slab, solid front and two cheeks
  const balcG = joined([[1, 0.15, 1, 0, 0, 0], [1, 0.85, 0.1, 0, 0.15, 0.45], [0.035, 0.85, 0.9, -0.4825, 0.15, -0.05], [0.035, 0.85, 0.9, 0.4825, 0.15, -0.05]].map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)));
  const minG = new THREE.LatheGeometry([[0, 0], [1.6, 0], [1.6, 9], [1.3, 9.6], [1.25, 18], [2.1, 19], [2.1, 20.1], [1.0, 20.2], [0.95, 26], [1.5, 26.8], [1.5, 27.6], [0.7, 27.7], [0.75, 29], [0.95, 30.4], [0.35, 32], [0.08, 33.2], [0.05, 35], [0, 35]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const blank = new THREE.DataTexture(new Uint8Array([150, 138, 120, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  const chunks = new Map(), tiles = new Map(), farT = new Map(); let index = null, base = 0, closed = false;

  const start = fetch(fileUrl, { headers: { Range: 'bytes=0-32767' } }).then((r) => r.arrayBuffer()).then((b) => { const n = new DataView(b).getUint32(0, true); index = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); base = 4 + n; });
  start.catch((e) => onError?.(e));

  /** the buildings of one zoom 14 tile, sorted into its sixteen blocks */
  function tile(x, y) {
    const k = `${x}/${y}`; let t = tiles.get(k); if (t) return t;
    t = (async () => {
      await start; const e = index[k], out = new Map(); if (!e) return out;
      const r = await fetch(fileUrl, { headers: { Range: `bytes=${base + e[0]}-${base + e[0] + e[1] - 1}` } }); let b = await r.arrayBuffer();
      if (r.status === 200) b = b.slice(base + e[0], base + e[0] + e[1]); // a server that sends the whole file
      const d = new DataView(b), s = tileSize(14), x0 = tileX(x, 14), z0 = tileZ(y, 14); let o = 4; const n = d.getUint32(0, true);
      const at = (px, py) => { const q = `${x * 4 + Math.min(3, px >> 14)}/${y * 4 + Math.min(3, py >> 14)}`; let c = out.get(q); if (!c) out.set(q, c = { box: [], poly: [] }); return c; };
      for (let i = 0; i < n; i++, o += 12) {
        const px = d.getUint16(o, true), py = d.getUint16(o + 2, true), f = d.getUint8(o + 11);
        at(px, py).box.push({ x: x0 + px / 65536 * s, z: z0 + py / 65536 * s, w: d.getUint16(o + 4, true) / 10, d: d.getUint16(o + 6, true) / 10, h: d.getUint16(o + 8, true) / 10, a: d.getUint8(o + 10) / 256 * Math.PI / 2, f });
      }
      const m = d.getUint32(o, true); o += 4;
      for (let i = 0; i < m; i++) {
        const c = d.getUint8(o), f = d.getUint8(o + 1), h = d.getUint16(o + 2, true) / 10, p = []; o += 4; let px = 0, py = 0;
        for (let j = 0; j < c; j++, o += 4) { const a = d.getUint16(o, true), q = d.getUint16(o + 2, true); if (!j) { px = a; py = q; } p.push([x0 + a / 65536 * s, z0 + q / 65536 * s]); }
        at(px, py).poly.push({ p, h, f });
      }
      return out;
    })();
    t.catch(() => tiles.delete(k)); tiles.set(k, t); return t;
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const middle = (p) => { const X = p.map((e) => e[0]), Z = p.map((e) => e[1]); return [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Z) + Math.max(...Z)) / 2]; };
  function build(c, data) {
    data = { box: data.box.filter((b) => !marks.covers(b.x, b.z)), poly: data.poly.filter((b) => !marks.covers(...middle(b.p))) }; // the known towers are modelled on their own
    c.data = data; const { box, poly } = data, G = 36, grid = new Float32Array(G * G); c.grid = grid;
    const mark = (x, z, r, h) => { const s = CS / G; for (let j = Math.max(0, Math.floor((z - r - c.z0) / s)); j <= Math.min(G - 1, Math.floor((z + r - c.z0) / s)); j++) for (let i = Math.max(0, Math.floor((x - r - c.x0) / s)); i <= Math.min(G - 1, Math.floor((x + r - c.x0) / s)); i++) grid[j * G + i] = Math.max(grid[j * G + i], h); };
    let top = 12; const sphere = (h) => new THREE.Sphere(new THREE.Vector3(CS / 2, h / 2, CS / 2), Math.hypot(CS * 0.76, h / 2));
    if (box.length) {
      const B = new Float32Array(box.length * 4), mesh = new THREE.InstancedMesh(simple, c.mat, box.length); mesh.geometry = simple.clone();
      box.forEach((b, i) => {
        const s = hash(b.x * 0.37, b.z * 0.73); b.s = s; Q.setFromAxisAngle(UP, -b.a); mesh.setMatrixAt(i, M.compose(v1.set(b.x - c.x0, 0, b.z - c.z0), Q, v2.set(b.w, b.h, b.d)));
        B.set([s, b.f & 7, b.h, b.f], i * 4); mark(b.x, b.z, Math.hypot(b.w, b.d) / 2 * 0.8, b.h); top = Math.max(top, b.h);
      });
      const a = new THREE.InstancedBufferAttribute(B, 4), near = full.clone(); near.setAttribute('aB', a); mesh.geometry.setAttribute('aB', a); c.geo = [mesh.geometry, near];
      mesh.customDepthMaterial = depthMat; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = sphere(top); c.group.add(mesh); c.boxes = mesh;
    }
    if (poly.length) {
      const P = [], N = [], F = [], B = [], I = [];
      for (const b of poly) {
        const s = hash(b.p[0][0] * 0.37, b.p[0][1] * 0.73), bb = [s, b.f & 7, b.h, b.f], p = b.p.map(([x, z]) => [x - c.x0, z - c.z0]); let A = 0;
        for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; A += p[i][0] * q[1] - q[0] * p[i][1]; } const sg = Math.sign(A) || 1; b.s = s; b.A = Math.abs(A) / 2;
        for (let i = 0; i < p.length; i++) {
          const a = p[i], q = p[(i + 1) % p.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < 0.05) continue;
          const nx = (q[1] - a[1]) / l * sg, nz = -(q[0] - a[0]) / l * sg, fwd = nz * (q[0] - a[0]) - nx * (q[1] - a[1]) > 0, k = P.length / 3; // u runs along up x normal
          for (const [e, y, t] of [[a, 0, 0], [q, 0, 1], [q, b.h, 1], [a, b.h, 0]]) { P.push(e[0], y, e[1]); N.push(nx, 0, nz); F.push((fwd ? t : 1 - t) * l, l, 0); B.push(...bb); }
          if (sg < 0) I.push(k, k + 1, k + 2, k, k + 2, k + 3); else I.push(k, k + 2, k + 1, k, k + 3, k + 2);
        }
        const k = P.length / 3; for (const e of p) { P.push(e[0], b.h - 0.02, e[1]); N.push(0, 1, 0); F.push(0, 1, 1); B.push(...bb); }
        for (const t of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), [])) { const [a, q, r] = t.map((i) => p[i]), up = (q[1] - a[1]) * (r[0] - a[0]) - (q[0] - a[0]) * (r[1] - a[1]) > 0; I.push(...(up ? t : [t[0], t[2], t[1]]).map((i) => i + k)); } // faces the sky
        const xs = b.p.map((e) => e[0]), zs = b.p.map((e) => e[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); b.c = [(x0 + x1) / 2, (z0 + z1) / 2]; mark(b.c[0], b.c[1], Math.max(x1 - x0, z1 - z0) / 2 * 0.9, b.h); top = Math.max(top, b.h);
      }
      const g = new THREE.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['aF', F, 3], ['aB', B, 4]].forEach(([n, a, k]) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k))); g.setIndex(I); g.boundingSphere = sphere(top);
      const m = new THREE.Mesh(g, c.pmat); m.castShadow = m.receiveShadow = true; c.group.add(m); c.polys = m;
    }
    // mosques: a dome and a minaret of a common shape on the real footprint
    const mq = [...box.filter((b) => b.f & 16).map((b) => ({ x: b.x, z: b.z, h: b.h, r: Math.min(b.w, b.d), a: b.a, w: b.w, d: b.d, s: b.s })), ...poly.filter((b) => b.f & 16).map((b) => ({ x: b.c[0], z: b.c[1], h: b.h, r: Math.sqrt(b.A) * 0.8, a: 0, w: 0, d: 0, s: b.s, p: b.p[0] }))];
    if (mq.length) {
      const dm = new THREE.InstancedMesh(domeG, whiteMat, mq.length), mm = new THREE.InstancedMesh(minG, whiteMat, mq.length);
      mq.forEach((b, i) => {
        const r = clamp(b.r * 0.22, 2, 13); Q.identity(); dm.setMatrixAt(i, M.compose(v1.set(b.x - c.x0, b.h - 0.6, b.z - c.z0), Q, v2.set(r, r * 1.08, r)));
        const k = clamp(0.62 + b.r / 60, 0.7, 1.5), cx = b.p ? b.p[0] : b.x + (b.w / 2 - 1.5) * Math.cos(b.a) - (b.d / 2 - 1.5) * Math.sin(b.a), cz = b.p ? b.p[1] : b.z + (b.w / 2 - 1.5) * Math.sin(b.a) + (b.d / 2 - 1.5) * Math.cos(b.a);
        mm.setMatrixAt(i, M.compose(v1.set(cx - c.x0, 0, cz - c.z0), Q, v2.set(k, k, k)));
      });
      for (const m of [dm, mm]) { m.castShadow = true; m.boundingSphere = sphere(60); c.group.add(m); }
    }
  }
  /** Grown from the same numbers that paint each wall, so that every part sits on its own window: balconies, ledges, cornices and shop canopies.
      Typical of the city, not a survey of the one house. */
  const fr = (v) => v - Math.floor(v), tone = (s) => (s < 0.26 ? [0.74, 0.70, 0.63] : s < 0.5 ? [0.66, 0.56, 0.42] : s < 0.68 ? [0.56, 0.46, 0.34] : s < 0.84 ? [0.55, 0.53, 0.50] : s < 0.94 ? [0.44, 0.32, 0.22] : [0.60, 0.42, 0.31]);
  function dress(out, x, z, tx, tz, nx, nz, W, b) {
    const st = b.f & 7, H = b.h, s0 = Math.fround(b.s); if (st === 3 || b.f & 16 || H > 70 || W < 3.2) return;
    const s1 = fr(s0 * 7.131), s2 = fr(s0 * 23.77), s3 = fr(s0 * 51.93), s4 = fr(s0 * 97.31), s5 = fr(s0 * 173.3), curtain = st === 2 && (s5 > 0.52 || H > 45);
    let fh = st === 2 ? 3.7 : 3.4; const nf = Math.max(1, Math.floor((H - 0.7) / fh)); fh = (H - 0.9) / nf; const bays = Math.max(1, Math.floor(W / (2.7 + 1.6 * s2))), bw = W / bays, a = Math.atan2(-tz, tx), c = tone(s1), k = tone(s4).map((v, i) => v * 0.475 + c[i] * 0.31);
    const bar = (l, u0, u1, y, h, d, col) => l.push([x + tx * (u0 + u1) / 2 + nx * d / 2, y, z + tz * (u0 + u1) / 2 + nz * d / 2, u1 - u0, h, d, a, col]);
    if (s3 > 0.3) bar(out.bars, -0.32, W + 0.32, H - 0.62, 0.3, 0.34, k);
    if (curtain) return; const strip = s4 >= 0.56 && st + s5 * 0.4 >= 0.5;
    if (!strip && s3 > 0.62) for (let i = 1; i < nf; i++) bar(out.bars, -0.08, W + 0.08, i * fh - 0.07, 0.16, 0.13, k);
    if (st === 1 && s4 < 0.34) for (let j = 1; j < nf; j++) for (let i = 0; i < bays; i++) if (fr(i * 0.5 + s2) >= 0.5) bar(out.balc, (i + 0.07) * bw, (i + 0.93) * bw, j * fh - 0.06, 1.12, 1.15, s5 > 0.5 ? c : k);
    if ((st === 2 || (st === 1 && s5 > 0.55)) && nf > 1) bar(out.roofs, 0.15, W - 0.15, fh * 0.715, 0.12, 1.25, s4 > 0.5 ? [0.16, 0.15, 0.14] : k);
  }
  /** what stands on roofs here: stair rooms, water tanks, cooling units */
  function* furnish(c) { // a little at a time, so that no frame waits for a whole block
    const { box, poly } = c.data, bx = [], tk = [];
    const put = (x, z, h, w, d, a, s, st) => {
      if (st === 3 || w * d < 60 || h > 60) return; const ca = Math.cos(a), sa = Math.sin(a), y = h - 0.95, n = clamp(Math.floor(w * d / 90), 1, 7);
      const at = (u, v) => [x + u * ca - v * sa - c.x0, z + u * sa + v * ca - c.z0], in_ = (k, L) => (hash(s, k) - 0.5) * Math.max(0, L - 4.5);
      let [u, v] = at(in_(1, w), in_(2, d)); bx.push([u, y, v, 3.2, 3.0, 4.4, a]);
      for (let i = 0; i < n; i++) { [u, v] = at(in_(i + 5, w), in_(i + 15, d)); if (hash(s, i + 25) < 0.55) tk.push([u, y, v, 1.5, 1.5 + hash(s, i + 30) * 0.8, 1.5, 0]); else bx.push([u, y, v, 1.1, 1.0, 0.8, a]); }
    };
    box.forEach((b) => put(b.x, b.z, b.h, b.w, b.d, b.a, b.s, b.f & 7)); poly.forEach((b) => { if (inPoly(b.c[0], b.c[1], b.p)) put(b.c[0], b.c[1], b.h + 0.95, Math.sqrt(b.A) * 0.45, Math.sqrt(b.A) * 0.45, 0, b.s, b.f & 7); });
    const out = { bars: [], roofs: [], balc: [] };
    let n_ = 0; for (const b of box) { if (!(++n_ % 6)) yield; const ca = Math.cos(b.a), sa = Math.sin(b.a), X = b.x - c.x0, Z = b.z - c.z0; for (const [lx, lz, L, D] of [[0, 1, b.w, b.d], [1, 0, b.d, b.w], [0, -1, b.w, b.d], [-1, 0, b.d, b.w]]) { const nx = lx * ca - lz * sa, nz = lx * sa + lz * ca, tx = nz, tz = -nx; dress(out, X + nx * D / 2 - tx * L / 2, Z + nz * D / 2 - tz * L / 2, tx, tz, nx, nz, L, b); } }
    for (const b of poly) { if (!(++n_ % 6)) yield; let A = 0; const p = b.p, n = p.length; for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; A += p[i][0] * q[1] - q[0] * p[i][1]; } const sg = Math.sign(A) || 1;
      for (let i = 0; i < n; i++) { const a = p[i], q = p[(i + 1) % n], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < 3.2) continue; const nx = (q[1] - a[1]) / l * sg, nz = -(q[0] - a[0]) / l * sg, tx = nz, tz = -nx, o = tx * (q[0] - a[0]) + tz * (q[1] - a[1]) > 0 ? a : q; dress(out, o[0] - c.x0, o[1] - c.z0, tx, tz, nx, nz, l, b); } }
    const cells = (l, ...rest) => { const by = new Map(); for (const q of l) { const i = Math.floor(q[0] / CELL), j = Math.floor(q[2] / CELL), k = i * 100 + j; if (!by.has(k)) by.set(k, [[], ...rest, [c.x0 + (i + 0.5) * CELL, c.z0 + (j + 0.5) * CELL]]); by.get(k)[0].push(q); } return [...by.values()]; };
    yield; const kit = []; for (const [l, g, mt, shade = true, far = 0, mid] of [[bx, boxG, kitMat], [tk, tankG, whiteMat], ...cells(out.bars, boxG, barMat, false, FAR.bars), ...cells(out.roofs, boxG, balcMat, true, FAR.balc), ...cells(out.balc, balcG, balcMat, true, FAR.balc)]) {
      if (!l.length) continue; if (!(++n_ % 2) || l.length > 400) yield; const m = new THREE.InstancedMesh(g, mt, l.length); l.forEach(([x, y, z, w, h, d, a, col], i) => { Q.setFromAxisAngle(UP, col ? a : -a); m.setMatrixAt(i, M.compose(v1.set(x, y, z), Q, v2.set(w, h, d))); if (col) m.setColorAt(i, tint.setRGB(...col)); });
      m.receiveShadow = true; m.castShadow = shade; m.layers.set(2); /* small things: not in the mirrors */ if (far) { m.computeBoundingSphere(); m.userData.cell = [mid, far]; m.visible = false; } else m.boundingSphere = new THREE.Sphere(new THREE.Vector3(CS / 2, 20, CS / 2), CS * 0.76); kit.push(m);
    }
    if (chunks.get(c.k) !== c) { kit.forEach((m) => m.dispose()); return; } c.kit = kit; kit.forEach((m) => c.group.add(m));
  }

  /** Buildings the open data lacks are only estimated along the streets (flag 32): one is drawn where the picture of the ground shows a roof there, not on sand, planting or asphalt. */
  async function roofed(d, x, y, x0, z0) {
    if (!d || !d.box.some((b) => b.f & 32)) return d; const N = 512; let p = null;
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true });
      await Promise.all([0, 1, 2, 3].map(async (i) => { const r = await fetch(IMG(CZ + 1, x * 2 + (i & 1), y * 2 + (i >> 1))); if (!r.ok) throw new Error(String(r.status)); const m = await createImageBitmap(await r.blob()); g.drawImage(m, (i & 1) * 256, (i >> 1) * 256, 256, 256); m.close(); })); p = g.getImageData(0, 0, N, N).data;
    } catch { return { box: d.box.filter((b) => !(b.f & 32)), poly: d.poly }; }
    const roof = (b) => { let ok = 0, n = 0; const c = Math.cos(b.a), s = Math.sin(b.a); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const u = i / 5 * b.w, v = j / 5 * b.d, X = Math.floor((b.x + u * c - v * s - x0) / CS * N), Y = Math.floor((b.z + u * s + v * c - z0) / CS * N); if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const o = (Y * N + X) * 4, R = p[o], G = p[o + 1], B = p[o + 2], hi = Math.max(R, G, B), lo = Math.min(R, G, B); n++; if (hi > 118 && (hi - lo) / hi < (hi > 190 ? 0.24 : 0.15)) ok++; } return n > 0 && ok / n >= 0.5; };
    return { box: d.box.filter((b) => !(b.f & 32) || roof(b)), poly: d.poly };
  }
  function open(x, y, k) {
    const x0 = tileX(x, CZ), z0 = tileZ(y, CZ), c = { x, y, k, x0, z0, group: new THREE.Group(), lv: -1, pic: null, next: null, kit: null, data: null };
    c.mat = cityMaterial(U, false); c.pmat = cityMaterial(U, true); c.gmat = groundMaterial(U, false);
    for (const m of [c.mat, c.pmat, c.gmat]) { m.userData.u.uSat.value = blank; m.userData.u.uOrg.value.set(x0, z0, CS); }
    const g = new THREE.Mesh(plane, c.gmat); g.scale.set(CS, 1, CS); g.receiveShadow = true; g.renderOrder = -4; g.layers.enable(3); /* layer 3: the picture of the ground alone, for measuring on it */ c.ground = g; g.visible = false; c.group.add(g); c.group.position.set(x0, 0, z0); scene.add(c.group); chunks.set(k, c);
    tile(x >> 2, y >> 2).then((t) => roofed(t.get(k), x, y, x0, z0)).then((d) => { if (chunks.get(k) !== c) return; if (d) queue.push([c, d]); else c.data = { box: [], poly: [] }; }).catch((e) => onError?.(e));
    return c;
  }
  const queue = []; let job = null;
  const shut = (c) => { scene.remove(c.group); chunks.delete(c.k); c.pic?.free(); c.next?.free(); c.geo?.forEach((g) => g.dispose()); c.polys?.geometry.dispose(); c.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); c.mat.dispose(); c.pmat.dispose(); c.gmat.dispose(); };
  function picture(c, lv) {
    if (c.next ? c.next.up === lv : c.lv === lv) return; if (c.lv === lv) { c.next?.free(); c.next = null; return; } c.next?.free();
    const p = c.next = groundTexture(renderer, CZ, c.x, c.y, lv, lv > 1 ? 8 : 4);
    p.ready.then((ok) => { if (c.next !== p) return; c.next = null; if (!ok) { p.free(); c.retry = performance.now() + 4000; return; } c.pic?.free(); c.pic = p; c.lv = lv; c.ground.visible = true; for (const m of [c.mat, c.pmat, c.gmat]) m.userData.u.uSat.value = p.tex; });
  }

  const R = hi ? 3600 : 2500, SHARP = hi ? 4 : 1; let sharp = SHARP;
  function update(x, z, vx, vz) {
    // the view needs what lies ahead more than what lies behind
    const fx = x + vx * 260, fz = z + vz * 260, [cx, cy] = tileOf(fx, fz, CZ), n = Math.ceil(R / CS), want = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const X = cx + i, Y = cy + j, px = tileX(X + 0.5, CZ), pz = tileZ(Y + 0.5, CZ), d = Math.hypot(px - fx, pz - fz); if (d < R) want.push([d, X, Y, Math.hypot(Math.max(0, Math.abs(px - x) - CS / 2), Math.max(0, Math.abs(pz - z) - CS / 2))]);
    }
    want.sort((a, b) => a[0] - b[0]); const keep = new Set(); let loading = 0; for (const c of chunks.values()) if (c.next) loading++;
    want.forEach(([d, X, Y, near], i) => {
      const k = `${X}/${Y}`; keep.add(k); const c = chunks.get(k) ?? open(X, Y, k); c.d = d; c.near = near;
      const lv = i < sharp && near < 260 ? 3 : i < (hi ? 14 : 8) ? 2 : i < (hi ? 40 : 24) ? 1 : 0;
      if ((lv > c.lv || lv < c.lv - 1) && loading < (hi ? 6 : 4) && !(c.retry > performance.now())) { const was = c.next; picture(c, c.lv < 0 && lv > 1 ? 1 : lv); if (!was && c.next) loading++; }
      if (c.boxes) { const g = c.geo[near < 700 ? 1 : 0]; if (c.boxes.geometry !== g) c.boxes.geometry = g; }
      if (c.data && !c.kit && near < (hi ? 550 : 420) && !queue.length) { if (!job) { job = furnish(c); } } else if (c.kit && near > 900) { c.kit.forEach((m) => { c.group.remove(m); m.dispose(); }); c.kit = null; }
      if (c.kit) for (const m of c.kit) { const q = m.userData.cell; if (q) m.visible = Math.hypot(q[0][0] - x, q[0][1] - z) < q[1] + CELL * 0.71 + 25; }
    });
    for (const [k, c] of chunks) if (!keep.has(k) && Math.hypot(c.x0 + CS / 2 - fx, c.z0 + CS / 2 - fz) > R + CS * 0.8) shut(c);
    // the land beyond: the same picture, coarser
    const F = 13, fs = tileSize(F), [ax, ay] = tileOf(x, z, F), far = new Set();
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const X = ax + i, Y = ay + j, k = `${X}/${Y}`; far.add(k); if (farT.has(k)) continue; if ([...farT.values()].filter((t) => t.busy).length > 5) continue;
      const m = groundMaterial(U, true), mesh = new THREE.Mesh(plane, m), t = { mesh, m, busy: true, pic: groundTexture(renderer, F, X, Y, hi && Math.max(Math.abs(i), Math.abs(j)) < 3 ? 2 : 1, 4) };
      mesh.scale.set(fs, 1, fs); mesh.position.set(tileX(X, F), -1.5, tileZ(Y, F)); mesh.renderOrder = -6; mesh.layers.enable(3); mesh.visible = false; m.userData.u.uSat.value = t.pic.tex; m.userData.u.uOrg.value.set(tileX(X, F), tileZ(Y, F), fs); scene.add(mesh); farT.set(k, t);
      t.pic.ready.then((ok) => { t.busy = false; if (ok) mesh.visible = true; else setTimeout(() => { if (farT.get(k) === t) { drop(k, t); } }, 5000); });
    }
    for (const [k, t] of farT) if (!far.has(k)) drop(k, t);
  }
  const drop = (k, t) => { scene.remove(t.mesh); t.pic.free(); t.m.dispose(); farT.delete(k); };
  const at = (x, z) => { const [a, b] = tileOf(x, z, CZ); return chunks.get(`${a}/${b}`); };
  let own = null;
  return {
    update, /** the finest picture of every block close by, while someone measures on it */ fine(on) { sharp = on ? 6 : SHARP; },
    /** one of everything that is drawn here, to be made ready before the flight: [material, instanced (2: each in its own colour), throws a shadow, how the shadow is drawn] */
    kinds() {
      own ??= [cityMaterial(U, false), cityMaterial(U, true), groundMaterial(U, false), groundMaterial(U, true)]; for (const m of own) m.userData.u.uSat.value = blank;
      return [[own[0], 1, true, depthMat], [own[1], 0, true], [own[2], 0], [own[3], 0], [kitMat, 1, true], [whiteMat, 1, true], [balcMat, 2, true], [barMat, 2]];
    },
    /** one block of buildings at a time, so no frame waits for many */
    step() { const j = queue.shift(); if (j) { if (chunks.get(j[0].k) === j[0]) build(j[0], j[1]); } else if (job) { const t = performance.now(); while (job && performance.now() - t < 3) if (job.next().done) job = null; } },
    /** whether the buildings around a point are known yet */
    known(x, z) { return !!at(x, z)?.data; },
    /** the highest thing around a point, for flying over it */
    heightAt(x, z) { const c = at(x, z), t = marks.heightAt(x, z); if (!c?.grid) return t; const G = 36, i = clamp(Math.floor((x - c.x0) / CS * G), 0, G - 1), j = clamp(Math.floor((z - c.z0) / CS * G), 0, G - 1); return Math.max(t, c.grid[j * G + i]); },
    /** the roof exactly under a point, or the ground */
    roofAt(x, z) {
      const c = at(x, z); let h = marks.heightAt(x, z, 0); if (!c?.data) return h;
      for (const b of c.data.box) { const dx = x - b.x, dz = z - b.z, u = dx * Math.cos(b.a) + dz * Math.sin(b.a), v = -dx * Math.sin(b.a) + dz * Math.cos(b.a); if (Math.abs(u) < b.w / 2 && Math.abs(v) < b.d / 2) h = Math.max(h, b.h); }
      for (const b of c.data.poly) if (b.h > h && inPoly(x, z, b.p)) h = b.h; return h;
    },
    get state() { let ready = 0, near = 0; for (const c of chunks.values()) if (c.near < 300) { near++; if (c.data && c.lv >= 0) ready++; } return { ready, near, chunks: chunks.size, queue: queue.length + (job ? 1 : 0) }; },
    dispose() { closed = true; own?.forEach((m) => m.dispose()); [...chunks.values()].forEach(shut); [...farT].forEach(([k, t]) => drop(k, t)); [simple, full, plane, boxG, tankG, domeG, minG, kitMat, whiteMat, depthMat, blank].forEach((o) => o.dispose()); },
  };
}
export { AIR_PARS, WORLD };
