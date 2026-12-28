import * as THREE from 'three';

/** The hours the view offers. el/az: the sun's height and compass direction in degrees; night: how many windows and lamps are lit. */
export const HOURS = {
  sunset: { el: 11, az: 248, haze: 1.0, night: 0.25, sun: 5.0, exposure: 0.86 },
  day: { el: 46, az: 205, haze: 0.62, night: 0, sun: 6.4, exposure: 0.74 },
  dusk: { el: -1.6, az: 246, haze: 1.2, night: 1, sun: 0.0, exposure: 2.6 },
};

const EQ = /* glsl */`
vec2 eq(vec3 d){return vec2(atan(d.z,d.x)*0.15915494+0.5,asin(clamp(d.y,-1.,1.))*0.31830989+0.5);}`;

/* Single scattering through the air, marched for every direction: Rayleigh (air, blue by day and orange at a low sun)
   plus Mie (dust and sea haze, the glow around the sun). Baked once per hour of day. */
const BAKE = /* glsl */`
precision highp float; varying vec2 vUv; uniform vec3 uSun; uniform float uMie; uniform float uClouds;
const float R=6371.,RA=6451.; const vec3 BR=vec3(5.8e-3,13.5e-3,33.1e-3),BO=vec3(.65e-3,1.88e-3,.085e-3);
float oz(float h){return max(0.,1.-abs(h-25.)/15.);}
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 sky(vec3 d){
  vec3 o=vec3(0.,R+.12,0.);d.y=max(d.y,.004);d=normalize(d);float t1=sph(o,d,RA).y,ds=t1/18.;
  float mu=dot(d,uSun),pr=.0596831*(1.+mu*mu),g=.78,pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  float bm=.0065*uMie;vec3 sr=vec3(0.),sm=vec3(0.);float or_=0.,om=0.,oo=0.;
  for(int i=0;i<18;i++){
    vec3 p=o+d*(float(i)+.5)*ds;float h=length(p)-R,hr=exp(-h/8.)*ds,hm=exp(-h/1.3)*ds;or_+=hr;om+=hm;oo+=oz(h)*ds;
    float tl=sph(p,uSun,RA).y,dl=tl/7.,lr=0.,lm=0.,lo=0.;
    for(int j=0;j<7;j++){float q=max(length(p+uSun*(float(j)+.5)*dl)-R,0.);lr+=exp(-q/8.)*dl;lm+=exp(-q/1.3)*dl;lo+=oz(q)*dl;}
    vec2 e=sph(p,uSun,R-.5);float lit=(e.x>0.&&e.x<1e8)?0.:1.;
    vec3 tau=BR*(or_+lr)+bm*1.1*(om+lm)+BO*(oo+lo)*1.6;vec3 a=exp(-tau)*lit;sr+=a*hr;sm+=a*hm;}
  vec3 c=22.*(sr*BR*pr*1.35+sm*bm*pm);
  /* light scattered more than once keeps the sky from going black away from a low sun */
  float up=smoothstep(-.12,.35,uSun.y);
  c+=mix(vec3(.020,.026,.055),vec3(.055,.095,.17),up)*(.55+.45*(1.-d.y));
  c*=mix(mix(vec3(.88,1.02,1.12),vec3(1.10,.90,1.10),smoothstep(0.,.12,uSun.y)),vec3(1.),smoothstep(.25,.5,uSun.y));
  /* by day the many times scattered light near the horizon is white, not yellow */
  c=mix(c,dot(c,vec3(.3,.6,.1))*vec3(.86,1.,1.18),smoothstep(.3,.6,uSun.y)*exp(-d.y*3.5)*.9);
  return c;}
void main(){
  float a=(vUv.x-.5)*6.2831853,b=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));vec3 c=sky(d);
  if(uClouds>0.&&d.y>.012){
    vec2 p=d.xz/(d.y+.10);p=mat2(.82,.57,-.57,.82)*p;
    float n=fbm(vec2(p.x*.55,p.y*1.7)+fbm(p*.6)*1.3),k=smoothstep(.50,.86,n)*smoothstep(.012,.14,d.y)*.62;
    float mu=max(dot(d,uSun),0.);vec3 lit=sky(normalize(vec3(uSun.x,max(uSun.y,.03)+.05,uSun.z)))*.34+c*.75;
    lit=mix(c*1.25+vec3(.02),lit,.25+.75*pow(mu,3.));c=mix(c,lit,k);}
  if(d.y<0.)c*=mix(1.,.42,smoothstep(0.,-.25,d.y));
  gl_FragColor=vec4(min(c,vec3(60.)),1.);}`;

export function createSky(renderer, scene) {
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const full = rt(2048, 1024), air = rt(256, 128);
  full.texture.mapping = THREE.EquirectangularReflectionMapping;
  const bake = new THREE.ShaderMaterial({ uniforms: { uSun: { value: new THREE.Vector3() }, uMie: { value: 1 }, uClouds: { value: 1 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BAKE, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const pm = new THREE.PMREMGenerator(renderer); let env = null;
  const U = { uAir: { value: air.texture }, uHaze: { value: 1e-4 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uTime: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: { value: full.texture }, uSunDir: U.uSunDir, uDisc: { value: 1 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p;}',
    fragmentShader: `precision highp float;varying vec3 d;uniform sampler2D t;uniform vec3 uSunDir;uniform float uDisc;${EQ}
      void main(){vec3 n=normalize(d);vec2 q=eq(n);vec3 c=textureLod(t,q,0.).rgb;float m=dot(n,uSunDir);
      c+=uDisc*vec3(1.,.55,.24)*(smoothstep(.99985,.99994,m)*30.+pow(max(m,0.),900.)*1.2);gl_FragColor=vec4(c,1.);}`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffffff, 3); scene.add(sun, sun.target);
  const glow = new THREE.HemisphereLight(0xffffff, 0xffffff, 0); scene.add(glow); // the warm upper sky at a low sun, which one scattering alone leaves too blue
  let hour = null;
  function set(name) {
    hour = HOURS[name]; const e = hour.el * Math.PI / 180, a = hour.az * Math.PI / 180;
    const s = U.uSunDir.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)).normalize();
    bake.uniforms.uSun.value.copy(s); bake.uniforms.uMie.value = hour.haze;
    const was = renderer.getRenderTarget();
    bake.uniforms.uClouds.value = 1; renderer.setRenderTarget(full); renderer.render(qs, qc);
    bake.uniforms.uClouds.value = 0; renderer.setRenderTarget(air); renderer.render(qs, qc); renderer.setRenderTarget(was);
    env?.dispose(); env = pm.fromEquirectangular(full.texture); scene.environment = env.texture;
    scene.environmentIntensity = name === 'day' ? 1.0 : name === 'sunset' ? 1.35 : 1.0;
    // the sun's own colour after its way through the air
    const air1 = 1 / Math.max(0.045, Math.sin(Math.max(e, 0)) + 0.05), T = [5.8, 19.5, 36].map((b) => Math.exp(-(b * 1e-3 * 8 + 0.004 * hour.haze) * Math.min(air1, 7.5) * 0.62));
    const m = Math.max(...T); sun.color.setRGB(T[0] / m, T[1] / m, T[2] / m); sun.intensity = hour.sun; sun.visible = hour.sun > 0;
    glow.intensity = name === 'sunset' ? 1.1 : name === 'day' ? 0.7 : 0; glow.color.setRGB(1, 0.72, 0.42); glow.groundColor.setRGB(0.5, 0.3, 0.17);
    U.uHaze.value = 0.95e-4 * hour.haze; U.uNight.value = hour.night; dome.material.uniforms.uDisc.value = hour.el > 0 ? 1 : 0;
    return hour;
  }
  return { set, sun, U, dir: U.uSunDir.value, get hour() { return hour; }, dispose() { full.dispose(); air.dispose(); env?.dispose(); pm.dispose(); bake.dispose(); dome.geometry.dispose(); dome.material.dispose(); } };
}

/** Aerial perspective: what is far takes on the scattered light of the air in that direction, blue losing most on the way. */
export const AIR_PARS = /* glsl */`uniform sampler2D uAir;uniform float uHaze;varying vec3 vWP;${EQ}
vec3 through(vec3 c,vec3 p){vec3 v=p-cameraPosition;float d=length(v);v/=max(d,.001);
  float low=mix(1.,.55,clamp(cameraPosition.y/900.,0.,1.));
  vec3 T=exp(-vec3(1.,1.18,1.5)*uHaze*low*max(d-40.,0.));
  return c*T+textureLod(uAir,eq(normalize(vec3(v.x,max(v.y,0.)+.035,v.z))),0.).rgb*(1.-T);}`;
export function withAir(shader, U) {
  Object.assign(shader.uniforms, { uAir: U.uAir, uHaze: U.uHaze });
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${AIR_PARS}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=through(gl_FragColor.rgb,vWP);');
  if (!shader.vertexShader.includes('varying vec3 vWP')) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 w_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw_=instanceMatrix*w_;\n#endif\nvWP=(modelMatrix*w_).xyz;}');
}
