/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-contact.js — MW.1679: what the Soft look of the 3D view needs beside its numbers (view-style-set.js). Our own code, no picture files.
 *
 *   studioEnvironment(renderer) → render target whose .texture lights a scene from all around: a neutral grey surround (bright above,
 *       dimmer below, one broad soft window) drawn once in code and prefiltered by three.js's PMREMGenerator.
 *   gradientTexture(top, bottom) → a background texture, [r, g, b] 0…255 at the top and the bottom of the view.
 *   new ContactShade() → darkening where faces meet, worked out from depth alone:
 *       .render(renderer, camera, root, bodies, clip, radius, strength)  depth of the bodies, then the shading and a smoothing pass
 *       .uniforms   what hook() reads; .uniforms.uAoOn is 1 only while the app draws the frame the shading was made for
 *       .hook(shader)  multiplies a MeshStandardMaterial's light by the shading (call inside onBeforeCompile)
 */
import * as THREE from 'three';

const SURROUND_VERTEX = 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SURROUND_FRAGMENT = `
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float up = smoothstep(-0.7, 0.9, d.y);
  float window_ = pow(max(dot(d, normalize(vec3(-0.6, 0.45, 0.65))), 0.0), 6.0);
  float side = pow(max(dot(d, normalize(vec3(0.85, 0.1, -0.5))), 0.0), 3.0);
  float v = mix(0.36, 1.02, up) + 0.45 * window_ + 0.16 * side;
  gl_FragColor = vec4(vec3(v), 1.0);
}`;

export function studioEnvironment(renderer) {
  const scene = new THREE.Scene();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ vertexShader: SURROUND_VERTEX, fragmentShader: SURROUND_FRAGMENT, side: THREE.BackSide, depthWrite: false }));
  scene.add(ball);
  const gen = new THREE.PMREMGenerator(renderer);
  const clip = renderer.localClippingEnabled;
  try { return gen.fromScene(scene, 0.02); } finally { renderer.localClippingEnabled = clip; gen.dispose(); ball.geometry.dispose(); ball.material.dispose(); }
}

export function gradientTexture(top, bottom) {
  const N = 128, data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);   // row 0 is the bottom of the view
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(bottom[c] + (top[c] - bottom[c]) * k);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, 1, N);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const FULL_VERTEX = 'varying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// View-space places are read back from the depth picture through the inverse projection, so parallel and perspective views both work.
const COMMON = `
uniform sampler2D uDepth;
uniform mat4 uProjInv;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 placeAt(vec2 uv) {
  float d = texture2D(uDepth, uv).x;
  vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}`;

const SHADE_FRAGMENT = `${COMMON}
uniform mat4 uProj;
uniform float uRadius, uStrength, uMaxPx;
void main() {
  float depth = texture2D(uDepth, vUv).x;
  if (depth >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = placeAt(vUv);
  vec3 r = placeAt(vUv + vec2(uTexel.x, 0.0)) - P, l = P - placeAt(vUv - vec2(uTexel.x, 0.0));
  vec3 u = placeAt(vUv + vec2(0.0, uTexel.y)) - P, b = P - placeAt(vUv - vec2(0.0, uTexel.y));
  // the nearer neighbor on each side: an outline next to the pixel does not tilt the face
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float w = uProj[2][3] != 0.0 ? max(-P.z, 1e-6) : 1.0;
  float px = clamp(uRadius * uProj[1][1] * 0.5 / (uTexel.y * w), 4.0, uMaxPx);
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float sum = 0.0;
  const int SAMPLES = 20;
  for (int i = 0; i < SAMPLES; i++) {
    float k = (float(i) + 0.5) / float(SAMPLES);
    float a = turn + float(i) * 2.399963;
    vec2 at = vUv + vec2(cos(a), sin(a)) * sqrt(k) * px * uTexel;
    if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 || texture2D(uDepth, at).x >= 1.0) continue;
    vec3 v = placeAt(at) - P;
    float d = length(v);
    if (d < 1e-6) continue;
    // only what rises above this face hides the light; a step far in front of it does not count
    sum += max(dot(N, v / d) - 0.1, 0.0) * (1.0 - smoothstep(uRadius, uRadius * 2.2, d));
  }
  float ao = clamp(1.0 - uStrength * sum / float(SAMPLES), 0.25, 1.0);
  gl_FragColor = vec4(vec3(ao), 1.0);
}`;

const SMOOTH_FRAGMENT = `${COMMON}
uniform sampler2D uAo;
uniform float uRadius;
void main() {
  float here = placeAt(vUv).z, sum = 0.0, weight = 0.0;
  for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
    vec2 at = vUv + vec2(float(x), float(y)) * uTexel;
    float near = 1.0 - smoothstep(0.0, uRadius * 0.5, abs(placeAt(at).z - here));
    sum += texture2D(uAo, at).r * near;
    weight += near;
  }
  gl_FragColor = vec4(vec3(weight > 0.001 ? sum / weight : texture2D(uAo, vUv).r), 1.0);
}`;

export class ContactShade {
  constructor() {
    this.uniforms = { uAoMap: { value: null }, uAoSize: { value: new THREE.Vector2(1, 1) }, uAoOn: { value: 0 } };
    this.w = 0; this.h = 0;
    this.depth = this.raw = this.done = null;
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tri = new THREE.BufferGeometry();
    this.tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const u = () => ({ uDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1 } });
    const pass = (fragmentShader, extra) => new THREE.Mesh(this.tri, new THREE.ShaderMaterial({ vertexShader: FULL_VERTEX, fragmentShader, uniforms: { ...u(), ...extra }, depthTest: false, depthWrite: false }));
    this.shade = pass(SHADE_FRAGMENT, { uProj: { value: new THREE.Matrix4() }, uStrength: { value: 1 }, uMaxPx: { value: 64 } });
    this.smooth = pass(SMOOTH_FRAGMENT, { uAo: { value: null } });
    this.shade.frustumCulled = this.smooth.frustumCulled = false;
  }

  size(w, h) {
    if (w === this.w && h === this.h) return;
    this.dropTargets();
    this.w = w; this.h = h;
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.depth = new THREE.WebGLRenderTarget(w, h, { depthTexture, depthBuffer: true, stencilBuffer: false });
    const plain = { depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.raw = new THREE.WebGLRenderTarget(w, h, plain);
    this.done = new THREE.WebGLRenderTarget(w, h, plain);
  }

  /** `bodies`: the meshes (all under `root`) that hide light; everything else under root is left out of the depth picture. */
  render(renderer, camera, root, bodies, clip, radius, strength) {
    const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.size(Math.max(1, Math.round(buf.x)), Math.max(1, Math.round(buf.y)));
    const want = new Set(bodies), hidden = [], swapped = [];
    const was = renderer.getRenderTarget();
    this.depthMat.clippingPlanes = clip;
    try {
      for (const o of root.children) {
        if (want.has(o)) { swapped.push([o, o.material]); o.material = this.depthMat; }
        else if (o.visible) { o.visible = false; hidden.push(o); }
      }
      renderer.setRenderTarget(this.depth);
      renderer.clear();
      renderer.render(root, camera);
    } finally {
      for (const [o, m] of swapped) o.material = m;
      for (const o of hidden) o.visible = true;
    }
    const s = this.shade.material.uniforms, m = this.smooth.material.uniforms;
    for (const u of [s, m]) { u.uDepth.value = this.depth.depthTexture; u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uTexel.value.set(1 / this.w, 1 / this.h); u.uRadius.value = radius; }
    s.uProj.value.copy(camera.projectionMatrix); s.uStrength.value = strength; s.uMaxPx.value = 48 * renderer.getPixelRatio();
    renderer.setRenderTarget(this.raw);
    renderer.render(this.shade, this.cam);
    m.uAo.value = this.raw.texture;
    renderer.setRenderTarget(this.done);
    renderer.render(this.smooth, this.cam);
    renderer.setRenderTarget(was);
    this.uniforms.uAoMap.value = this.done.texture;
    this.uniforms.uAoSize.value.set(this.w, this.h);
  }

  hook(sh) {
    Object.assign(sh.uniforms, this.uniforms);
    sh.fragmentShader = 'uniform sampler2D uAoMap;\nuniform vec2 uAoSize;\nuniform float uAoOn;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
if (uAoOn > 0.5) {
  float contact = texture2D(uAoMap, gl_FragCoord.xy / uAoSize).r;
  reflectedLight.indirectDiffuse *= contact;
  reflectedLight.indirectSpecular *= contact;
  reflectedLight.directDiffuse *= mix(1.0, contact, 0.6);
}`);
  }

  dropTargets() {
    this.depth?.depthTexture?.dispose(); this.depth?.dispose(); this.raw?.dispose(); this.done?.dispose();
    this.depth = this.raw = this.done = null;
    this.w = this.h = 0;
  }
}
