/* Grainient: a slow, silky gradient with film grain that the pointer stirs and a click swirls.
   Ported with changes from the React Bits component "Grainient" by David Haz (MIT + Commons Clause;
   see LICENSE-react-bits.md). Changes: plain TypeScript instead of a React component, drawing only while its
   section is on screen, a frame budget that lowers the resolution on slow graphics, hex palettes only. */
import { clamp, hexToRgb, LAB_GLSL, link, resolve, toLab, type Program } from './gl';
import type { Background } from './gradient-ascii';

const MAX_COLORS = 8, MAX_STIRS = 24, MAX_TWIRLS = 4;
const STIR_LIFE = 1.3, STIR_STEP = .06, TWIRL_LIFE = 2.6, INTRO_SECONDS = 1.6;

export type GrainientOptions = {
  colors: string[]; type?: 'linear' | 'radial'; angle?: number; bands?: number; speed?: number; flow?: number;
  scale?: number; softness?: number; silk?: number; grainAmount?: number; grainSize?: number;
  contrast?: number; saturation?: number; variation?: number; stir?: number; clickSwirl?: boolean; maxDpr?: number;
};

const FIELD = `#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uTime;
uniform vec3 uRamp[8];
uniform int uCount;
uniform int uType;
uniform vec2 uDir;
uniform float uExtent;
uniform float uBands;
uniform float uSoftness;
uniform float uFlow;
uniform float uScale;
uniform float uSilk;
uniform vec4 uStir[24];
uniform float uStirWeight[24];
uniform vec4 uTwirl[4];
uniform vec2 uSeed;
uniform float uContrast;
uniform float uSaturation;
uniform float uSettle;
uniform float uReveal;
in vec2 vUv;
out vec4 outColor;
vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash2(i), f);
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
vec2 drift(vec2 p, float t) {
  vec2 w1 = vec2(noise(p * 0.85 + vec2(t * 0.11, t * 0.07)), noise(p * 0.85 + vec2(4.1, 1.7) - vec2(t * 0.08, t * 0.12)));
  vec2 w2 = vec2(noise(p * 1.55 + w1 * 1.8 + vec2(1.3, 7.1) + t * 0.05), noise(p * 1.55 + w1 * 1.8 + vec2(6.4, 2.2) - t * 0.06));
  return (w1 - 0.5) * 1.1 + (w2 - 0.5) * 0.55;
}
vec2 warp(vec2 p) {
  vec2 q = p / uScale;
  if (uType == 1) {
    float turn = uTime * 0.35;
    q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
  } else {
    q += vec2(-uDir.y, uDir.x) * uTime * 0.45;
  }
  return p + drift(q + uSeed, uTime) * uFlow * uScale * uSettle;
}
float coord(vec2 p) {
  vec2 w = warp(p);
  return uType == 1 ? 1.0 - length(w) * 1.1 : dot(w, uDir) / uExtent + 0.5;
}
${LAB_GLSL}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  for (int i = 0; i < 24; i++) {
    float w = uStirWeight[i];
    if (w <= 0.0) continue;
    vec2 d = p - uStir[i].xy;
    p -= uStir[i].zw * w * exp(-dot(d, d) / 0.045);
  }
  for (int i = 0; i < 4; i++) {
    float angle = uTwirl[i].z;
    if (angle == 0.0) continue;
    vec2 d = p - uTwirl[i].xy;
    float a = angle * exp(-dot(d, d) / (uTwirl[i].w * uTwirl[i].w));
    float c = cos(a);
    float s = sin(a);
    p = uTwirl[i].xy + mat2(c, -s, s, c) * d;
  }
  float raw = coord(p);
  float s = raw;
  if (uBands > 1.0) {
    s *= uBands;
    float cycle = floor(s);
    s = fract(s);
    if (mod(cycle, 2.0) > 0.5) s = 1.0 - s;
  }
  s = clamp(s, 0.0, 1.0);
  float scaled = s * float(uCount - 1);
  int index = int(min(floor(scaled), float(uCount - 2)));
  float f = scaled - float(index);
  float edge = max(uSoftness * 0.5, fwidth(scaled) * 0.75);
  float shaped = smoothstep(0.5 - edge, 0.5 + edge, f);
  vec3 from = uRamp[0];
  vec3 to = uRamp[1];
  for (int i = 0; i < 7; i++) {
    if (i == index) { from = uRamp[i]; to = uRamp[i + 1]; }
  }
  vec3 lab = mix(from, to, shaped);
  if (uSilk > 0.0) {
    vec2 grad = vec2(coord(p + vec2(0.004, 0.0)) - raw, coord(p + vec2(0.0, 0.004)) - raw) / 0.004;
    vec2 slope = grad * sin(3.14159265 * clamp(raw, 0.0, 1.0) * uBands) * uSilk * 4.0;
    vec3 normal = normalize(vec3(-slope, 1.0));
    vec3 light = normalize(vec3(-uDir.y, uDir.x, 1.2));
    float diffuse = dot(normal, light) - light.z;
    lab = uRamp[0] + (lab - uRamp[0]) * (1.0 + (diffuse * 0.35 + max(diffuse, 0.0) * diffuse * 0.6) * uSilk);
  }
  lab = mix(uRamp[0], lab, smoothstep(0.0, 1.0, uReveal * 1.5 - length(vUv - 0.5) * 0.6));
  lab.x = (lab.x - 0.55) * uContrast + 0.55;
  lab.yz *= uSaturation;
  outColor = vec4(encode(labToRgb(lab)), 1.0);
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform float uGrain;
uniform float uGrainSize;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float clump(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  vec3 color = texture(uField, vUv).rgb;
  vec2 pixel = gl_FragCoord.xy + uFrame * vec2(17.0, 59.0);
  float fine = hash(pixel) + hash(pixel + 7.13) - 1.0;
  float coarse = (clump(pixel / max(uGrainSize, 1.0)) - 0.5) * 2.0;
  float grain = mix(fine, coarse, clamp(uGrainSize - 1.0, 0.0, 1.0) * 0.8);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color += grain * uGrain * (0.45 + 2.2 * luma * (1.0 - luma));
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

/** Mounts the effect in `container` (which must be positioned). Draws only while the container is on screen. */
export function createGrainient(container: HTMLElement, options: GrainientOptions): Background | null {
  const s = {
    type: options.type === 'radial' ? 1 : 0, angle: options.angle ?? 55, bands: clamp(options.bands ?? 1, 1, 8),
    speed: Math.max(0, options.speed ?? 1), flow: clamp(options.flow ?? .8, 0, 3), scale: clamp(options.scale ?? 1, .25, 3),
    softness: clamp(options.softness ?? 1, 0, 1), silk: clamp(options.silk ?? .35, 0, 1),
    grainAmount: clamp(options.grainAmount ?? .08, 0, .5), grainSize: clamp(options.grainSize ?? 1.2, .5, 4),
    contrast: clamp(options.contrast ?? 1, .2, 2), saturation: clamp(options.saturation ?? 1, 0, 2),
    variation: Math.max(0, options.variation ?? 0), stir: clamp(options.stir ?? 1, 0, 2), clickSwirl: options.clickSwirl ?? true,
    maxDpr: options.maxDpr ?? 1.5,
  };
  const colors = options.colors.slice(0, MAX_COLORS);
  const canvas = document.createElement('canvas');
  canvas.className = 'bg-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  container.prepend(canvas);
  const field = link(gl, FIELD), composite = link(gl, COMPOSITE);
  if (!field || !composite || !resolve(gl, field) || !resolve(gl, composite)) { canvas.remove(); return null; }
  const fu = field.uniforms, cu = composite.uniforms;
  const vao = gl.createVertexArray();
  const target = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, target);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const buffer = gl.createFramebuffer();
  const fieldSize = { width: 0, height: 0 };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = { width: 1, height: 1, ratio: 1 };
  const ramp = new Float32Array(MAX_COLORS * 3);
  colors.forEach((color, i) => ramp.set(toLab(hexToRgb(color)), i * 3));
  const stirs = new Float32Array(MAX_STIRS * 4), stirWeights = new Float32Array(MAX_STIRS), twirls = new Float32Array(MAX_TWIRLS * 4);
  type Sample = { x: number; y: number; vx: number; vy: number; age: number; grow: number; done: boolean };
  const trail: Sample[] = [];
  const spins: Array<{ x: number; y: number; age: number; direction: number }> = [];
  const pointer = { x: .5, y: .5, sx: .5, sy: .5, vx: 0, inside: false, fresh: true };
  let time = 0, introClock = reduce ? 1 : 0, frameSeed = 0, grainClock = 0;
  let raf = 0, last = 0, visible = false, external = true, disposed = false, quality = 0, slow = 0, counted = 0;
  let rect = { left: 0, top: 0, width: 1, height: 1 };

  const draw = () => {
    const aspect = view.width / view.height;
    const radians = (s.angle * Math.PI) / 180;
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.viewport(0, 0, fieldSize.width, fieldSize.height);
    gl.useProgram(field.program);
    gl.uniform1f(fu.uAspect, aspect);
    gl.uniform1f(fu.uTime, time);
    gl.uniform3fv(fu.uRamp, ramp);
    gl.uniform1i(fu.uCount, colors.length);
    gl.uniform1i(fu.uType, s.type);
    gl.uniform2f(fu.uDir, Math.sin(radians), Math.cos(radians));
    gl.uniform1f(fu.uExtent, aspect * Math.abs(Math.sin(radians)) + Math.abs(Math.cos(radians)));
    gl.uniform1f(fu.uBands, s.bands);
    gl.uniform1f(fu.uSoftness, s.softness);
    gl.uniform1f(fu.uFlow, s.flow);
    gl.uniform1f(fu.uScale, s.scale);
    gl.uniform1f(fu.uSilk, s.silk);
    gl.uniform4fv(fu.uStir, stirs);
    gl.uniform1fv(fu.uStirWeight, stirWeights);
    gl.uniform4fv(fu.uTwirl, twirls);
    gl.uniform2f(fu.uSeed, s.variation * 3.17, s.variation * 1.91);
    gl.uniform1f(fu.uContrast, s.contrast);
    gl.uniform1f(fu.uSaturation, s.saturation);
    gl.uniform1f(fu.uSettle, introClock * introClock * (3 - 2 * introClock));
    gl.uniform1f(fu.uReveal, introClock);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(composite.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.uniform1i(cu.uField, 0);
    gl.uniform1f(cu.uGrain, s.grainAmount);
    gl.uniform1f(cu.uGrainSize, s.grainSize * view.ratio);
    gl.uniform1f(cu.uFrame, frameSeed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const resize = () => {
    view.width = Math.max(1, container.clientWidth);
    view.height = Math.max(1, container.clientHeight);
    view.ratio = Math.min(devicePixelRatio || 1, s.maxDpr) * [1, .8, .6][quality];
    canvas.width = Math.max(1, Math.round(view.width * view.ratio));
    canvas.height = Math.max(1, Math.round(view.height * view.ratio));
    const width = Math.max(1, Math.round(canvas.width / 2)), height = Math.max(1, Math.round(canvas.height / 2));
    if (width !== fieldSize.width || height !== fieldSize.height) {
      fieldSize.width = width; fieldSize.height = height;
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    draw();
  };

  const updateTouches = (dt: number, aspect: number) => {
    const follow = 1 - Math.exp(-dt / .06);
    const px = pointer.sx, py = pointer.sy;
    pointer.sx += (pointer.x - pointer.sx) * follow;
    pointer.sy += (pointer.y - pointer.sy) * follow;
    const vx = ((pointer.sx - px) / dt) * aspect, vy = (pointer.sy - py) / dt;
    pointer.vx = vx;
    const head = trail[0];
    trail.forEach(sample => { if (sample.done) sample.age += dt; });
    if (pointer.inside && Math.hypot(vx, vy) > .02 && !reduce) {
      if (!head || head.done) {
        trail.unshift({ x: 0, y: 0, vx: 0, vy: 0, age: 0, grow: 0, done: false });
        if (trail.length > MAX_STIRS) trail.pop();
      }
      const live = trail[0];
      live.x = (pointer.sx - .5) * aspect; live.y = pointer.sy - .5; live.vx = vx; live.vy = vy;
      live.grow = Math.min(1, live.grow + dt / STIR_STEP);
      live.done = live.grow >= 1;
    } else if (head) head.done = true;
    while (trail.length && trail[trail.length - 1].age > STIR_LIFE) trail.pop();
    for (let i = 0; i < MAX_STIRS; i++) {
      const sample = trail[i];
      if (!sample) { stirWeights[i] = 0; continue; }
      const fade = 1 - sample.age / STIR_LIFE;
      const cap = Math.min(1, 2.2 / Math.max(Math.hypot(sample.vx, sample.vy), .001));
      stirs.set([sample.x, sample.y, sample.vx * cap, sample.vy * cap], i * 4);
      stirWeights[i] = fade * fade * sample.grow * s.stir * .05;
    }
    spins.forEach(spin => { spin.age += dt; });
    while (spins.length && spins[spins.length - 1].age > TWIRL_LIFE) spins.pop();
    for (let i = 0; i < MAX_TWIRLS; i++) {
      const spin = spins[i];
      if (!spin) { twirls[i * 4 + 2] = 0; continue; }
      const k = spin.age / TWIRL_LIFE;
      const envelope = Math.min(1, spin.age / .18) * (1 - k) * (1 - k);
      twirls.set([spin.x, spin.y, spin.direction * 2.4 * envelope, .16 + .1 * Math.min(1, spin.age / .5)], i * 4);
    }
  };

  const running = () => visible && external && !document.hidden && !disposed;
  const frame = (now: number) => {
    raf = 0;
    if (!running()) return;
    const dt = last ? clamp((now - last) / 1000, .001, .05) : 1 / 60;
    if (quality < 2 && last) {
      slow += now - last; counted++;
      if (counted === 60) { if (slow / counted > 24) { quality++; resize(); } slow = 0; counted = 0; }
    }
    last = now;
    if (!reduce) time += dt * s.speed * .16;
    if (introClock < 1) introClock = Math.min(1, introClock + dt / INTRO_SECONDS);
    grainClock += dt;
    if (!reduce && grainClock > 1 / 24) { grainClock = 0; frameSeed = (frameSeed + 1) % 97; }
    updateTouches(dt, view.width / view.height);
    draw();
    const busy = !reduce || introClock < 1 || trail.length > 0 || spins.length > 0;
    if (busy) raf = requestAnimationFrame(frame); else last = 0;
  };
  const wake = () => { if (!raf && running()) { last = 0; raf = requestAnimationFrame(frame); } };

  const locate = (event: PointerEvent) => {
    const x = (event.clientX - rect.left) / Math.max(1, rect.width);
    const y = 1 - (event.clientY - rect.top) / Math.max(1, rect.height);
    pointer.inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    pointer.x = x; pointer.y = y;
    if (pointer.fresh || !pointer.inside) { pointer.sx = x; pointer.sy = y; pointer.fresh = false; }
  };
  // The section's box is read once per pointer event, and only while the section is on screen.
  const measure = () => { const r = container.getBoundingClientRect(); rect = { left: r.left, top: r.top, width: r.width, height: r.height }; };
  const onPointerMove = (event: PointerEvent) => { if (!visible) return; measure(); locate(event); if (pointer.inside || trail.length) wake(); };
  const onPointerDown = (event: PointerEvent) => {
    if (!visible || !s.clickSwirl || reduce) return;
    measure(); locate(event);
    if (!pointer.inside) return;
    spins.unshift({ x: (pointer.x - .5) * (view.width / view.height), y: pointer.y - .5, age: 0, direction: pointer.vx < 0 ? 1 : -1 });
    if (spins.length > MAX_TWIRLS) spins.pop();
    wake();
  };
  const onPointerLeave = () => { pointer.inside = false; };
  const onVisibility = () => wake();
  const sizeObserver = new ResizeObserver(() => resize());
  sizeObserver.observe(container);
  const io = new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); wake(); });
  io.observe(container);
  addEventListener('pointermove', onPointerMove, { passive: true });
  addEventListener('pointerdown', onPointerDown, { passive: true });
  document.documentElement.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', onVisibility);
  resize();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    sizeObserver.disconnect(); io.disconnect();
    removeEventListener('pointermove', onPointerMove);
    removeEventListener('pointerdown', onPointerDown);
    document.documentElement.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', onVisibility);
    gl!.deleteTexture(target); gl!.deleteFramebuffer(buffer); gl!.deleteVertexArray(vao);
    gl!.deleteProgram(field!.program); gl!.deleteProgram(composite!.program);
    gl!.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  }
  return { setActive(on: boolean) { external = on; wake(); }, dispose };
}
