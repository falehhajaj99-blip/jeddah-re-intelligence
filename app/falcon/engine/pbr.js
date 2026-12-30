import * as THREE from 'three';

/**
 * Surface maps for physically based materials: relief, roughness and hollows of five surfaces, worked out on the
 * graphics card at the start, so there is nothing to download and no outside picture to license.
 * Each layer repeats without a seam: red and green the slope, blue the roughness, alpha how open a point is to the sky.
 */
export const SURF = { PLASTER: 0, STONE: 1, GRAVEL: 2, SAND: 3, GRAIN: 4 };
const BAKE = /* glsl */`precision highp float;varying vec2 uv_;uniform float uL;
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float n2(vec2 p,vec2 m){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 j=mod(i+1.,m);i=mod(i,m);return mix(mix(h2(i).x,h2(vec2(j.x,i.y)).x,f.x),mix(h2(vec2(i.x,j.y)).x,h2(j).x,f.x),f.y);}
float fbm(vec2 p,vec2 m,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*n2(p*m+float(i)*7.,m);m*=2.;a*=.5;}return s;}
/* nearest stones: how far to the middle, and a number for the stone */
vec3 cell(vec2 p,float m){p*=m;vec2 i=floor(p),f=fract(p);float a=9.,b=9.,k=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=h2(mod(i+g,m)+3.);float d=length(g+r*.8+.1-f);if(d<a){b=a;a=d;k=r.x;}else if(d<b)b=d;}return vec3(a,b,k);}
float H(vec2 p){
  if(uL<.5)return fbm(p,vec2(5.),3)*.55+fbm(p,vec2(48.),3)*.42;
  if(uL<1.5){vec3 c=cell(p,88.);return fbm(p,vec2(6.),6)*.8-.035*smoothstep(.34,.05,c.x)*step(.86,c.z);}
  if(uL<2.5){vec3 c=cell(p,46.),d=cell(p+.31,23.);return .50*smoothstep(.0,.42,c.y-c.x)*(.55+.45*c.z)+.35*smoothstep(.0,.3,d.y-d.x)*step(.6,d.z)+.25*fbm(p,vec2(8.),4);}
  if(uL<3.5){float w=fbm(p,vec2(3.),4);vec3 c=cell(p,30.);return .20*sin(6.2832*(p.y*9.+w*2.4+p.x*2.))*smoothstep(.35,.6,w)+.5*w+.30*fbm(p,vec2(64.),2)+.34*smoothstep(.26,.0,c.x)*step(.88,c.z);}
  return fbm(p,vec2(60.,3.),3)*.7+fbm(p,vec2(150.,9.),2)*.35;}
void main(){float e=1./512.;vec2 p=uv_;float h=H(p),k=uL<.5?.0075:uL<1.5?.010:uL<2.5?.012:uL<3.5?.013:.0055;
  vec2 g=vec2(H(p+vec2(e,0.))-H(p-vec2(e,0.)),H(p+vec2(0.,e))-H(p-vec2(0.,e)))*k/(2.*e);
  float o=0.;for(int i=0;i<8;i++){float a=float(i)*.7854;o+=max(0.,H(p+vec2(cos(a),sin(a))*(i%2==0?.006:.014))-h);}
  gl_FragColor=vec4(clamp(g*.5+.5,0.,1.),clamp(.5+(fbm(p+.4,vec2(7.),5)-.5)*.9+(.5-h)*.35,0.,1.),clamp(1.-o*.62,0.,1.));}`;

/** Interior mapping: a flat pane shows a room with depth. The ray through the glass is followed to the walls, floor, ceiling and furniture of a box behind it. */
export const ROOM = /* glsl */`
float hr(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* q: where on the room's front, S: its width, height and depth. rgb: what is seen, a: how deep in it lies */
vec4 roomIn(vec2 q,vec3 S,vec3 N,vec3 wp,float s){
  vec3 V=normalize(wp-cameraPosition),T=normalize(cross(vec3(0.,1.,0.),N)),d=vec3(dot(V,T),V.y,max(abs(dot(V,N)),.02)),o=vec3(q,0.);
  vec3 t=(mix(vec3(0.),S,step(0.,d))-o)/(d+vec3(equal(d,vec3(0.)))*1e-4);float m=min(t.x,min(t.y,t.z));vec3 h=o+d*m,c;
  vec3 wall=mix(vec3(.60,.53,.44),mix(vec3(.56,.60,.60),vec3(.70,.66,.60),fract(s*7.7)),step(.4,s));
  if(t.z<=m){c=wall*.92;float a=abs(h.x-S.x*(.3+.4*s)),b=abs(h.y-S.y*.58);if(a<.62&&b<.42)c=a>.55||b>.35?vec3(.10,.07,.04):vec3(.25+.4*s,.30,.42-.3*s);/* a picture on the back wall, or a door */
    else if(abs(h.x-S.x*.86)<.45&&h.y<2.1)c=vec3(.20,.13,.08);}
  else if(t.y<=m)c=d.y>0.?vec3(.80)+2.6*(1.-smoothstep(.28,.5,length(h.xz-S.xz*.5))):mix(vec3(.34,.24,.16),vec3(.20,.165,.13)*(.7+.5*s),step(abs(h.x-S.x*.5),S.x*.3)*step(abs(h.z-S.z*.5),S.z*.28));
  else c=wall*.78;
  /* furniture on a plane half way in: a sofa or a table, and a tall cupboard or a plant */
  float z=S.z*(.42+.2*s),k=z/d.z;if(k<m){vec2 f=o.xy+d.xy*k;float x=(f.x-S.x*(.22+.3*s))/(S.x*.42);if(x>0.&&x<1.&&f.y<(x<.12||x>.88?.68:.86)&&f.y>.08){c=mix(vec3(.30,.27,.24),vec3(.16,.20,.22),step(.5,fract(s*13.)))*(.7+.5*step(f.y,.45));m=k;h.z=z;}
    else if(abs(f.x-S.x*(.86-.72*step(.5,s)))<.30&&f.y<1.75*(.7+.4*s)){c=s>.6?vec3(.05,.075,.035):vec3(.22,.15,.09);m=k;h.z=z;}}
  return vec4(c,h.z);}`;

export function createSurfaces(renderer, fine) {
  const N = 512, L = 5, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false }), scene = new THREE.Scene(), cam = new THREE.Camera(), data = new Uint8Array(N * N * 4 * L);
  const m = new THREE.ShaderMaterial({ uniforms: { uL: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 uv_;void main(){uv_=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BAKE }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; scene.add(q);
  for (let i = 0; i < L; i++) { m.uniforms.uL.value = i; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, N, N, data.subarray(i * N * N * 4, (i + 1) * N * N * 4)); }
  renderer.setRenderTarget(null); rt.dispose(); m.dispose(); q.geometry.dispose();
  const t = new THREE.DataArrayTexture(data, N, N, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = fine ? 4 : 1; t.needsUpdate = true; return t;
}

export const PBR_PARS = /* glsl */`uniform highp sampler2DArray uPbr;
struct Relief{vec2 n;float r;float o;};
/* a surface at two sizes, turned against each other so that it never looks tiled */
Relief relief(vec2 p,float l){vec4 a=texture(uPbr,vec3(p,l));Relief r;r.n=a.xy*2.-1.;r.r=a.z*2.-1.;r.o=a.w;
#ifdef FINE
  float b=texture(uPbr,vec3(mat2(.86,.5,-.5,.86)*p*.137+.37,l)).z*2.-1.;r.r=r.r*.6+b*.6;r.o*=1.-.10*b;
#endif
  return r;}
/* the slope of a groove between two panels: x along the wall, one panel p wide, groove w */
float groove(float x,float p,float w,float px){float d=(fract(x/p+.5)-.5)*p;return sign(d)*smoothstep(w,0.,abs(d))*(1.-smoothstep(.4*w,1.6*w,px));}
vec3 tilt(vec3 n,vec2 s){vec3 N=inverseTransformDirection(n,viewMatrix),T=abs(N.y)>.7?vec3(1.,0.,0.):normalize(vec3(N.z,0.,-N.x)),B=abs(N.y)>.7?vec3(0.,0.,1.):vec3(0.,1.,0.);return normalize(n-mat3(viewMatrix)*(T*s.x+B*s.y));}`;
/** Hollows get less light from the sky and mirror less of it. Every shader that uses this sets slope_ and open_. */
export function withRelief(s, U) {
  s.uniforms.uPbr = U.uPbr;
  s.fragmentShader = s.fragmentShader.replace('varying vec3 vWP;', `varying vec3 vWP;\n${U.fine ? '#define FINE' : ''}\n${PBR_PARS}`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=tilt(normal,slope_);')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=open_;reflectedLight.indirectSpecular*=mix(open_,1.,.35*metalnessFactor);');
}
/** For small things with a plain colour: the surface is laid on by where it stands in the world. Call after withAir. */
export function withSurface(s, U, layer, size, amount) {
  withRelief(s, U);
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\nRelief r_=relief(vec2(vWP.x+vWP.z*.83,vWP.y+vWP.z*.21)/${size.toFixed(2)},${layer.toFixed(1)});vec2 slope_=r_.n*${amount.toFixed(2)};float open_=mix(1.,r_.o,${Math.min(1, amount).toFixed(2)});diffuseColor.rgb*=.55+.45*open_;`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+r_.r*.3,.04,1.);');
}
