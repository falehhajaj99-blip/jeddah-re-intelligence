import * as THREE from 'three';

/**
 * What glass and water mirror: the real city around the falcon, drawn into the six sides of a cube, one side at a time.
 * Two cubes take turns and fade into each other, so nothing jumps while the falcon flies.
 */
export const MIRROR_PARS = /* glsl */`uniform samplerCube uCubeA,uCubeB;uniform vec4 uAtA,uAtB;uniform float uFade;
/* a ray leaves p, not the middle of the cube: follow it to a wall about rad metres off, or to the ground, and look there from the middle */
vec3 seenIn(samplerCube t,vec4 at,vec3 p,vec3 r,float rad,float lod){vec3 d=p-at.xyz;float R=max(rad,length(d)*1.35),b=dot(d,r),s=-b+sqrt(max(b*b-dot(d,d)+R*R,0.));if(r.y<-.001)s=min(s,max(p.y,.5)/-r.y);return textureLod(t,d+r*s,lod).rgb;}
vec3 mirrored(vec3 p,vec3 r,vec3 sky,float rad,float lod){if(uAtA.w<.5)return sky;vec3 c=seenIn(uCubeA,uAtA,p,r,rad,lod);if(uFade<1.&&uAtB.w>.5)c=mix(seenIn(uCubeB,uAtB,p,r,rad,lod),c,uFade);
  return mix(c,sky,smoothstep(700.,1300.,length(p-uAtA.xyz)));}`;
export const mirrorUniforms = () => { const blank = new THREE.WebGLCubeRenderTarget(1); return { uCubeA: { value: blank.texture }, uCubeB: { value: blank.texture }, uAtA: { value: new THREE.Vector4() }, uAtB: { value: new THREE.Vector4() }, uFade: { value: 1 }, blank }; };

export function createMirror(renderer, scene, U, hi, hide) {
  const N = hi ? 256 : 128, make = () => ({ rt: new THREE.WebGLCubeRenderTarget(N, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), at: new THREE.Vector4() });
  let front = make(), back = make(), face = -1, wait = 0; const cam = new THREE.CubeCamera(1.5, 1600, front.rt), M = U.mirror;
  cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem();
  const show = (blank) => { M.uCubeA.value = blank ? M.blank.texture : front.rt.texture; M.uCubeB.value = blank ? M.blank.texture : back.rt.texture; M.uAtA.value.copy(front.at); M.uAtB.value.copy(back.at); if (blank) { M.uAtA.value.w = 0; M.uAtB.value.w = 0; } };
  function side(i) {
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.needsUpdate, seen = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); renderer.shadowMap.needsUpdate = false;
    show(true); renderer.setRenderTarget(back.rt, i); renderer.render(scene, cam.children[i]); renderer.setRenderTarget(was); show(false);
    hide.forEach((o, k) => { o.visible = seen[k]; }); renderer.shadowMap.needsUpdate = auto;
  }
  return {
    /** all: every side at once, for the first picture or after a jump */
    step(p, dt, all) {
      if (all) { face = 0; M.uFade.value = 1; }
      if (M.uFade.value < 1) { M.uFade.value = Math.min(1, M.uFade.value + dt * 2.2); return; }
      if (face < 0) { if (--wait > 0) return; face = 0; }
      if (face === 0) { cam.position.set(p.x, Math.max(9, Math.min(p.y, 140)), p.z); cam.updateMatrixWorld(true); back.at.set(cam.position.x, cam.position.y, cam.position.z, 0); }
      do { if (all || !(++wait % (hi ? 3 : 2))) { side(face); face++; } else return; } while (all && face < 6);
      if (face === 6) { back.at.w = 1; [front, back] = [back, front]; M.uFade.value = all || !back.at.w ? 1 : 0; face = -1; wait = 6; show(false); }
    },
    dispose() { front.rt.dispose(); back.rt.dispose(); M.blank.dispose(); },
  };
}
