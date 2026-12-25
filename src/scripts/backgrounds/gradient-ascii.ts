/* Gradient ASCII: a soft gradient glow drawn in monospaced characters that scramble under the pointer.
   Ported with changes from the React Bits component "Gradient ASCII" by David Haz (MIT + Commons Clause;
   see LICENSE-react-bits.md). Changes: plain TypeScript instead of a React component, the site's mono face
   for the glyphs, an external on/off switch so it only draws while its section is on screen, a frame budget
   that lowers the resolution on slow graphics, and pointer handling that never measures the DOM. */
import { clamp, createTarget, deleteTarget, hexToRgb, LAB_GLSL, link, resolve, sizeTarget, toLab, type Program, type Target } from './gl';

const MAX_COLORS = 8;
const MAX_CLICKS = 4;
const MAX_TRAIL = 24;
const CLICK_LIFE = 1.2;
const TRAIL_LIFE = 0.7;
const TRAIL_STEP = 0.015;
const INTRO_SECONDS = 2.4;
const ATLAS_CELL_W = 60;
const ATLAS_CELL_H = 100;
const ATLAS_COLUMNS = 16;
const FONT_SCALE = 0.78;
const SHAPES = { horizon: 0, pinch: 1, rise: 2, eclipse: 3 } as const;

export type GradientAsciiOptions = {
  colors: string[];
  /** Colour of the characters, separate from the gradient, and how far to apply it (0–1). */
  ink?: string; inkMix?: number;
  shape?: keyof typeof SHAPES;
  characters?: string;
  fontFamily?: string;
  cellSize?: number; density?: number; glyphOpacity?: number; glow?: number; depthOfField?: number;
  flicker?: number; softness?: number; scale?: number; flow?: number; speed?: number;
  gradientOpacity?: number; grain?: number; variation?: number;
  scrambleRadius?: number; clickWave?: boolean; intro?: boolean; maxDpr?: number;
};

/** Where the shape is centred, in CSS pixels from the container's top-left; null for the middle. */
export type Focus = { x: number; y: number } | null;

const COMMON = `
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

const FIELD = `#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uTime;
uniform int uShape;
uniform vec3 uRamp[8];
uniform int uCount;
uniform float uScale;
uniform float uSoftness;
uniform float uFlow;
uniform vec2 uSeed;
uniform vec4 uTrail[24];
uniform float uRadius;
uniform vec4 uClicks[4];
uniform int uClickEffect;
uniform float uIntro;
uniform float uFrame;
uniform vec2 uCenter;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;
${COMMON}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i), f);
  float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
${LAB_GLSL}
vec3 horizon(vec2 p, float time, out float order) {
  float span = 0.5 * max(uAspect, 1.0);
  float x = p.x / span;
  float arch = -0.17 - 0.2 * x * x + 0.02 * sin(time * 0.6);
  float soft = mix(0.05, 0.22, uSoftness);
  float edge = p.y - arch;
  float rim = 0.38 * smoothstep(-soft, 0.42, edge);
  vec2 sun = vec2(0.08 * sin(time * 0.31) * span, 0.58);
  float spread = length((p - sun) / vec2(0.95 * span, 0.75));
  float sky = mix(0.55, 1.0, smoothstep(0.2, 0.95, spread));
  order = clamp(edge * 1.3, 0.0, 1.0);
  return vec3(rim, sky, smoothstep(0.18, 0.62, edge));
}
vec3 pinch(vec2 p, float time, out float order) {
  float span = 0.5 * max(uAspect, 0.75);
  float x = p.x / span;
  float sway = 0.02 * sin(x * 1.7 + time * 0.55);
  float breathe = 1.0 + 0.06 * sin(time * 0.8);
  float width = (0.13 + 0.22 * x * x) * breathe * mix(0.85, 1.2, uSoftness);
  float y = abs(p.y - sway) / width;
  float t = exp(-pow(y, 2.2)) * (0.42 + 0.58 * exp(-x * x * 1.8));
  order = clamp(abs(p.y - sway) * 2.4 + abs(x) * 0.3, 0.0, 1.0);
  return vec3(t, t, 0.0);
}
vec3 rise(vec2 p, float time, out float order) {
  float wide = max(uAspect, 0.9);
  vec2 center = vec2(0.05 * sin(time * 0.45) * wide, -0.7);
  vec2 radius = vec2(0.82 * wide, 0.64 * (1.0 + 0.04 * sin(time * 0.8)));
  float d = length((p - center) / radius);
  float soft = mix(0.6, 1.15, uSoftness);
  float t = clamp(pow(clamp(1.0 - d, 0.0, 1.0), soft) * 1.35, 0.0, 1.0);
  order = clamp((d - 0.2) * 1.3, 0.0, 1.0);
  return vec3(t, t, 0.0);
}
vec3 eclipse(vec2 p, float time, out float order) {
  float fit = min(1.0, uAspect * 1.25);
  float r = 0.23 * fit * (1.0 + 0.015 * sin(time * 0.9));
  float angle = atan(p.y, p.x);
  float rays = noise(vec2(cos(angle), sin(angle)) * 2.2 + time * 0.08) * 0.8 + 0.6;
  float d = length(p) - r;
  float reach = mix(0.07, 0.15, uSoftness) * rays * fit;
  float t = smoothstep(-0.006, 0.006 + 0.02 * uSoftness, d) * exp(-max(d, 0.0) / reach);
  order = clamp(d * 2.0, 0.0, 1.0);
  return vec3(t, t, 0.0);
}
vec4 tone(float t) {
  float x = smoothstep(0.3, 1.0, t) * float(uCount - 1);
  int index = int(floor(x));
  return vec4(mix(uRamp[index], uRamp[min(index + 1, uCount - 1)], fract(x)), smoothstep(0.0, 0.38, t));
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float time = uTime;
  vec2 q = (p - uCenter) / uScale;
  vec2 warp = vec2(
    noise(q * 1.6 + uSeed + vec2(0.0, time * 0.3)),
    noise(q * 1.6 + uSeed.yx + vec2(4.3, -time * 0.24))
  ) - 0.5;
  q += warp * uFlow * (uShape == 3 ? 0.04 : 0.18);
  float order = 0.0;
  vec3 shape;
  if (uShape == 0) shape = horizon(q, time, order);
  else if (uShape == 1) shape = pinch(q, time, order);
  else if (uShape == 2) shape = rise(q, time, order);
  else shape = eclipse(q, time, order);
  float reveal = clamp((uIntro * 1.45 - order) / 0.45, 0.0, 1.0);
  reveal = reveal * reveal * (3.0 - 2.0 * reveal);
  float scramble = 0.0;
  for (int i = 0; i < 24; i++) {
    vec4 point = uTrail[i];
    if (point.z <= 0.0) continue;
    vec2 d = p - point.xy;
    scramble = max(scramble, point.z * exp(-dot(d, d) / (uRadius * uRadius)));
  }
  for (int i = 0; i < 4; i++) {
    vec4 c = uClicks[i];
    if (c.w <= 0.0 || uClickEffect == 0) continue;
    float d = length(p - c.xy);
    scramble = max(scramble, exp(-pow((d - c.z * 0.75) / 0.06, 2.0)) * c.w);
  }
  vec2 t = clamp(shape.xy * mix(0.7, 1.0, reveal), 0.0, 1.0);
  vec4 mixed = mix(tone(t.x), tone(t.y), shape.z);
  vec3 color = encode(labToRgb(mixed.rgb));
  float alpha = mixed.a * reveal;
  float dither = (hash12(gl_FragCoord.xy + uFrame * 13.7) - 0.5) / 255.0;
  outColor = clamp(vec4(color * alpha + dither, alpha + dither), 0.0, 1.0);
  outAux = vec4(reveal, scramble, 0.0, 1.0);
}`;

const GLYPHS = `
uniform sampler2D uField;
uniform sampler2D uAux;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform vec2 uOffset;
uniform vec2 uAtlasGrid;
uniform float uCount;
uniform float uDensity;
uniform float uOpacity;
uniform float uFlicker;
uniform float uDepth;
uniform float uGlyphTime;
uniform float uSeedValue;
uniform vec3 uInk;
uniform float uInkMix;
${COMMON}
float sampleGlyph(float index, vec2 local, vec2 coord, float soft) {
  float column = mod(index, uAtlasGrid.x);
  float row = floor(index / uAtlasGrid.x);
  vec2 atlasUv = vec2((column + local.x) / uAtlasGrid.x, (row + 1.0 - local.y) / uAtlasGrid.y);
  vec2 continuous = coord / uAtlasGrid;
  float scale = exp2(soft);
  return textureGrad(uAtlas, atlasUv, dFdx(continuous) * scale, dFdy(continuous) * scale).a;
}
vec4 glyphAt(vec2 px) {
  vec2 coord = (px - uOffset) / uCell;
  vec2 cell = floor(coord);
  vec2 local = coord - cell;
  vec2 uv = clamp(((cell + 0.5) * uCell + uOffset) / uResolution, vec2(0.0), vec2(1.0));
  vec4 field = texture(uField, uv);
  vec4 aux = texture(uAux, uv);
  float luma = dot(field.rgb, vec3(0.2126, 0.7152, 0.0722));
  float pick = hash12(cell + uSeedValue * 7.31);
  float level = hash12(cell * 1.73 + 4.1 + uSeedValue);
  float tick = floor(uGlyphTime * 9.0 + level * 9.0);
  float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.4 + (level - 0.5) * 0.1;
  float tone = clamp(pow(luma, 0.75) + wobble, 0.0, 1.0);
  float index = floor(tone * (uCount - 1.0) + 0.5);
  float decode = max(aux.g, 1.0 - aux.r);
  if (decode > 0.02) {
    float frame = floor(uGlyphTime * 20.0);
    if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));
  }
  float present = step(pick, uDensity * mix(1.0, 0.3 + tone * 1.1, 0.55));
  float cutoff = smoothstep(0.03, 0.1, luma);
  float focus = step(hash12(cell * 0.71 + 9.2 + uSeedValue), uDepth);
  float coverage = sampleGlyph(index, local, coord, focus * 1.2);
  float alpha = uOpacity * present * cutoff * coverage * mix(1.0, 0.35 + 0.65 * level, 0.55 * (1.0 - 0.6 * uInkMix)) * (1.0 - focus * 0.5);
  // The characters can carry their own colour; brightness still follows the gradient under them.
  vec3 light = mix(field.rgb * 0.55 + vec3(0.03) * field.a, uInk * (0.5 + 0.5 * tone) * field.a, uInkMix);
  return vec4(light * alpha, mix(0.6, 1.0, uInkMix) * field.a * alpha);
}
`;

const HALO = `#version 300 es
precision highp float;
uniform float uDownscale;
in vec2 vUv;
out vec4 outColor;
${GLYPHS}
void main() { outColor = glyphAt(gl_FragCoord.xy * uDownscale); }`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 sum = texture(uSource, vUv) * 0.2270270270;
  sum += texture(uSource, vUv + uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv - uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv + uStep * 3.2307692308) * 0.0702702703;
  sum += texture(uSource, vUv - uStep * 3.2307692308) * 0.0702702703;
  outColor = sum;
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uHalo;
uniform float uGlow;
uniform float uGradient;
uniform float uGrain;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
${GLYPHS}
void main() {
  vec4 base = texture(uField, vUv) * uGradient;
  vec4 glyph = glyphAt(gl_FragCoord.xy);
  vec4 halo = texture(uHalo, vUv) * uGlow;
  // With their own colour the characters sit over the gradient; added to it, the two would blend to grey.
  vec4 color = base * (1.0 - glyph.a * uInkMix) + glyph + halo;
  float grain = (hash12(gl_FragCoord.xy + uFrame * vec2(17.0, 59.0)) + hash12(gl_FragCoord.xy * 1.31 + uFrame * 7.0) - 1.0) * uGrain;
  float body = clamp(color.a, 0.0, 1.0);
  color.rgb += grain * (0.25 + body) * 0.5;
  color.a = clamp(color.a, 0.0, 1.0);
  color.rgb = clamp(color.rgb, 0.0, color.a);
  outColor = color;
}`;

function buildAtlas(gl: WebGL2RenderingContext, characters: string, fontFamily: string) {
  const list = [...new Set([...characters].filter(char => char !== '\n' && char !== '\r'))];
  if (!list.length) list.push(' ');
  const columns = Math.min(ATLAS_COLUMNS, list.length);
  const rows = Math.ceil(list.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_CELL_W * columns;
  canvas.height = ATLAS_CELL_H * rows;
  const context = canvas.getContext('2d');
  if (context) {
    context.font = `400 ${Math.round(ATLAS_CELL_H * FONT_SCALE)}px ${fontFamily}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#fff';
    list.forEach((char, index) => {
      const column = index % columns, row = Math.floor(index / columns);
      context.fillText(char, column * ATLAS_CELL_W + ATLAS_CELL_W / 2, row * ATLAS_CELL_H + ATLAS_CELL_H / 2 + 3);
    });
  }
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { texture, count: list.length, grid: [columns, rows] as const };
}

export type Background = { setActive(on: boolean): void; dispose(): void; setFocus?(focus: Focus): void };

/** Mounts the effect in `container` (which must be positioned). Returns null when WebGL2 is unavailable. */
export function createGradientAscii(container: HTMLElement, options: GradientAsciiOptions): Background | null {
  const s = {
    shape: SHAPES[options.shape ?? 'horizon'], characters: options.characters ?? ' =+xX0S8#@',
    fontFamily: options.fontFamily ?? '"DM Mono", ui-monospace, monospace',
    cellSize: clamp(options.cellSize ?? 18, 6, 64), density: clamp(options.density ?? .8, 0, 1),
    glyphOpacity: clamp(options.glyphOpacity ?? .85, 0, 1), glow: clamp(options.glow ?? .2, 0, 2),
    depthOfField: clamp(options.depthOfField ?? 0, 0, 1), flicker: clamp(options.flicker ?? .2, 0, 1),
    softness: clamp(options.softness ?? .5, 0, 1), scale: clamp(options.scale ?? 1, .4, 2.5), flow: clamp(options.flow ?? .5, 0, 2),
    speed: Math.max(0, options.speed ?? 1), gradientOpacity: clamp(options.gradientOpacity ?? .9, 0, 1),
    grain: clamp(options.grain ?? .08, 0, .4), variation: Math.max(0, options.variation ?? 0),
    scrambleRadius: clamp(options.scrambleRadius ?? .1, .02, .4), clickWave: options.clickWave ?? true,
    intro: options.intro ?? true, maxDpr: options.maxDpr ?? 1.5,
  };
  const colors = options.colors.slice(0, MAX_COLORS);
  const ink = hexToRgb(options.ink ?? '#ffffff');
  const canvas = document.createElement('canvas');
  canvas.className = 'bg-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  container.append(canvas);

  const field = link(gl, FIELD), halo = link(gl, HALO), blur = link(gl, BLUR), composite = link(gl, COMPOSITE);
  if (!field || !halo || !blur || !composite) { canvas.remove(); return null; }
  const programs: Program[] = [field, halo, blur, composite];
  // Compile in the background where the driver allows it, so the first frame never blocks the page.
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
  let ready = false;
  const linked = () => !parallel || programs.every(item => gl.getProgramParameter(item.program, parallel.COMPLETION_STATUS_KHR));

  const vao = gl.createVertexArray();
  const fieldTarget = createTarget(gl, 2);
  const haloA = createTarget(gl, 1), haloB = createTarget(gl, 1);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = { width: 1, height: 1, ratio: 1 };
  const ramp = new Float32Array(MAX_COLORS * 3);
  colors.forEach((color, i) => ramp.set(toLab(hexToRgb(color)), i * 3));
  const clickData = new Float32Array(MAX_CLICKS * 4), trailData = new Float32Array(MAX_TRAIL * 4);
  const clicks: Array<{ x: number; y: number; age: number }> = [];
  const trail: Array<{ x: number; y: number; age: number }> = [];
  let atlas = buildAtlas(gl, s.characters, s.fontFamily);
  let time = 0, glyphTime = 0, introClock = s.intro && !reduce ? 0 : 1, frameSeed = 0, grainClock = 0;
  let raf = 0, last = 0, active = true, disposed = false, quality = 0, slow = 0, counted = 0;
  let focus: Focus = null;

  // The atlas is rebuilt once the mono face has loaded, so the glyphs are never drawn in a fallback font.
  void document.fonts?.load(`400 64px ${s.fontFamily}`, s.characters).then(() => {
    if (disposed) return;
    gl.deleteTexture(atlas.texture);
    atlas = buildAtlas(gl, s.characters, s.fontFamily);
  }, () => {});

  const bindGlyphs = (program: Program, width: number, height: number) => {
    const u = program.uniforms;
    const cellH = s.cellSize * view.ratio, cellW = cellH * (ATLAS_CELL_W / ATLAS_CELL_H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[0]); gl.uniform1i(u.uField, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[1]); gl.uniform1i(u.uAux, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, atlas.texture); gl.uniform1i(u.uAtlas, 2);
    gl.uniform2f(u.uResolution, width, height);
    gl.uniform2f(u.uCell, cellW, cellH);
    gl.uniform2f(u.uOffset, (width - Math.ceil(width / cellW) * cellW) / 2, (height - Math.ceil(height / cellH) * cellH) / 2);
    gl.uniform2f(u.uAtlasGrid, atlas.grid[0], atlas.grid[1]);
    gl.uniform1f(u.uCount, atlas.count);
    gl.uniform1f(u.uDensity, s.density);
    gl.uniform1f(u.uOpacity, s.glyphOpacity);
    gl.uniform1f(u.uFlicker, reduce ? 0 : s.flicker);
    gl.uniform1f(u.uDepth, s.depthOfField);
    gl.uniform1f(u.uGlyphTime, glyphTime);
    gl.uniform1f(u.uSeedValue, s.variation);
    gl.uniform3f(u.uInk, ink[0], ink[1], ink[2]);
    gl.uniform1f(u.uInkMix, options.ink ? clamp(options.inkMix ?? 1, 0, 1) : 0);
  };

  const draw = () => {
    if (!ready) return;
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fieldTarget.framebuffer);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, fieldTarget.width, fieldTarget.height);
    gl.useProgram(field.program);
    const fu = field.uniforms;
    gl.uniform1f(fu.uAspect, view.width / view.height);
    gl.uniform1f(fu.uTime, time);
    gl.uniform1i(fu.uShape, s.shape);
    gl.uniform3fv(fu.uRamp, ramp);
    gl.uniform1i(fu.uCount, colors.length);
    gl.uniform1f(fu.uScale, s.scale);
    gl.uniform1f(fu.uSoftness, s.softness);
    gl.uniform1f(fu.uFlow, s.flow);
    gl.uniform2f(fu.uSeed, s.variation * 3.17, s.variation * 1.91);
    gl.uniform4fv(fu.uTrail, trailData);
    gl.uniform1f(fu.uRadius, s.scrambleRadius);
    gl.uniform4fv(fu.uClicks, clickData);
    gl.uniform1i(fu.uClickEffect, s.clickWave ? 1 : 0);
    gl.uniform1f(fu.uIntro, introClock);
    gl.uniform1f(fu.uFrame, frameSeed);
    gl.uniform2f(fu.uCenter, focus ? (focus.x / view.width - .5) * (view.width / view.height) : 0, focus ? .5 - focus.y / view.height : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const glowing = s.glow > .001;
    if (glowing) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, haloA.framebuffer);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.viewport(0, 0, haloA.width, haloA.height);
      gl.useProgram(halo.program);
      bindGlyphs(halo, canvas.width, canvas.height);
      gl.uniform1f(halo.uniforms.uDownscale, canvas.width / haloA.width);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(blur.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(blur.uniforms.uSource, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, haloB.framebuffer);
      gl.bindTexture(gl.TEXTURE_2D, haloA.textures[0]);
      gl.uniform2f(blur.uniforms.uStep, 1 / haloA.width, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, haloA.framebuffer);
      gl.bindTexture(gl.TEXTURE_2D, haloB.textures[0]);
      gl.uniform2f(blur.uniforms.uStep, 0, 1 / haloA.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(composite.program);
    bindGlyphs(composite, canvas.width, canvas.height);
    const cu = composite.uniforms;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, haloA.textures[0]); gl.uniform1i(cu.uHalo, 3);
    gl.uniform1f(cu.uGlow, glowing ? s.glow : 0);
    gl.uniform1f(cu.uGradient, s.gradientOpacity);
    gl.uniform1f(cu.uGrain, s.grain);
    gl.uniform1f(cu.uFrame, frameSeed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const resize = () => {
    view.width = Math.max(1, container.clientWidth);
    view.height = Math.max(1, container.clientHeight);
    view.ratio = Math.min(devicePixelRatio || 1, s.maxDpr) * [1, .8, .6][quality];
    canvas.width = Math.max(1, Math.round(view.width * view.ratio));
    canvas.height = Math.max(1, Math.round(view.height * view.ratio));
    sizeTarget(gl, fieldTarget, Math.max(1, Math.round(canvas.width / 2)), Math.max(1, Math.round(canvas.height / 2)));
    const hw = Math.max(1, Math.round(canvas.width / 4)), hh = Math.max(1, Math.round(canvas.height / 4));
    sizeTarget(gl, haloA, hw, hh);
    sizeTarget(gl, haloB, hw, hh);
    draw();
  };

  const updateInput = (dt: number) => {
    trail.forEach(point => { point.age += dt; });
    while (trail.length && trail[trail.length - 1].age > TRAIL_LIFE) trail.pop();
    for (let i = 0; i < MAX_TRAIL; i++) {
      const point = trail[i];
      if (!point) { trailData[i * 4 + 2] = 0; continue; }
      const k = 1 - point.age / TRAIL_LIFE;
      trailData.set([point.x, point.y, k * k, 0], i * 4);
    }
    clicks.forEach(click => { click.age += dt; });
    while (clicks.length && clicks[clicks.length - 1].age > CLICK_LIFE) clicks.pop();
    for (let i = 0; i < MAX_CLICKS; i++) {
      const click = clicks[i];
      if (!click) { clickData[i * 4 + 3] = 0; continue; }
      const k = click.age / CLICK_LIFE;
      clickData.set([click.x, click.y, click.age, Math.min(1, click.age / .08) * (1 - k) * (1 - k)], i * 4);
    }
  };

  const frame = (now: number) => {
    raf = 0;
    if (disposed || !active || document.hidden) return;
    raf = requestAnimationFrame(frame);
    if (!ready) {
      if (!linked()) return;
      if (!programs.every(item => resolve(gl, item))) { dispose(); return; }
      ready = true;
      resize();
    }
    const dt = last ? clamp((now - last) / 1000, .001, .05) : 1 / 60;
    // Frame budget: if the page keeps missing frames, draw this layer at a lower resolution.
    if (quality < 2 && last) {
      slow += now - last; counted++;
      if (counted === 60) { if (slow / counted > 24) { quality++; resize(); } slow = 0; counted = 0; }
    }
    last = now;
    if (!reduce) { time += dt * s.speed * .5; glyphTime += dt * Math.max(s.speed, .15); }
    if (introClock < 1) introClock = Math.min(1, introClock + dt / INTRO_SECONDS);
    grainClock += dt;
    if (!reduce && grainClock > 1 / 24) { grainClock = 0; frameSeed = (frameSeed + 1) % 97; }
    updateInput(dt);
    draw();
    if (reduce && introClock >= 1 && !clicks.length && !trail.length) { cancelAnimationFrame(raf); raf = 0; last = 0; }
  };
  const wake = () => { if (!raf && !disposed && active && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };

  // The container fills the window, so pointer positions come straight from the event: no DOM reads.
  const locate = (event: PointerEvent) => {
    const aspect = view.width / view.height;
    return { x: (event.clientX / view.width - .5) * aspect, y: .5 - event.clientY / view.height };
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!active || reduce) return;
    const p = locate(event);
    const head = trail[0];
    const gap = head ? Math.hypot(p.x - head.x, p.y - head.y) : Infinity;
    if (gap < TRAIL_STEP) return;
    if (head && head.age < .1) {
      const steps = Math.min(6, Math.floor(gap / (TRAIL_STEP * 2)));
      for (let i = 1; i <= steps; i++) { const k = i / (steps + 1); trail.unshift({ x: head.x + (p.x - head.x) * k, y: head.y + (p.y - head.y) * k, age: 0 }); }
    }
    trail.unshift({ x: p.x, y: p.y, age: 0 });
    trail.length = Math.min(trail.length, MAX_TRAIL);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (!active || reduce || !s.clickWave) return;
    const p = locate(event);
    clicks.unshift({ ...p, age: 0 });
    if (clicks.length > MAX_CLICKS) clicks.pop();
  };
  const onVisibility = () => wake();
  const observer = new ResizeObserver(() => { if (ready) resize(); });
  observer.observe(container);
  addEventListener('pointermove', onPointerMove, { passive: true });
  addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  wake();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    observer.disconnect();
    removeEventListener('pointermove', onPointerMove);
    removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('visibilitychange', onVisibility);
    [fieldTarget, haloA, haloB].forEach((target: Target) => deleteTarget(gl!, target));
    gl!.deleteTexture(atlas.texture);
    gl!.deleteVertexArray(vao);
    programs.forEach(item => gl!.deleteProgram(item.program));
    gl!.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  }

  return {
    setFocus(next: Focus) { focus = next; },
    setActive(on: boolean) {
      if (on === active) return;
      active = on;
      canvas.style.visibility = on ? '' : 'hidden';
      if (on) wake();
    },
    dispose,
  };
}
