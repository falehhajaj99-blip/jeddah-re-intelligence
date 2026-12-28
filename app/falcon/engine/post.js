import * as THREE from 'three';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** Glow of bright windows and the sun, shafts of light, motion blur from the camera's movement, then the ACES film curve. */
export function createPost(renderer, { samples }) {
  const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  let W = 0, H = 0, main = null, down = [], up = [], ray = null, ray2 = null;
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
  const last = mat(`uniform sampler2D t,dep,glow,rays;uniform mat4 inv,prev;uniform float ex,blur,ray,near,time,asp,keep;
    /* ACES fitted: Rec.709 to the ACES working space, the reference and output curve, and back */
    const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    vec3 aces(vec3 c){c=A*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(B*c,0.,1.);}
    vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
    void main(){
      float d=texture2D(dep,vUv).r;vec4 p=inv*vec4(vUv*2.-1.,d*2.-1.,1.);vec4 q=prev*vec4(p.xyz/p.w,1.);
      vec2 vel=(vUv-(q.xy/q.w*.5+.5))*blur;float L=length(vel*vec2(asp,1.));vel*=min(1.,.055/max(L,1e-5));
      vec3 c=texture2D(t,vUv).rgb;
      if(d>keep&&L>.0012){float j=h(gl_FragCoord.xy)-.5,n=1.;for(int i=0;i<7;i++){vec2 u=vUv-vel*((float(i)+.5+j)/7.-.5);if(texture2D(dep,u).r>keep){c+=min(texture2D(t,u).rgb,vec3(30.));n+=1.;}}c/=n;}
      c+=texture2D(glow,vUv).rgb*.34+texture2D(rays,vUv).rgb*ray;
      vec2 e=(vUv-.5)*vec2(min(asp,1.4),1.);c*=ex*(1.-dot(e,e)*.42);
      c=aces(c*1.25);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);
      gl_FragColor=vec4(srgb(clamp(c,0.,1.))+(h(gl_FragCoord.xy+7.)-.5)*.012,1.);}`,
  { t: v(null), dep: v(null), glow: v(null), rays: v(null), inv: v(new THREE.Matrix4()), prev: v(new THREE.Matrix4()), ex: v(1), blur: v(0), ray: v(0), near: v(1), time: v(0), asp: v(1), keep: v(0) });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), last), sc = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; sc.add(quad);
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); };
  const free = () => { main?.depthTexture?.dispose(); [main, ray, ray2, ...down, ...up].forEach((x) => x?.dispose()); };
  function size(w, h) {
    if (w === W && h === H) return; W = w; H = h; free();
    main = T(w, h, { depthBuffer: true, samples }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    down = []; up = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { down.push(T(Math.max(2, a), Math.max(2, b))); if (i < 4) up.push(T(Math.max(2, a), Math.max(2, b))); a >>= 1; b >>= 1; }
    ray = T(w >> 2, h >> 2); ray2 = T(w >> 2, h >> 2);
  }
  const vp = new THREE.Matrix4(), old = new THREE.Matrix4(), p = new THREE.Vector3(); let has = false;
  return {
    size, reset() { has = false; }, get target() { return main; },
    render(scene, camera, { exposure, sunDir, sunUp, birdDist, dt, time }) {
      renderer.setRenderTarget(main); renderer.render(scene, camera);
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
      const u = last.uniforms; vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (!has) { old.copy(vp); has = true; }
      u.t.value = main.texture; u.dep.value = main.depthTexture; u.glow.value = up[0].texture; u.rays.value = ray.texture; u.ray.value = k * 0.2; u.inv.value.copy(vp).invert(); u.prev.value.copy(old);
      u.ex.value = exposure; u.blur.value = Math.min(1.2, 0.011 / Math.max(dt, 0.004)); u.time.value = time % 10; u.asp.value = W / H;
      // nothing nearer than the bird is smeared: it moves with the camera
      const n = camera.near, f = camera.far, z = birdDist; u.keep.value = f / (f - n) - (f * n) / ((f - n) * z);
      draw(last, null); old.copy(vp);
    },
    dispose() { free(); [first, blur, mask, shaft, last].forEach((m) => m.dispose()); quad.geometry.dispose(); },
  };
}
