/* The opening, drawn live in plain WebGL2: a bed of coals with the restaurant's name burning in it, a hole that burns
   through to their own grill video, then plates that arrive as flames sweep up the screen. No 3D library. */
(() => {
  'use strict';
  const root = document.documentElement, $ = (s) => document.querySelector(s);
  if (!root.classList.contains('gl')) return;
  const cv = $('[data-fire]'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) { root.classList.remove('gl'); return; }
  const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches, FONT = '"Gasoek One", Impact, sans-serif';
  const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), part = (s, a, b) => { const t = lim((s - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rgb = (h) => { const n = parseInt(h.trim().slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  /* ---------- when things happen, counted in screens scrolled ---------- */
  const K = small ? .86 : 1, HOLE = [.35 * K, 1.3 * K], BOIL = [.1 * K, 1.5 * K];
  const DISH = [
    { key: 'chicken', word: 'CHICKEN', bg: '#FFB21C', ink: '#C2260A', at: [2.1, 2.95], dir: [0, 1], turn: -.35, oval: 1 },
    { key: 'ribs', word: 'RIBS', bg: '#4E0C18', ink: '#FF6A2B', at: [3.5, 4.1], dir: [.55, .83], turn: .4 },
    { key: 'bifana', word: 'BIFANA', bg: '#17603F', ink: '#FFC93C', at: [4.65, 5.25], dir: [-.55, .83], turn: -.3, oval: 1 },
    { key: 'chourico', word: 'CHOURIÇO', bg: '#FF7434', ink: '#5A0A12', at: [5.8, 6.4], dir: [.2, .98], turn: .5 },
    { key: 'fish', word: 'FISH', bg: '#0E6A86', ink: '#C4F1EE', at: [6.95, 7.55], dir: [-.4, .92], turn: -.25, oval: 1 },
    { bg: '#C2300C', at: [8.1, 8.6], dir: [0, 1], turn: 0 }, // the menu's own colour, so one runs into the other
  ].map((d) => ({ ...d, at: d.at.map((v) => v * K), bgc: rgb(d.bg), inkc: rgb(d.ink || d.bg) }));
  const END = DISH[DISH.length - 1].at[1] + .02;

  /* ---------- shaders ---------- */
  const VS = '#version 300 es\nlayout(location=0) in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }';
  const TOP = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform vec2 uR; uniform float uT; uniform sampler2D tN; out vec4 o;
  vec3 ember(float t) { t = max(t, 0.); return vec3(1. - exp(-t * 2.7), 1. - exp(-t * t * .92), 1. - exp(-t * t * t * .26)); }
  float flame(vec2 p, float h, float seed) {
    vec2 q = vec2(p.x * 1.15 + seed, p.y * .55 - uT * .50); float w = texture(tN, q * .8 + .3).g - .5;
    float n = texture(tN, q + vec2(w * .20, w * .08)).r * .62 + texture(tN, q * 2.4 + vec2(w * .34, -uT * .42)).g * .48;
    return clamp((n - .34) * 2.7 - h * 3.1, 0., 1.5) * smoothstep(0., .012, h + .012);
  }
  vec4 burn(vec3 scene, float d, vec2 p, float seed, float live) {
    float a = smoothstep(0., .0035, d), h = max(-d, 0.), out1 = 1. - a, rim = smoothstep(.026, 0., d) * a * live;
    vec3 col = mix(scene, ember(.55 + rim * 1.25), smoothstep(.05, .75, rim));
    float f = flame(p, h, seed) * out1 * live, soot = smoothstep(.13, 0., h) * out1 * live;
    vec3 fire = ember(f * 1.25) * smoothstep(0., .30, f) + ember(1.05) * exp(-h * 46.) * out1 * live;
    return vec4(col * a + fire, max(a, max(soot * .9, smoothstep(0., .8, f) * .75)));
  }
  float grain() { return (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 190.; }
  `;
  const NOISE = `#version 300 es
  precision highp float; uniform vec2 uR; out vec4 o;
  float h(vec2 p, float s) { p = fract((p + s) * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float vn(vec2 p, float per, float s) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h(mod(i, per), s), h(mod(i + vec2(1, 0), per), s), f.x), mix(h(mod(i + vec2(0, 1), per), s), h(mod(i + 1., per), s), f.x), f.y); }
  float fb(vec2 u, float per, float s) { float a = .5, v = 0.; for (int i = 0; i < 6; i++) { v += a * vn(u * per, per, s + float(i) * 17.); a *= .52; per *= 2.; } return clamp((v / .98 - .5) * 1.9 + .5, 0., 1.); }
  void main() { vec2 u = gl_FragCoord.xy / uR; o = vec4(fb(u, 4., 1.), fb(u, 6., 91.), fb(u, 24., 41.), h(gl_FragCoord.xy, 5.)); }`;
  const BAKE = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform vec2 uR; uniform float uF; uniform sampler2D tN; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
  vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  float lump(vec2 p, out float ed, out vec2 ctr, out vec2 id) {
    vec2 x = p * uF; x += (vec2(texture(tN, x * .043).r, texture(tN, x * .043 + .37).g) - .5) * 1.1; vec2 n = floor(x), f = fract(x), mg, mr; float md = 9.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + h2(n + g) * .84 + .08 - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
    ed = 9.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + h2(n + g) * .84 + .08 - f; if (dot(mr - r, mr - r) > 1e-5) ed = min(ed, dot(.5 * (mr + r), normalize(r - mr))); }
    ctr = mr; id = n + mg; vec2 tilt = h2(id + 9.1) - .5; float dome = pow(smoothstep(0., .40, ed), .62), rough = texture(tN, x * .11 + id * .13).r, fine = texture(tN, x * .16 + id * .31).b;
    float cut = abs(dot(ctr, normalize(tilt + .001)) + (rough - .5) * .5); // a crack or facet across the lump
    return dome * (.62 + .5 * h2(id + 3.3).x) + dome * dot(ctr, tilt) * .95 + dome * (rough - .5) * .62 + (fine - .5) * .20 * dome - smoothstep(.07, 0., cut) * .16 * dome;
  }
  void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uR) / uR.y; float ed, e2; vec2 c, c2, id, i2; float e = 1.4 / uR.y, h = lump(p, ed, c, id), k = 1. / (e * uF);
    float hx = lump(p + vec2(e, 0.), e2, c2, i2), hy = lump(p + vec2(0., e), e2, c2, i2); vec3 n = normalize(vec3((h - hx) * k, (h - hy) * k, 1.5));
    float skin = texture(tN, p * uF * .13 + id * .27).b * .6 + texture(tN, p * uF * .06 + id * .41).r * .4;
    o0 = vec4(n.xy * .5 + .5, clamp(h * .7, 0., 1.), clamp(ed * 1.6, 0., 1.)); o1 = vec4(clamp(c / 3. + .5, 0., 1.), h2(id + 5.7).x, skin);
  }`;
  const COALS = TOP + `
  uniform sampler2D tA, tB, tM, tH; uniform float uF, uZoom, uIgn, uBoil, uLump, uDim; uniform vec2 uPan;
  float soft(vec2 u) { return textureLod(tM, u, 5.).r; }
  void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uR) / uR.y, as = vec2(uR.y / uR.x, 1.), q = p / uZoom + uPan, uv = q * as + .5; vec4 a = texture(tA, uv), b = texture(tB, uv); b.xy = texelFetch(tB, ivec2(clamp(uv, .0, .9999) * vec2(textureSize(tB, 0))), 0).xy;
    vec3 n = vec3(a.xy * 2. - 1., 0.); n.z = sqrt(max(0., 1. - dot(n.xy, n.xy))); float ed = a.w / 1.6, skin = b.w; vec2 c = q + (b.xy - .5) * 3. / uF, cu = c * as + .5;
    float br = textureLod(tN, c * .55 + vec2(uT * .019, -uT * .012), 0.).r, sl = textureLod(tN, c * 1.7 + vec2(-uT * .010, uT * .031), 0.).g, fl = texture(tN, q * 2.6 - vec2(0., uT * .06)).b;
    float ig = smoothstep(0., .38, uIgn * 2.3 - length(q * vec2(.60, 1.1)) * 1.05 - sl * .55), m = mix(textureLod(tM, uv, 0.).r, textureLod(tM, cu, 0.).r, uLump), dim = 1. - smoothstep(.42, .95, length((uv - .5) * vec2(1.25, 1.15))) * .5, hot = texture(tH, uv).r;
    float T = m * ig * (.66 + .52 * br) + hot * (.55 + .75 * sl) * (.6 + .5 * b.z) + smoothstep(.02, .55, uBoil * 1.55 - (1. - br) * .62 - (1. - sl) * .25) * (.55 + .55 * br); T *= (.80 + .40 * b.z) * dim;
    float ck = exp(-ed * 9.5), g = T * (.40 + .86 * ck + 1.25 * (skin - .44) + .22 * (fl - .5));
    float L = max(dot(n, normalize(vec3(-.42, .62, .55))), 0.), sp = pow(max(dot(n, normalize(vec3(-.22, .46, .86))), 0.), 22.);
    vec3 coal = vec3(.088, .078, .078) * (.35 + .95 * skin) * (.16 + 1.85 * L) + sp * vec3(.15, .135, .135) * (.4 + skin); coal *= mix(.16, 1., smoothstep(.0, .20, ed));
    vec2 e = vec2(.05 * as.x, .05); float near = soft(uv) * ig; vec2 gr = vec2(soft(uv + vec2(e.x, 0.)) - soft(uv - vec2(e.x, 0.)), soft(uv + vec2(0., e.y)) - soft(uv - vec2(0., e.y))) * ig;
    float lit = near + hot * .9 + uBoil * .6; coal += vec3(1., .25, .055) * lit * (.05 + .34 * max(dot(n, normalize(vec3(gr * 5., .42))), 0.)) * mix(.35, 1., smoothstep(0., .16, ed));
    float ash = smoothstep(.25, 1., T) * smoothstep(.50, .78, skin) * (1. - ck) * .55; vec3 col = mix(coal, vec3(.42, .30, .25) * (.25 + L * .8), ash * .5);
    vec3 hotc = ember(g * 1.16) * smoothstep(.03, .30, g) * (1. - ash * .45) * (.80 + .34 * L); col = col * (1. - min(1., hotc.r)) + hotc; col += vec3(1., .26, .04) * lit * .085;
    vec2 s = p * .8 + vec2(uT * .012, -uT * .045); float sm = texture(tN, s + (texture(tN, s * 1.7 + uT * .01).g - .5) * .22).r; col += smoothstep(.52, .95, sm) * (.035 + .16 * lit) * vec3(1., .62, .46);
    col *= mix(dim, 1., min(1., hotc.r)) * uDim; o = vec4(col + grain(), 1.);
  }`;
  const FILM = TOP + `
  uniform sampler2D tV; uniform float uHole, uBig, uLive, uIn; uniform vec2 uAt;
  void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uR) / uR.y, q = p - uAt; float n = (texture(tN, p * .62 + .11).r - .5) * .20 + (texture(tN, p * 1.9 + .4).g - .5) * .06, d = uHole - length(q) - n;
    if (d < -.55) discard; float w = smoothstep(.10, .0, d); vec2 wob = (vec2(texture(tN, p * 2.2 - vec2(0., uT * .5)).r, texture(tN, p * 2.2 + vec2(.4, -uT * .5)).g) - .5) * .035 * w;
    vec2 uv = (q + wob) / (uBig * 2.) * uIn; vec3 v = texture(tV, clamp(vec2(uv.x + .5, .5 - uv.y), .002, .998)).rgb; v = pow(v, vec3(1.02)) * 1.08; v *= mix(1., .25, smoothstep(.16, 0., d) * .8); v += vec3(1., .35, .08) * exp(-max(d, 0.) * 22.) * .55;
    o = burn(v, d, p, .37, uLive);
  }`;
  // the soft dark behind the words at the bottom of the screen
  const SHADE = TOP + `
  uniform float uA, uB, uTop;
  void main() { float y = gl_FragCoord.y / uR.y, k = max(uA * .80 * smoothstep(.40, .12, y), uB * .90 * smoothstep(uTop, uTop * .18, y)); if (k < .002) discard; o = vec4(vec3(.070, .051, .047) * k + grain() * k, k); }`;
  const PLATE = TOP + `
  uniform sampler2D tP, tW; uniform vec3 uBg, uInk; uniform vec2 uAt, uWat, uWs, uDir; uniform float uHas, uWord, uRot, uSize, uFront, uSeed, uFlat;
  void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uR) / uR.y; float as = uR.x / uR.y, d = 1., live = step(uFront, .9999);
    if (live > .5) { float f = dot(p, uDir) / (abs(uDir.x) * as + abs(uDir.y)) + .5 + (texture(tN, p * vec2(.62, .5) + uSeed).r - .5) * .42 + (texture(tN, p * 2.3 + uSeed).g - .5) * .07; d = (uFront * 1.62 - .36 - f) * .8; if (d < -.6) discard; }
    vec3 col = uBg;
    if (uFlat < .5) {
      vec2 q = p - uAt; float R = length(q); col = mix(uBg, min(uBg * 1.22 + .045, 1.), smoothstep(.75, .05, R)); col *= 1. - smoothstep(.55, 1.25, length(p / vec2(as, 1.) * 1.5)) * .22;
      vec2 t = (p - uWat) / uWs * .5 + .5; if (uWord > .5 && t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1.) col = mix(col, uInk, texture(tW, vec2(t.x, 1. - t.y)).r);
      if (uHas > .001) {
        float c = cos(uRot), s = sin(uRot); mat2 M = mat2(c, -s, s, c); vec2 u = M * q / uSize, sh = M * (q + vec2(-.012, .045)) / uSize; float dk = textureLod(tP, vec2(sh.x, -sh.y) * .47 + .5, 5.2).a * .6 + textureLod(tP, vec2(sh.x, -sh.y) * .49 + .5, 3.6).a * .4;
        col *= 1. - dk * .62 * uHas * smoothstep(1.32, .80, length(sh)); vec2 v = vec2(u.x, -u.y) * .5 + .5; if (v.x > 0. && v.x < 1. && v.y > 0. && v.y < 1.) { vec4 k = texture(tP, v, -.35) * uHas; col = col * (1. - k.a) + k.rgb; }
        vec2 z = vec2(q.x * 1.5, q.y * .8 - uT * .075); float st = texture(tN, z + (texture(tN, z * 1.6 - uT * .02).g - .5) * .30).r; col += smoothstep(.50, 1., st) * smoothstep(uSize * 1.05, 0., length(q * vec2(1., .8) - vec2(0., .06))) * .30 * uHas;
      }
    }
    o = live > .5 ? burn(col, d, p, uSeed, 1.) : vec4(col, 1.); o.rgb += grain();
  }`;
  const SVS = '#version 300 es\nlayout(location=0) in vec4 a; uniform vec2 uR; out float vH; void main() { vH = a.w; gl_Position = vec4(a.xy * 2. * vec2(uR.y / uR.x, 1.), 0., 1.); gl_PointSize = max(1.5, a.z * uR.y); }';
  const SFS = '#version 300 es\nprecision highp float; in float vH; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2., k = exp(-d * d * 7.) + exp(-d * d * 1.8) * .22; k *= smoothstep(1., .7, d); o = vec4(vec3(1., .30 + .55 * vH, .06 + .40 * vH * vH) * k * min(1., vH * 1.8), 0.); }';

  function build(vs, fs) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); p.log = () => gl.getShaderInfoLog(sh); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader ' + p.log() + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; } return { p, u };
  }
  function use(g, vals) { gl.useProgram(g.p); let unit = 0; for (const k in g.u) { const [loc, type] = g.u[k], v = vals[k]; if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v || blank); gl.uniform1i(loc, unit++); } else if (type === gl.FLOAT) gl.uniform1f(loc, v || 0); else if (type === gl.FLOAT_VEC2) gl.uniform2f(loc, v[0], v[1]); else if (type === gl.FLOAT_VEC3) gl.uniform3f(loc, v[0], v[1], v[2]); } }
  function tex({ wrap = gl.CLAMP_TO_EDGE, mip = false, w, h, fmt = gl.RGBA8 } = {}) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (w) gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); return t; }
  let blank, P, noise, bedA, bedB, mask, heatT, videoT;
  const quad = gl.createVertexArray(), dots = gl.createVertexArray(), dotBuf = gl.createBuffer();
  try {
    blank = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    P = { noise: build(VS, NOISE), bake: build(VS, BAKE), coals: build(VS, COALS), film: build(VS, FILM), shade: build(VS, SHADE), plate: build(VS, PLATE), spark: build(SVS, SFS) };
  } catch (e) { console.warn('The live fire could not start', e.message); root.classList.remove('gl'); return; }
  gl.bindVertexArray(quad); const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3), fbo = gl.createFramebuffer();
  function paintTo(texs, w, h, prog, vals) { gl.bindVertexArray(quad); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (texs.length === 1) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.drawBuffers(texs.map((t, i) => gl.COLOR_ATTACHMENT0 + i)); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); use(prog, vals); tri(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  { const n = 512; noise = tex({ wrap: gl.REPEAT }); gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, n, n); paintTo([noise], n, n, P.noise, { uR: [n, n] }); gl.bindTexture(gl.TEXTURE_2D, noise); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }

  /* ---------- lettering: drawn once per screen size, stretched to fill the space it is given ---------- */
  function letter(lines, W, H, box, gap, lo, hi, track = 0) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = `200px ${FONT}`; if (track && 'letterSpacing' in x) x.letterSpacing = `${track}px`;
    const m = lines.map((l) => { const k = x.measureText(l), cap = x.measureText('H').actualBoundingBoxAscent; return { l, x0: -k.actualBoundingBoxLeft, w: k.actualBoundingBoxRight + k.actualBoundingBoxLeft - track, cap }; });
    const each = (box.h - gap * (lines.length - 1)) / lines.length; let ext = 0;
    m.forEach((k, i) => { let sx = box.w / k.w, sy = each / k.cap; if (sy / sx > hi) sy = sx * hi; if (sy / sx < lo) sx = sy / lo; k.sx = sx; k.sy = sy; ext = Math.max(ext, sy * k.cap); });
    const top = box.y + (box.h - (ext * lines.length + gap * (lines.length - 1))) / 2; m.forEach((k, i) => { x.setTransform(k.sx, 0, 0, k.sy, box.x + (box.w - k.w * k.sx) / 2 - k.x0 * k.sx, top + i * (ext + gap) + k.cap * k.sy); x.fillText(k.l, 0, 0); }); return c;
  }
  function inkTex(c) { const t = tex({ mip: true }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); return t; }

  /* ---------- sizes ---------- */
  let W = 0, H = 0, as = 1, wide = true, F = 15, Q = 1, L = {}, HW = 0, HH = 0, heat, heatB;
  const base = () => Math.min(devicePixelRatio || 1, W * H > 2.4e6 ? 1 : small ? 1.75 : 1.5);
  function fitCanvas() { cv.width = Math.round(W * base() * Q); cv.height = Math.round(H * base() * Q); }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; W = w; H = h; as = W / H; wide = as > 1.05; fitCanvas();
    F = wide ? 27 : lim(20 / as, 28, 46); const bw = Math.round(Math.min(2560, W * Math.min(1.3 * (devicePixelRatio || 1), 1.8))), bh = Math.round(bw / as); [bedA, bedB].forEach((t) => t && gl.deleteTexture(t)); bedA = tex({ w: bw, h: bh }); bedB = tex({ w: bw, h: bh });
    gl.bindTexture(gl.TEXTURE_2D, bedB); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); paintTo([bedA, bedB], bw, bh, P.bake, { uR: [bw, bh], uF: F, tN: noise });
    sayH = $('[data-film-say]').offsetHeight;
    // the name, two rows, filling the screen between the logo and the buttons
    const mh = 900, mw = Math.round(mh * as), safe = $('[data-open-say]').offsetHeight + 116, y0 = lim(112 / H, .115, .24), y1 = 1 - lim((safe + (wide ? 34 : 12)) / H, .2, .5); if (mask) gl.deleteTexture(mask);
    const c = letter(['GRILL', 'HOUSE'], mw, mh, { x: mw * (wide ? .075 : .055), w: mw * (wide ? .85 : .89), y: mh * y0, h: mh * (y1 - y0) }, mh * (wide ? .05 : .03), .6, wide ? 1.35 : 2.5, wide ? 13 : 12); { const f = document.createElement('canvas'); f.width = mw; f.height = mh; const x = f.getContext('2d'); x.scale(1, -1); x.drawImage(c, 0, -mh); mask = inkTex(f); }
    // plates and their names
    L = wide ? { at: [0, -.075], size: Math.min(.365, as * .30, (as * .5 - (W * .045 + 235) / H + .055) / 1.22), oval: 1.22, word: [0, .235], box: [as * .475, .185] } : (() => { const top = .5 - 40 / H, bh = lim(as * .20, .085, .13), low = -.5 + ($('.dishes li').offsetHeight + 14) / H, room = top - bh * 2 + .05 - low, r = Math.min(as * .5, room / 2); return { at: [0, low + room / 2], size: r, oval: Math.min(as * .56, room / 1.44) / r, word: [0, top - bh], box: [as * .475, bh] }; })();
    for (const d of DISH) if (d.word) { if (d.ink1) gl.deleteTexture(d.ink1); const tw = Math.min(2048, Math.round(W * Math.min(devicePixelRatio || 1, 1.5))), th = Math.round(tw * L.box[1] / L.box[0]); d.ink1 = inkTex(letter([d.word], tw, th, { x: 0, y: th * .02, w: tw, h: th * (d.key === 'chourico' ? .84 : .96) }, 0, .55, wide ? 1.5 : 2.3)); }
    HW = 80; HH = Math.max(24, Math.round(HW / as)); heat = new Float32Array(HW * HH); heatB = new Uint8Array(HW * HH); if (heatT) gl.deleteTexture(heatT); heatT = tex(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, HW, HH, 0, gl.RED, gl.UNSIGNED_BYTE, heatB); warm = 0; dirty = true;
  }

  /* ---------- the pointer is a pair of bellows: coals flare where it moves ---------- */
  const ptr = { x: 0, y: 0, px: 0, py: 0, push: 0, sx: 0, sy: 0 }; let warm = 0, dirty = true;
  addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); if (r.bottom < 0) return; ptr.x = (e.clientX - r.left - r.width / 2) / r.height; ptr.y = -(e.clientY - r.top - r.height / 2) / r.height; ptr.push = Math.min(1, ptr.push + Math.hypot(ptr.x - ptr.px, ptr.y - ptr.py) * 5); }, { passive: true });
  addEventListener('pointerdown', (e) => { const r = cv.getBoundingClientRect(); if (r.bottom < 0) return; ptr.x = ptr.px = (e.clientX - r.left - r.width / 2) / r.height; ptr.y = ptr.py = -(e.clientY - r.top - r.height / 2) / r.height; ptr.push = 1; }, { passive: true });
  function stoke(dt) {
    if (ptr.push < .004 && warm < .004) { ptr.px = ptr.x; ptr.py = ptr.y; return; } const cool = Math.exp(-dt * .75); warm = 0; const steps = 3, rad = wide ? .085 : .065;
    for (let i = 0; i < heat.length; i++) heat[i] *= cool;
    if (ptr.push > .004) for (let k = 1; k <= steps; k++) { const cx = ((ptr.px + (ptr.x - ptr.px) * k / steps) / as + .5) * HW, cy = (ptr.py + (ptr.y - ptr.py) * k / steps + .5) * HH, R = rad * HH, x0 = Math.max(0, Math.floor(cx - R * 2)), x1 = Math.min(HW - 1, Math.ceil(cx + R * 2)), y0 = Math.max(0, Math.floor(cy - R * 2)), y1 = Math.min(HH - 1, Math.ceil(cy + R * 2)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2) / (R * R), i = y * HW + x; heat[i] = Math.min(1, heat[i] + Math.exp(-d * 1.6) * ptr.push * dt * 5); } }
    for (let i = 0; i < heat.length; i++) { const v = heat[i]; if (v > warm) warm = v; heatB[i] = v * 255; } ptr.px = ptr.x; ptr.py = ptr.y; ptr.push *= Math.exp(-dt * 5);
    gl.bindTexture(gl.TEXTURE_2D, heatT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HW, HH, gl.RED, gl.UNSIGNED_BYTE, heatB);
  }

  /* ---------- sparks ---------- */
  const N = small ? 70 : 170, sp = Array.from({ length: N }, () => ({ life: 0 })), spd = new Float32Array(N * 4); let owed = 0, nextSpark = 0;
  gl.bindVertexArray(dots); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, spd.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const R = Math.random; function spark(x, y, up = 1) { const s = sp[nextSpark]; nextSpark = (nextSpark + 1) % N; s.x = x; s.y = y; s.vx = (R() - .5) * .10; s.vy = (.10 + R() * .26) * up; s.max = s.life = 1.1 + R() * 2; s.size = (.0045 + R() * R() * .011) * (wide ? 1 : .8); s.seed = R() * 9; }
  function fly(dt, t, rate, where) { owed += dt * rate; while (owed > 1) { owed--; const q = where(); spark(q[0], q[1], q[2]); } let k = 0; for (const s of sp) { if (s.life <= 0) continue; s.life -= dt; s.vx += Math.sin(t * 2.3 + s.seed * 7 + s.y * 9) * dt * .22; s.vx *= 1 - dt * .7; s.vy += dt * .05; s.x += s.vx * dt; s.y += s.vy * dt; const f = s.life / s.max; spd[k++] = s.x; spd[k++] = s.y; spd[k++] = s.size * (.5 + f * .5); spd[k++] = Math.max(0, f) * (.72 + .28 * Math.sin(t * 17 + s.seed * 20)); } if (!k) return; gl.bindVertexArray(dots); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, spd, 0, k); gl.blendFunc(gl.ONE, gl.ONE); use(P.spark, { uR: [cv.width, cv.height] }); gl.drawArrays(gl.POINTS, 0, k / 4); gl.bindVertexArray(quad); }

  /* ---------- their grill video ---------- */
  const film = $('[data-grill]'); let fresh = false, rolling = false; videoT = tex(); { const im = new Image(); im.onload = () => { if (!rolling) { gl.bindTexture(gl.TEXTURE_2D, videoT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); dirty = true; } }; im.src = film.poster; }
  const heed = () => { fresh = true; if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(heed); }; if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(heed);
  function roll(on) { if (on === rolling) return; rolling = on; if (on) { film.play().catch(() => { rolling = false; tries++; }); } else film.pause(); } let tries = 0;

  /* ---------- plates: fetched after the coals are lit, one at a time, so nothing stutters ---------- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function plates() { for (const d of DISH) { if (!d.key) continue; try { const b = await (await fetch(`img/p-${d.key}${small ? '-s' : ''}.webp`)).blob(), im = await createImageBitmap(b, { premultiplyAlpha: 'premultiply' }); await wait(60); d.pic = tex({ mip: true }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); im.close(); d.since = performance.now(); dirty = true; } catch (e) { /* the name and colour still show */ } await wait(120); } }

  /* ---------- one frame ---------- */
  let sayH = 400, ign = 0, s = 0, lost = false, slow = [], lastDraw = 0, menuBg = DISH[DISH.length - 1].bgc;
  function plate(d, front, t, now) {
    const u = s - d.at[0], come = part(s, d.at[0] - .05, d.at[1] + .25), i = DISH.indexOf(d), next = DISH[i + 1], go = next ? part(s, next.at[0], next.at[1]) : 0, has = d.pic ? lim((now - d.since) / 300) : 0;
    use(P.plate, { uR: [cv.width, cv.height], uT: t, tN: noise, tP: d.pic, tW: d.ink1, uBg: next ? d.bgc : menuBg, uInk: d.inkc, uAt: [L.at[0] + ptr.sx * .012, L.at[1] - (1 - come) * .42 + go * .05 + ptr.sy * .010], uWat: [L.word[0] - ptr.sx * .02, L.word[1] - ptr.sy * .012 - (1 - come) * .08 + go * .03], uWs: L.box, uDir: d.dir, uHas: has, uWord: d.word ? 1 : 0, uRot: (d.turn || 0) * (1 - come) * 2.2 - u * .16 * Math.sign(d.turn || 1) + Math.sin(t * .22 + i) * .035, uSize: L.size * (d.oval ? L.oval : 1) * (.72 + .28 * come + go * .10), uFront: front, uSeed: i * .173 + .05, uFlat: d.key ? 0 : 1 }); tri();
  }
  function draw(now, dt) {
    const t = now / 1000 % 3000; gl.viewport(0, 0, cv.width, cv.height); gl.bindVertexArray(quad); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    ptr.sx += (ptr.x - ptr.sx) * (1 - Math.exp(-dt * 3)); ptr.sy += (ptr.y - ptr.sy) * (1 - Math.exp(-dt * 3)); let done = -1, now1 = null, fr = 0; DISH.forEach((d, i) => { const f = lim((s - d.at[0]) / (d.at[1] - d.at[0])); if (f >= 1) done = i; else if (f > 0 && !now1) { now1 = d; fr = f; } });
    const hole = part(s, HOLE[0], HOLE[1]), boil = part(s, BOIL[0], BOIL[1]); roll(done < 0 && tries < 4); // it runs from the start, so nothing has to wake up when the hole opens
    if (done < 0) {
      stoke(dt); if (ign < 1) ign = Math.min(1, ign + dt / 2.3);
      use(P.coals, { uR: [cv.width, cv.height], uT: t, tN: noise, tA: bedA, tB: bedB, tM: mask, tH: heatT, uF: F, uZoom: 1.035 + part(s, 0, HOLE[1]) * .34, uPan: [ptr.sx * .008, ptr.sy * .008], uIgn: ign, uBoil: boil * .72, uLump: wide ? .5 : .36, uDim: 1 }); tri();
      if (hole > 0) { if (fresh && film.readyState > 1) { gl.bindTexture(gl.TEXTURE_2D, videoT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, film); fresh = false; Fire.film = true; } const big = wide ? .44 : Math.min(as * .62, .40); use(P.film, { uR: [cv.width, cv.height], uT: t, tN: noise, tV: videoT, uHole: -.12 + hole * (big + .10), uBig: big * 1.13, uAt: [0, .055], uLive: 1, uIn: 1 - (1 - hole) * .22 }); tri(); }
      const f0 = HOLE[0] + (HOLE[1] - HOLE[0]) * .62; use(P.shade, { uR: [cv.width, cv.height], uT: t, tN: noise, uA: 1 - part(s, .12, HOLE[0] + .15), uB: part(s, f0, f0 + .25), uTop: Math.min(.8, sayH / H) }); tri();
    } else plate(DISH[done], 1, t, now);
    if (now1) plate(now1, fr, t, now);
    const f = fr; fly(dt, t, now1 ? 95 * (small ? .5 : 1) : done < 0 ? (ign < 1 ? 60 : 16 + hole * 14) : 0, () => (now1 ? [(R() - .5) * as, f * 1.3 - .72 + R() * .12, 1.7] : ptr.push > .2 && R() < .6 ? [ptr.x + (R() - .5) * .08, ptr.y + (R() - .5) * .06, 1.3] : [(R() - .5) * as * .95, R() * .8 - .5, .9]));
    dirty = false; lastDraw = now;
  }
  const Fire = window.Fire = { END, DISH, HOLE, small, get s() { return s; }, get q() { return Q; }, light() { ign = 0; lastDraw = 0; root.classList.add('lit'); setTimeout(plates, 400); }, setMenu(hex) { menuBg = rgb(hex); dirty = true; },
    /* called on every screen refresh with how far we have scrolled. Full speed while anything moves, 60 a second when the page is still. */
    frame(now, dt, at, moving) { if (lost || !W || at > END + 1.02) { roll(false); return; } const was = s; s = Math.max(0, at); const still = !moving && was === s && ptr.push < .01 && ign >= 1; if (still && !dirty && now - lastDraw < 14.5) return; draw(now, Math.min(.05, Math.max(.001, (now - (lastDraw || now - 16)) / 1000)));
      if (!still && dt < 200) { slow.push(dt); if (slow.length >= 50) { const m = [...slow].sort((a, b) => a - b)[25]; slow = []; tune(m); } } } };
  // slow computer: draw a little softer. If that did not make it any faster, the picture was not the problem, so go back to sharp and leave it.
  let was = 0, settled = false; function tune(m) { if (settled) return; if (was && m > was * .88) { Q = 1; settled = true; fitCanvas(); return; } if (m > 19 && Q > .5) { was = m; Q = Math.max(.5, Q * .75); fitCanvas(); } else was = 0; }
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; root.classList.remove('gl', 'lit'); dispatchEvent(new Event('fire-off')); });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (cv.clientWidth !== W || Math.abs(cv.clientHeight - H) > 4) resize(); }, 160); });

  const go = async () => { try { await Promise.race([document.fonts.load(`200px ${FONT}`, 'GRILL HOUSE Ç'), wait(3500)]); } catch (e) { /* system letters will do */ }
    resize(); if (!W) return; for (const d of DISH) { s = d.at[0] + .2; draw(performance.now(), .001); } s = (HOLE[0] + HOLE[1]) / 2; draw(performance.now(), .001); s = 0; roll(false); sp.forEach((x) => { x.life = 0; }); gl.finish(); // every effect is drawn once before anyone sees it
    Fire.on = true; dispatchEvent(new Event('fire-on')); };
  go();
})();
