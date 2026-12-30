import * as THREE from 'three';

/**
 * Reflections traced as rays. The city around the falcon is kept as a map of heights, seen from straight above. From every pane
 * the mirrored ray is followed over that map until it meets a building; what it meets is lit by the sun and given its floors and
 * windows. A ray that meets nothing sees the sky, one that comes down sees the street in the mirror cube.
 */
export const TRACE_PARS = /* glsl */`uniform sampler2D uTall;uniform vec4 uTallAt;uniform vec3 uSunV,uSunC;uniform float uLit;
float tall(vec2 p){return textureLod(uTall,(p-uTallAt.xy)*vec2(1.,-1.)/uTallAt.z+.5,0.).r;}
vec4 whose(vec2 p){return texelFetch(uTall,ivec2(clamp((p-uTallAt.xy)*vec2(1.,-1.)/uTallAt.z+.5,0.,.999)*TSIZE),0);}
float hT(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 traced(vec3 p,vec3 n_,vec3 r,vec3 cube,vec3 sky,float away){
  float fade=uTallAt.w*(1.-smoothstep(TFAR*.6,TFAR,away))*smoothstep(.02,.10,length(r.xz));if(fade<.01)return cube;
  float own=whose(p.xz-n_.xz*2.4).a,t=1.,b=.2,h=0.;bool hit=false,out_=false;vec3 q=p;p+=n_*.4;
  for(int i=0;i<TSTEPS;i++){q=p+r*t;vec2 e=abs(q.xz-uTallAt.xy);if(max(e.x,e.y)>uTallAt.z*.49||q.y<0.||q.y>150.)break;h=tall(q.xz);if(q.y>=h)out_=true;else if(out_||(q.y<whose(q.xz).r&&abs(whose(q.xz).a-own)>.002)){hit=true;break;}b=t;t+=1.1+t*.10;}
  if(!hit)return mix(cube,mix(cube,sky,smoothstep(.06,.24,r.y)),fade);
  for(int i=0;i<4;i++){float m=(b+t)*.5;vec3 k=p+r*m;float g=tall(k.xz);if(k.y<g){t=m;h=g;}else b=m;}
  q=p+r*t;float s=uTallAt.z/TSIZE*1.6;vec2 g=vec2(tall(q.xz-vec2(s,0.))-tall(q.xz+vec2(s,0.)),tall(q.xz-vec2(0.,s))-tall(q.xz+vec2(0.,s)));
  /* the wall that was met: one of the four sides of the building that stands there, as it is turned */
  vec2 d=normalize(r.xz),n0=length(g)>.5?normalize(g):-d;vec4 W=whose(q.xz-n0*s);vec2 a=W.g*W.g+W.b*W.b>.5?normalize(W.gb):normalize(floor(n0*4.+.5)+1e-3),k_=vec2(-a.y,a.x);
  float da=dot(n0,a),dk=dot(n0,k_);vec2 n=abs(da)>abs(dk)?a*sign(da):k_*sign(dk);if(dot(n,d)>-.02){vec2 o_=abs(da)>abs(dk)?k_:a;n=o_*-sign(dot(o_,d));}
  bool top=r.y<0.&&q.y>W.r-.7;vec3 N=top?vec3(0.,1.,0.):vec3(n.x,0.,n.y);
  h=max(h,W.r);float id=W.a,u=dot(q.xz,vec2(-n.y,n.x)),w=max(.02,t*.012);
  vec3 c=id<.35?vec3(.74,.70,.63):id<.6?vec3(.64,.55,.42):id<.8?vec3(.55,.53,.50):vec3(.50,.40,.29);
  vec3 amb=textureLod(uCubeA,N,7.).rgb*mix(.55,1.,clamp(q.y/max(h,1.),0.,1.));
  vec3 lit=c*(uSunC*max(dot(N,uSunV),0.)*.318+amb);
  if(!top){vec2 f=vec2(u/3.4,q.y/3.4),i_=floor(f);f=fract(f);float g_=smoothstep(.22-w,.22+w,f.x)*smoothstep(.78+w,.78-w,f.x)*smoothstep(.26-w,.26+w,f.y)*smoothstep(.78+w,.78-w,f.y)*step(q.y,h-1.)*.9;
    lit=mix(lit,sky*.13+amb*.05+vec3(1.,.72,.42)*uLit*step(.55,hT(i_+floor(id*97.)))*.5,g_);}
  return mix(cube,lit,fade*(1.-smoothstep(110.,190.,t)));}`;
export const traceUniforms = () => ({ uTall: { value: null }, uTallAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() }, uLit: { value: 0 } });

export function createTrace(renderer, scene, U, hi, hide) {
  const N = 512, SIZE = hi ? 900 : 700, T = U.trace, rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const cam = new THREE.OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, 1, 1000); cam.up.set(0, 0, -1); // east to the right, north up
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, vertexShader: 'attribute vec4 aB;varying float y;varying vec3 o;void main(){vec4 w=vec4(position,1.);o=vec3(0.,0.,fract(aB.x));\n#ifdef USE_INSTANCING\nw=instanceMatrix*w;o=vec3(normalize(instanceMatrix[0].xz+1e-6),fract(aB.x));\n#endif\nw=modelMatrix*w;y=w.y;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying float y;varying vec3 o;void main(){gl_FragColor=vec4(max(y,0.),o);}' });
  let at = null, wait = 0, seen = -1;
  return {
    /** drawn again when the falcon has moved on or more of the city has come up. Says whether it drew. */
    step(p, dt, count, all) {
      wait -= dt; if (!all && at && (wait > 0 || (Math.hypot(p.x - at.x, p.z - at.z) < SIZE * 0.07 && count === seen))) return false;
      wait = 0.5; seen = count; const s = SIZE / N, x = Math.round(p.x / s) * s, z = Math.round(p.z / s) * s; at = { x, z };
      cam.position.set(x, 700, z); cam.lookAt(x, 0, z); cam.updateMatrixWorld(true);
      const was = renderer.getRenderTarget(), v = hide.map((o) => o.visible), nu = renderer.shadowMap.needsUpdate, o = scene.overrideMaterial; hide.forEach((q) => { q.visible = false; }); renderer.shadowMap.needsUpdate = false; T.uTallAt.value.w = 0; T.uTall.value = null;
      scene.overrideMaterial = mat; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(was); scene.overrideMaterial = o; hide.forEach((q, i) => { q.visible = v[i]; }); renderer.shadowMap.needsUpdate = nu;
      T.uTall.value = rt.texture; T.uTallAt.value.set(x, z, SIZE, 1); return true;
    },
    dispose() { rt.dispose(); mat.dispose(); },
  };
}
