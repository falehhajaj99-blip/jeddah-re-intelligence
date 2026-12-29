import * as THREE from 'three';

/** Soft shadows whose edge widens with the distance from what throws them, as under a real sun: first find what stands in the way, then blur by how far off it is.
    Takes the place of the plain, hard shadow of three.js. shadowRadius carries the width of the shadow map in metres. */
const SOFT = /* glsl */`
uniform float uStep;
vec2 disk(int i,float n,float a){float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996323+a;return vec2(cos(t),sin(t))*r;}
float getShadow(sampler2D shadowMap,vec2 shadowMapSize,float shadowIntensity,float shadowBias,float shadowRadius,vec4 shadowCoord){
  vec3 c=shadowCoord.xyz/shadowCoord.w,dx=dFdx(c),dy=dFdy(c);c.z+=shadowBias;vec2 e=abs(c.xy-.5);float edge=max(e.x,e.y);if(edge>=.5||c.z>1.)return 1.;
  /* the lie of the surface itself, so that it does not shade itself */
  float det=dx.x*dy.y-dx.y*dy.x;vec2 g=abs(det)<1e-14?vec2(0.):vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/det;float lim=12.*shadowRadius/2590.;g=clamp(g,vec2(-lim),vec2(lim));
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy+uStep*5.588238,vec2(.06711056,.00583715))))*6.2831853,tx=1./shadowMapSize.x,R=3./shadowRadius,s=0.,n=0.;c.z-=min((abs(g.x)+abs(g.y))*tx*.6,.0012);
  for(int i=0;i<6;i++){vec2 o=disk(i,6.,a)*R;float d=textureLod(shadowMap,c.xy+o,0.).r,z=c.z+dot(g,o)-.0002;if(d<z){s+=z-d;n+=1.;}}
  if(n<.5)return 1.;
  float w=clamp(s/n*2590.*.013/shadowRadius,tx*.85,R),l=0.;
  for(int i=0;i<8;i++){vec2 o=disk(i,8.,a+1.7)*w;l+=step(c.z+dot(g,o),textureLod(shadowMap,c.xy+o,0.).r);}
  return mix(1.,mix(l/8.,1.,smoothstep(.44,.5,edge)),shadowIntensity);}
`;
export function softShadows(renderer, fine = true) {
  const k = 'shadowmap_pars_fragment', t = THREE.ShaderChunk[k];
  if (!t.includes('uStep')) {
    const a = t.lastIndexOf('float getShadow( sampler2D shadowMap'), b = t.indexOf('#endif', t.indexOf('return mix( 1.0, shadow, shadowIntensity );', a)); // the last of the three is the plain one
    if (a < 0 || b < 0) { renderer.shadowMap.type = THREE.PCFShadowMap; return false; } THREE.ShaderChunk[k] = t.slice(0, a) + (fine ? SOFT : SOFT.replace('i<6', 'i<4').replace('disk(i,6.', 'disk(i,4.').replace('i<8', 'i<5').replace('disk(i,8.', 'disk(i,5.').replace('l/8.', 'l/5.')) + t.slice(b);
  }
  renderer.shadowMap.type = THREE.BasicShadowMap; return true;
}
