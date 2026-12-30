import * as THREE from 'three';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** the small steps the picture is shifted by from frame to frame, evenly spread over a dot (Halton 2, 3) */
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const STEPS = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

/** The city is drawn at one size and shown at the full size of the screen: each frame looks between the dots of the last, and the frames are
    laid over each other where they belong, so still edges, windows and feathers come out as sharp as the screen can show. Then rays traced
    through the depth picture for the shade in corners and under cars, glow, shafts of light and the ACES film curve. */
export function createPost(renderer, fine = true) {
  const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  let W = 0, H = 0, OW = 0, OH = 0, main = null, hist = [], ao = null, near_ = null, step = 0, down = [], up = [], ray = null, ray2 = null;
  const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `precision highp float;varying vec2 vUv;${fs}`, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  const v = (x) => ({ value: x });
  const first = mat(`uniform sampler2D t;uniform vec2 px;uniform float cut;
    void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1),float(i>>1))*2.-1.;vec3 q=min(texture2D(t,vUv+o*px).rgb,vec3(24.));c+=q/(1.+max(q.r,max(q.g,q.b))*.2);}c*=.25;
    float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(cut,cut*2.2,l),1.);}`, { t: v(null), px: v(new THREE.Vector2()), cut: v(1) });
  const blur = mat(`uniform sampler2D t,add;uniform vec2 px;uniform float k;
    void main(){vec3 c=texture2D(t,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1),float(i>>1))*2.-1.;c+=texture2D(t,vUv+o*px).rgb*2.;c+=texture2D(t,vUv+(i<2?vec2(o.x,0.):vec2(0.,o.x))*px*2.).rgb;}
    gl_FragColor=vec4(c/16.+k*texture2D(add,vUv).rgb,1.);}`, { t: v(null), add: v(null), px: v(new THREE.Vector2()), k: v(0) });
  const mask = mat(`uniform sampler2D t,dep;uniform vec2 sun;uniform float asp;
    void main(){float s=step(.99999,texture2D(dep,vUv).r);vec2 d=(vUv-sun)*vec2(asp,1.);vec3 c=min(texture2D(t,vUv).rgb,vec3(6.));gl_FragColor=vec4(c*s*exp(-dot(d,d)*7.),1.);}`, { t: v(null), dep: v(null), sun: v(new THREE.Vector2()), asp: v(1) });
  const shaft = mat(`uniform sampler2D t;uniform vec2 sun;uniform float len;
    void main(){vec2 s=(sun-vUv)*len/12.;vec2 p=vUv;vec3 c=vec3(0.);float w=1.,a=0.;for(int i=0;i<12;i++){c+=texture2D(t,p).rgb*w;a+=w;w*=.93;p+=s;}gl_FragColor=vec4(c/a,1.);}`, { t: v(null), sun: v(new THREE.Vector2()), len: v(1) });
  /* rays traced through the depth picture: short ones all round for the shade in corners, one long one to the sun for the small shadows the shadow map misses */
  const rays = mat(`uniform sampler2D dep;uniform mat4 inv,vp;uniform vec3 eye,sun,right,upv;uniform vec2 foc;uniform vec2 px;uniform float seed,near,far,sunK,keep;
    float lin(float d){return near*far/(far-d*(far-near));}
    vec3 pos(vec2 u,float d){vec4 p=inv*vec4(u*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
    void main(){float d=texture2D(dep,vUv).r;if(d>.99999||d<keep){gl_FragColor=vec4(1.);return;}
      vec3 p=pos(vUv,d);float z=lin(d);if(z>700.){gl_FragColor=vec4(1.);return;}
      vec3 a=pos(vUv+vec2(px.x,0.),texture2D(dep,vUv+vec2(px.x,0.)).r)-p,a2=p-pos(vUv-vec2(px.x,0.),texture2D(dep,vUv-vec2(px.x,0.)).r);if(dot(a2,a2)<dot(a,a))a=a2;
      vec3 b=pos(vUv+vec2(0.,px.y),texture2D(dep,vUv+vec2(0.,px.y)).r)-p,b2=p-pos(vUv-vec2(0.,px.y),texture2D(dep,vUv-vec2(0.,px.y)).r);if(dot(b2,b2)<dot(b,b))b=b2;
      vec3 n=normalize(cross(a,b));float g=fract(52.9829189*fract(dot(gl_FragCoord.xy+seed*5.588238,vec2(.06711056,.00583715))));
      /* how much of the sky each point can see: the horizon is searched both ways along one line, which turns from frame to frame */
      float R=clamp(z*.06,1.2,14.),g2=fract(g*7.31+seed*.618),an=3.14159265*g;vec2 dr=vec2(cos(an),sin(an));vec3 Vw=normalize(eye-p),dw=right*dr.x+upv*dr.y;
      vec2 sp=dr*vec2(foc.x,foc.y)*min(R/z,.45)*.5;vec2 hz=vec2(-1.);
      for(int j=0;j<2;j++){float sd=j==0?-1.:1.;for(int i=0;i<4;i++){float k=(float(i)+g2*.9+.1)/4.;vec2 u=vUv+sp*sd*k*k+dr*px*sd*1.5;float dd=texture2D(dep,u).r;vec3 e=pos(u,dd)-p;float l=length(e),ch=dot(e,Vw)/max(l,1e-4);ch=mix(ch,-1.,smoothstep(R*.45,R*1.3,l));if(j==0)hz.x=max(hz.x,ch);else hz.y=max(hz.y,ch);}}
      vec3 od=dw-Vw*dot(dw,Vw),ax=normalize(cross(od,Vw)),pn=n-ax*dot(n,ax);float pl=max(length(pn),1e-4),cn=clamp(dot(pn,Vw)/pl,0.,1.),ga=sign(dot(od,pn))*acos(cn);
      float h1=ga+max(-acos(clamp(hz.x,-1.,1.))-ga,-1.5707963),h2=ga+min(acos(clamp(hz.y,-1.,1.))-ga,1.5707963);
      float ao=clamp(pl*.25*((-cos(2.*h1-ga)+cn+2.*h1*sin(ga))+(-cos(2.*h2-ga)+cn+2.*h2*sin(ga))),0.,1.);ao=ao/(ao+(1.-ao)*.82);/* light passed on between pale walls */
      float sh=1.;if(sunK>0.&&z<260.&&dot(n,sun)>.05){float L=clamp(z*.03,.6,4.);for(int i=0;i<7;i++){vec4 c=vp*vec4(p+n*z*.002+sun*L*(float(i)+.4+g*.6)/7.,1.);vec2 u=c.xy/c.w*.5+.5;float dd=texture2D(dep,u).r,w=c.w-lin(dd);if(w>z*.0025&&w<L*.5&&dd>keep){sh=mix(.45,1.,float(i)/9.);break;}}sh=mix(1.,sh,sunK*smoothstep(260.,160.,z));}
      gl_FragColor=vec4(mix(1.,ao,.92*smoothstep(700.,300.,z))*sh);}`,
  { dep: v(null), inv: v(new THREE.Matrix4()), vp: v(new THREE.Matrix4()), eye: v(new THREE.Vector3()), right: v(new THREE.Vector3()), upv: v(new THREE.Vector3()), foc: v(new THREE.Vector2()), sun: v(new THREE.Vector3()), px: v(new THREE.Vector2()), seed: v(0), near: v(1), far: v(1), sunK: v(0), keep: v(0) });
  /* the frames laid over each other */
  const join = mat(`uniform sampler2D t,dep,old,shade;uniform mat4 inv,prev;uniform vec2 px,jit,opx;uniform float keep,fresh,useAo,scale;
    bool bad3(vec3 c){return any(equal(floatBitsToUint(c)&uvec3(0x7f800000u),uvec3(0x7f800000u)));}
    vec3 sq(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
    vec3 hist(vec2 u){vec2 s=1./opx,p=u*s,c=floor(p-.5)+.5,f=p-c;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,o=w2/w;
      vec2 a=(c-1.)*opx,b=(c+o)*opx,d=(c+2.)*opx;vec3 r=texture2D(old,vec2(b.x,a.y)).rgb*w.x*w0.y+texture2D(old,vec2(a.x,b.y)).rgb*w0.x*w.y+texture2D(old,b).rgb*w.x*w.y+texture2D(old,vec2(d.x,b.y)).rgb*w3.x*w.y+texture2D(old,vec2(b.x,d.y)).rgb*w.x*w3.y;
      return max(r/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y),0.);}
    void main(){
      vec2 s=vUv/px+jit,c=floor(s)+.5,f=s-c;vec3 m1=vec3(0.),m2=vec3(0.),sum=vec3(0.);float ws=0.,best=0.,dn=1.;vec2 un=vUv;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y)),u=(c+o)*px;vec3 q=texture2D(t,u).rgb;if(bad3(q))q=vec3(.2);q=sq(q*mix(1.,texture2D(shade,u).r,useAo));vec2 e=o-f;float w=exp(-dot(e,e)*2.6*scale);sum+=q*w;ws+=w;best=max(best,w);m1+=q;m2+=q*q;
        if(x==0||y==0){float d=texture2D(dep,u).r;if(d<dn){dn=d;}}}
      vec3 now=sum/ws;m1/=9.;vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
      vec2 back=vUv;if(dn>keep){vec4 p=inv*vec4(vUv*2.-1.,dn*2.-1.,1.),q=prev*vec4(p.xyz/p.w,1.);back=q.xy/q.w*.5+.5;}
      bool lost=any(lessThan(back,vec2(0.)))||any(greaterThan(back,vec2(1.)));vec3 h=hist(back);
      vec3 lo=m1-sd*1.15,hi=m1+sd*1.15,mid=(lo+hi)*.5,ext=(hi-lo)*.5+1e-4,dl=h-mid,au=abs(dl/ext);float mx=max(au.x,max(au.y,au.z));if(mx>1.)h=mid+dl/mx;
      float a=mix(.035,.16,best);if(dn<=keep)a=max(a,.13);a=max(a,.30*smoothstep(1.2,3.,mx));/* something else stands here now, a car that drove on: take the new picture sooner */if(lost||fresh>.5)a=1.;
      gl_FragColor=vec4(bad3(h)?now:mix(h,now,a),1.);}`,
  { t: v(null), dep: v(null), old: v(null), shade: v(null), inv: v(new THREE.Matrix4()), prev: v(new THREE.Matrix4()), px: v(new THREE.Vector2()), jit: v(new THREE.Vector2()), opx: v(new THREE.Vector2()), keep: v(0), fresh: v(1), useAo: v(1), scale: v(1) });
  const last = mat(`uniform sampler2D t,glow,rays,own;uniform vec4 box;uniform vec2 opx;uniform float ex,ray,time,asp;
    /* ACES fitted: Rec.709 to the ACES working space, the reference and output curve, and back */
    const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    vec3 aces(vec3 c){c=A*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(B*c,0.,1.);}
    vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
    void main(){
      vec3 c=texture2D(t,vUv).rgb,n=texture2D(t,vUv+vec2(0.,opx.y)).rgb,s=texture2D(t,vUv-vec2(0.,opx.y)).rgb,e_=texture2D(t,vUv+vec2(opx.x,0.)).rgb,w=texture2D(t,vUv-vec2(opx.x,0.)).rgb;
      /* bring the edges up to full strength, never past what stands beside them */
      vec3 lo=min(c,min(min(n,s),min(e_,w))),hi=max(c,max(max(n,s),max(e_,w)));c=clamp(c+(c-(n+s+e_+w)*.25)*.85,lo-(hi-lo)*.06,hi+(hi-lo)*.06);c=clamp(c,0.,.995);c=c/(1.-max(c.r,max(c.g,c.b)));
      vec2 q=(vUv-box.xy)/box.zw;if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))){vec4 b=texture2D(own,q);float a=min(1.,sqrt(b.a)*1.12);c=mix(c,b.rgb/max(b.a,1e-3),a);}
      c+=texture2D(glow,vUv).rgb*.22+texture2D(rays,vUv).rgb*ray;
      vec2 e=(vUv-.5)*vec2(min(asp,1.4),1.);c*=ex*(1.-dot(e,e)*.30);
      c=aces(c*1.25);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);
      gl_FragColor=vec4(srgb(clamp(c,0.,1.))+(h(gl_FragCoord.xy+7.)-.5)*.006,1.);}`,
  { t: v(null), glow: v(null), rays: v(null), own: v(null), box: v(new THREE.Vector4(2, 2, 1, 1)), opx: v(new THREE.Vector2()), ex: v(1), ray: v(0), time: v(0), asp: v(1) });
  const vp = new THREE.Matrix4(), old = new THREE.Matrix4(), jp = new THREE.Matrix4(), jp2 = new THREE.Matrix4(), crop = new THREE.Matrix4(), tv = new THREE.Vector3(), p = new THREE.Vector3(); let has = false;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), last), sc = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; sc.add(quad);
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); };
  const free = () => { main?.depthTexture?.dispose(); [main, ao, ray, ray2, ...down, ...up].forEach((x) => x?.dispose()); };
  /** w, h: drawn; ow, oh: shown */
  function size(w, h, ow, oh) {
    if (ow !== OW || oh !== OH) { hist.forEach((x) => x.dispose()); hist = [T(ow, oh), T(ow, oh)]; OW = ow; OH = oh; has = false; }
    if (w === W && h === H) return; W = w; H = h; free(); ao = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    main = T(w, h, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    down = []; up = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { down.push(T(Math.max(2, a), Math.max(2, b))); if (i < 4) up.push(T(Math.max(2, a), Math.max(2, b))); a >>= 1; b >>= 1; }
    ray = T(w >> 2, h >> 2); ray2 = T(w >> 2, h >> 2);
  }
  return {
    size, reset() { has = false; }, get target() { return main; },
    render(scene, camera, { exposure, sunDir, sunUp, bird, reach, time, trace }) {
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (!has) old.copy(vp);
      const [jx, jy] = STEPS[step = (step + 1) % STEPS.length], pm = camera.projectionMatrix, e8 = pm.elements[8], e9 = pm.elements[9]; pm.elements[8] -= jx * 2 / W; pm.elements[9] -= jy * 2 / H; camera.projectionMatrixInverse.copy(pm).invert(); jp.multiplyMatrices(pm, camera.matrixWorldInverse);
      renderer.setRenderTarget(main); renderer.render(scene, camera); pm.elements[8] = e8; pm.elements[9] = e9; camera.projectionMatrixInverse.copy(pm).invert();
      const n = camera.near, f = camera.far, keep = 0;
      // the falcon, alone, at the full size of the screen and with smooth edges: a square just around it
      { p.copy(bird).project(camera); const d = tv.copy(bird).applyMatrix4(camera.matrixWorldInverse).z * -1, ry = reach * pm.elements[5] / Math.max(d, 1), rx = reach * pm.elements[0] / Math.max(d, 1), w = Math.min(fine ? 1536 : 1024, Math.ceil(ry * OH * 1.6 / 64) * 64); // drawn larger than it is shown, or the barring of the feathers breaks up into dots
        if (!near_ || Math.abs(near_.width - w) > 128) { near_?.dispose(); near_ = T(w, w, { depthBuffer: true, samples: fine ? 4 : 2 }); }
        jp2.copy(pm); crop.set(1 / rx, 0, 0, -p.x / rx, 0, 1 / ry, 0, -p.y / ry, 0, 0, 1, 0, 0, 0, 0, 1); pm.premultiply(crop); camera.projectionMatrixInverse.copy(pm).invert(); const seen = camera.layers.mask; camera.layers.set(1);
        const au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false; const bg = scene.background; scene.background = null; renderer.setRenderTarget(near_); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera); scene.background = bg; renderer.shadowMap.autoUpdate = au; renderer.shadowMap.needsUpdate = nu;
        camera.layers.mask = seen; pm.copy(jp2); camera.projectionMatrixInverse.copy(pm).invert(); last.uniforms.own.value = near_.texture; last.uniforms.box.value.set((p.x - rx) * 0.5 + 0.5, (p.y - ry) * 0.5 + 0.5, rx, ry); }
      if (trace) { const a = rays.uniforms; a.dep.value = main.depthTexture; a.inv.value.copy(jp).invert(); a.vp.value.copy(jp); a.sun.value.copy(sunDir); a.eye.value.setFromMatrixPosition(camera.matrixWorld); a.right.value.setFromMatrixColumn(camera.matrixWorld, 0); a.upv.value.setFromMatrixColumn(camera.matrixWorld, 1); a.foc.value.set(pm.elements[0], pm.elements[5]); a.px.value.set(1 / W, 1 / H); a.seed.value = step; a.near.value = n; a.far.value = f; a.sunK.value = sunUp ? 1 : 0; a.keep.value = keep; draw(rays, ao); }
      first.uniforms.t.value = main.texture; first.uniforms.px.value.set(1 / W, 1 / H); first.uniforms.cut.value = 1.15 / exposure; draw(first, down[0]);
      blur.uniforms.k.value = 0;
      for (let i = 1; i < 5; i++) { blur.uniforms.t.value = down[i - 1].texture; blur.uniforms.add.value = down[0].texture; blur.uniforms.px.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); draw(blur, down[i]); }
      for (let i = 3; i >= 0; i--) { const s = i === 3 ? down[4] : up[i + 1]; blur.uniforms.t.value = s.texture; blur.uniforms.add.value = down[i].texture; blur.uniforms.k.value = 0.5; blur.uniforms.px.value.set(1 / s.width, 1 / s.height); draw(blur, up[i]); }
      // where the sun is on the screen; the shafts fade as it leaves the view
      p.copy(sunDir).multiplyScalar(5000).add(camera.position).project(camera); const front = sunDir.dot(camera.getWorldDirection(new THREE.Vector3())) > 0.05;
      const off = Math.max(Math.abs(p.x), Math.abs(p.y)), k = front && sunUp ? Math.max(0, 1 - Math.max(0, off - 0.75) / 0.8) : 0;
      if (k > 0) {
        mask.uniforms.t.value = main.texture; mask.uniforms.dep.value = main.depthTexture; mask.uniforms.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); mask.uniforms.asp.value = W / H; draw(mask, ray);
        shaft.uniforms.sun.value.copy(mask.uniforms.sun.value); shaft.uniforms.t.value = ray.texture; shaft.uniforms.len.value = 0.30; draw(shaft, ray2); shaft.uniforms.t.value = ray2.texture; shaft.uniforms.len.value = 0.85; draw(shaft, ray);
      }
      const g = join.uniforms, from = hist[0], to = hist[1]; g.t.value = main.texture; g.dep.value = main.depthTexture; g.old.value = from.texture; g.shade.value = ao.texture; g.useAo.value = trace ? 1 : 0; g.inv.value.copy(vp).invert(); g.prev.value.copy(old); g.px.value.set(1 / W, 1 / H); g.opx.value.set(1 / OW, 1 / OH); g.jit.value.set(jx, jy); g.keep.value = keep; g.fresh.value = has ? 0 : 1; g.scale.value = Math.min(1.5, Math.max(1, OW / W)); draw(join, to); hist = [to, from]; has = true;
      const u = last.uniforms; u.t.value = to.texture; u.glow.value = up[0].texture; u.rays.value = ray.texture; u.ray.value = k * 0.2; u.opx.value.set(1 / OW, 1 / OH); u.ex.value = exposure; u.time.value = time % 10; u.asp.value = W / H;
      draw(last, null); old.copy(vp);
    },
    dispose() { free(); near_?.dispose(); hist.forEach((x) => x.dispose()); [first, blur, mask, shaft, rays, join, last].forEach((m) => m.dispose()); quad.geometry.dispose(); },
  };
}
