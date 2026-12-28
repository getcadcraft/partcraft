#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
/**
 * gpu-mesh-frame.mjs — MW.1534: what one frame of a very large body costs on a graphics card. A bare WebGL2 page (no app, no
 * site): the body as PartCraft draws it (three corners per triangle, a normal at each, one lit color), turned a little every
 * frame. Run on the workstation: tools/gpu-remote/run.sh --session <name> -- tools/partcraft-test/gpu-mesh-frame.mjs
 */
import { launch, machine } from '../gpu-remote/browser.mjs';
const browser = await launch({ webgl: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.setContent('<canvas width="1600" height="1000" style="display:block"></canvas>');
for (const nt of [250000, 1000000, 2000000]) {
  const r = await page.evaluate(async (nt) => {
    const gl = document.querySelector('canvas').getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
    const prog = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec3 p; in vec3 n; uniform float a; out vec3 vn; void main(){ mat3 r = mat3(cos(a),0.,sin(a), 0.,1.,0., -sin(a),0.,cos(a)); vec3 q = r*p; vn = r*n; gl_Position = vec4(q.x/1.6*0.625, q.y/1.6, q.z/4., 1.); }'],
      [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; in vec3 vn; out vec4 c; void main(){ c = vec4(vec3(0.3+0.6*max(dot(normalize(vn), normalize(vec3(0.3,0.5,-1.))),0.)), 1.); }']]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog); gl.useProgram(prog); gl.enable(gl.DEPTH_TEST);
    // a ball of nt triangles
    const cols = Math.round(Math.sqrt(nt)), rows = Math.ceil(nt / 2 / cols), pos = new Float32Array(nt * 9), nor = new Float32Array(nt * 9);
    const at = (i, j) => { const u = i / cols * 2 * Math.PI, v = j / rows * Math.PI; return [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; };
    let k = 0;
    for (let j = 0; j < rows && k < nt * 9; j++) for (let i = 0; i < cols && k < nt * 9; i++) for (const tri of [[at(i, j), at(i + 1, j), at(i + 1, j + 1)], [at(i, j), at(i + 1, j + 1), at(i, j + 1)]]) { if (k >= nt * 9) break; for (const q of tri) { pos.set(q, k); nor.set(q, k); k += 3; } }
    const t0 = performance.now();
    for (const [name, data] of [['p', pos], ['n', nor]]) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); }
    gl.finish(); const upload = performance.now() - t0;
    const a = gl.getUniformLocation(prog, 'a'), px = new Uint8Array(4), times = [];
    let lit = 0;
    for (let f = 0; f < 60; f++) {   // each frame is drawn and waited for (one pixel read back)
      await new Promise(requestAnimationFrame);
      const s = performance.now();
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1f(a, f * 0.05); gl.drawArrays(gl.TRIANGLES, 0, nt * 3); gl.readPixels(800, 500, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      times.push(performance.now() - s); lit += px[0] > 0;
    }
    times.sort((x, y) => x - y);
    return { nt, upload_ms: Math.round(upload), frame_ms_median: +times[30].toFixed(1), frame_ms_worst: +times[59].toFixed(1), drawn: lit, err: gl.getError() };
  }, nt);
  console.log(JSON.stringify(r));
}
console.log(await machine(page));
await browser.close();
