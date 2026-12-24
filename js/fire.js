/* The opening, drawn live in plain WebGL2: a wall of hand-painted Portuguese tiles with the restaurant's name and the Barcelos
   rooster on it, a hole that burns through to their own grill video, then plates that arrive as flames sweep up the screen. */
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
  // tiles: glaze, brush marks, grout, moving shade from leaves, and the grill's glow coming through the gaps
  const WALL = TOP + `
  uniform sampler2D tM, tH, tS; uniform vec2 uN, uPan, uSun; uniform float uZoom, uIgn, uBoil;
  vec4 h4(vec2 i) { vec4 v = fract(i.xyxy * vec4(.1031, .1030, .0973, .1099)); v += dot(v, v.wzxy + 33.33); return fract((v.xxyz + v.yzzw) * v.zywx); }
  void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uR) / uR.y, as = vec2(uR.y / uR.x, 1.), q = p / uZoom + uPan, uv = q * as + .5, g = uv * uN, id = floor(g), f = g - id, m = f - .5, c = abs(m); vec4 r = h4(id + 3.7);
    float n1 = texture(tN, q * vec2(2.2, 5.) + r.xy * .3).g, n2 = texture(tN, q * 6.).b, sd = length(max(c - .46, 0.)) + min(max(c.x - .46, c.y - .46), 0.) - .04, d = -sd - .010 - (texture(tN, g * .13).r - .5) * .012, px = 1.5 * uN.y / uR.y / uZoom, tile = smoothstep(0., px, d);
    float l = max(0., log2(float(textureSize(tM, 0).y) / uR.y / uZoom)); vec2 mu = (id + clamp(m + vec2(-m.y, m.x) * (r.z - .5) * .014 + .5 + (r.xy - .5) * .017, .0, 1.)) / uN;
    vec3 ink = textureLod(tM, mu, l).rgb, wide = textureLod(tM, mu, l + 4.).rgb, k = vec3(.3, .55, .15); float pool = clamp(dot(wide - ink, k), 0., 1.), blue = clamp((ink.b - ink.r) * 1.7, 0., 1.);
    ink = mix(ink, vec3(1.), blue * (.26 * n1 + .12 * n2)) * (1. - pool * .26);
    float pr = uIgn * 2.3 - length(q * vec2(.62, 1.)) - (n1 - .5) * .4, pm = smoothstep(0., .14, pr);
    vec3 col = vec3(.905, .905, .875) * (.945 + .07 * r.w) * mix(vec3(1.), vec3(.93, .97, 1.03), r.x * .6) * (.97 + .05 * n2) * mix(vec3(1.), ink, pm);
    vec2 dir = c.x > c.y ? vec2(sign(m.x), 0.) : vec2(0., sign(m.y)), n = dir * smoothstep(.045, 0., d) * .38 + (r.yz - .5) * .07 + (vec2(texture(tN, q * 1.5 + r.xy).r, texture(tN, q * 1.5 + r.zw).g) - .5) * .11; col *= 1. + dot(n, vec2(-.53, .85)) * .5;
    float big = mix(.74, 1.02, smoothstep(.7, 1.3, uR.x / uR.y)), sw = sin(uT * .55) * .016 + sin(uT * .93 + 1.) * .008; vec2 z = (q - .5 / as) / big; z += vec2(-z.y, z.x) * sw + (vec2(texture(tN, q * .5 + uT * .012).r, texture(tN, q * .5 - uT * .010).g) - .5) * .030; z += 1.;
    float sun = 1. - (textureLod(tS, z, 2.2).r * .62 + textureLod(tS, z + vec2(.012, .016), 3.6).r * .38) * smoothstep(0., .22, min(z.x, z.y));
    vec3 day = mix(vec3(.735, .76, .80), vec3(1.075, 1.06, 1.015), sun); col *= day; vec2 h = (q - uSun + n * 1.5) * vec2(1.15, .9); col += exp(-dot(h, h) * 9.) * (.05 + .13 * sun);
    col = mix(vec3(.70, .675, .62) * (.78 + .36 * n2) * day, col, tile);
    float hot = texture(tH, uv).r, T = max(hot * .8, smoothstep(0., .55, uBoil * 2.2 - length(q * vec2(.8, 1.)) * 1.15 - (textureLod(tN, q * 1.3, 2.5).g - .5) * .5)), fl = .30 + 1.15 * smoothstep(.28, .72, texture(tN, q * 1.25 - vec2(uT * .02, uT * .10)).r * .7 + texture(tN, q * 4. - vec2(0., uT * .2)).g * .3);
    col = mix(col, col * vec3(.21, .13, .10), smoothstep(.2, 1., T) * smoothstep(.02, .5, uBoil) * (.70 + .30 * smoothstep(.26, .0, d + (textureLod(tN, q * 2.2, 3.).r - .5) * .5)));
    col += ember(T * fl * .84) * (1. - tile + exp(-max(d, 0.) * 46.) * .55) * smoothstep(0., .22, T) + vec3(1., .30, .05) * T * fl * (exp(-max(d, 0.) * 9.) * .26 + .05);
    o = vec4(col + grain(), 1.);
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
  let blank, P, noise, muralT, tiles = [16, 9], shadeT, heatT, videoT;
  const quad = gl.createVertexArray(), dots = gl.createVertexArray(), dotBuf = gl.createBuffer();
  try {
    blank = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    P = { noise: build(VS, NOISE), wall: build(VS, WALL), film: build(VS, FILM), shade: build(VS, SHADE), plate: build(VS, PLATE), spark: build(SVS, SFS) };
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
  // the shadow of an orange tree just out of view, up in the right corner
  function treeShade() {
    const n = 1024, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = n; x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = 'round'; let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const leaf = (px, py, len, a) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * .45, -len * .26, len, 0); x.quadraticCurveTo(len * .45, len * .26, 0, 0); x.fill(); x.restore(); };
    const limb = (px, py, a, len, w, deep) => { const steps = Math.round(len / 22); for (let i = 0; i < steps; i++) { a += (rnd() - .5) * .22 + .012; const nx = px + Math.cos(a) * 22, ny = py + Math.sin(a) * 22; x.lineWidth = Math.max(2, w * (1 - i / steps)); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; if (i > 1 || deep) for (const s of [-1, 1]) if (rnd() < .74) leaf(px, py, 46 + rnd() * 34, a + s * (.55 + rnd() * .7)); if (!deep && i > 2 && rnd() < .34) limb(px, py, a + (rnd() < .5 ? -1 : 1) * (.5 + rnd() * .4), len * (.28 + rnd() * .22), w * .5, 1); } leaf(px, py, 62, a); };
    limb(1040, 190, 2.96, 720, 13, 0); limb(1040, 20, 2.62, 560, 12, 0); limb(900, -20, 2.35, 420, 9, 0); limb(1050, 430, 2.80, 400, 9, 0); limb(640, -30, 2.2, 260, 8, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); shadeT = inkTex(c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); c.width = c.height = 1;
  }
  /* ---------- the painted wall: border, branches, rooster and the name, laid out for this screen ---------- */
  const art = {}, SIGN = '"Bevan", Rockwell, Georgia, serif', BLUE = '#1b3f94', GOLD = '#f3b32a';
  const fetchArt = () => Promise.all(['friso', 'canto', 'ramo', 'galo'].map((n) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = `img/${n}.svg`; art[n] = im; })));
  function mural() {
    const T = wide ? lim(H / 10.5, 56, 124) : lim(W / 10, 34, 74); tiles = [Math.max(6, Math.round(W / T)), Math.max(6, Math.round(H / T))]; const tw = W / tiles[0], th = H / tiles[1], k = Math.min(2560 / W, Math.min(devicePixelRatio || 1, 2)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(W * k); c.height = Math.round(H * k); x.scale(k, k); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    const has = (n) => art[n] && art[n].naturalWidth, turned = (im, cx, cy, w, h, a, flip = 1) => { x.save(); x.translate(cx, cy); x.rotate(a); x.scale(flip, 1); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore(); };
    if (has('friso') && has('canto')) { const Q = Math.PI / 2, one = (im, w, h) => { const o = document.createElement('canvas'); o.width = Math.ceil(w * k); o.height = Math.ceil(h * k); o.getContext('2d').drawImage(im, 0, 0, o.width, o.height); return o; }, ea = one(art.friso, tw, th), eb = one(art.friso, th, tw), co = one(art.canto, tw, th), cp = one(art.canto, th, tw);
      for (let i = 1; i < tiles[0] - 1; i++) { turned(ea, (i + .5) * tw, th / 2, tw, th, 0); turned(ea, (i + .5) * tw, H - th / 2, tw, th, Q * 2); } for (let i = 1; i < tiles[1] - 1; i++) { turned(eb, tw / 2, (i + .5) * th, th, tw, -Q); turned(eb, W - tw / 2, (i + .5) * th, th, tw, Q); }
      turned(co, tw / 2, th / 2, tw, th, 0); turned(cp, W - tw / 2, th / 2, th, tw, Q); turned(co, W - tw / 2, H - th / 2, tw, th, Q * 2); turned(cp, tw / 2, H - th / 2, th, tw, -Q); }
    x.lineJoin = 'round'; x.textBaseline = 'alphabetic'; x.font = `200px ${SIGN}`; const CAP = x.measureText('H').actualBoundingBoxAscent || 140;
    // one line of shop-sign lettering: gold shade to the lower right, a white gap, then cobalt
    const sign = (s, cx, base, sx, sy, deep, mid) => { x.save(); x.translate(cx, base); x.scale(sx, sy); const m = x.measureText(s), ox = mid ? -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 : 0, u = 1 / sx, v = 1 / sy, lw = 2 / (sx + sy), n = Math.max(2, Math.ceil(deep * k)); x.strokeStyle = BLUE; x.lineWidth = (deep * .62) * lw; x.strokeText(s, ox + deep * u, deep * v); x.fillStyle = GOLD; x.strokeStyle = GOLD; x.lineWidth = lw * .6; for (let i = n; i >= 0; i--) { x.fillText(s, ox + deep * u * i / n, deep * v * i / n); } x.strokeStyle = '#fff'; x.lineWidth = deep * .5 * lw; x.strokeText(s, ox, 0); x.fillStyle = BLUE; x.fillText(s, ox, 0); x.restore(); };
    const fit = (s, w, cap, lo, hi) => { const m = x.measureText(s), nw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft; let sx = w / nw, sy = cap / CAP; if (sy > sx * hi) sy = sx * hi; if (sy < sx * lo) sx = sy / lo; return { sx, sy, w: nw * sx, cap: sy * CAP }; };
    const arch = (s, cx, base, size, w, R) => { const e = size / 200, ws = [...s].map((ch, i) => x.measureText(s.slice(0, i + 1)).width - x.measureText(s.slice(0, i)).width), sum = ws.reduce((a, b) => a + b, 0) * e, gap = Math.max(0, (w - sum) / (s.length - 1)); let at = -(sum + gap * (s.length - 1)) / 2; [...s].forEach((ch, i) => { const cw = ws[i] * e, a = (at + cw / 2) / R; x.save(); x.translate(cx + Math.sin(a) * R, base + R - Math.cos(a) * R); x.rotate(a); if (ch !== ' ') sign(ch, 0, 0, e, e, Math.max(1.6, size * .055), true); x.restore(); at += cw + gap; }); return R - Math.cos((w / 2) / R) * R; };
    const mid = W / 2, top = th + 8, low = H - $('[data-open-say]').offsetHeight - 116 - (wide ? 16 : 8), bh = low - top, bird = (h, base) => { const w = h * 870 / 1200; if (has('galo')) x.drawImage(art.galo, mid - w * .505, base - h, w, h); return w; }, twig = (sx, y, w, dirx) => { if (!has('ramo')) return; const h = w * 250 / 690; x.save(); x.translate(sx, y); x.scale(dirx, 1); x.drawImage(art.ramo, 0, 0, w, h); x.restore(); };
    if (wide) {
      const rh = bh * .80, rw = rh * .725, fs = lim(bh * .155, 28, 124), aw = Math.min(W * .62, fs * 9.3), edge = tw + Math.max(14, W * .018), room = mid - rw / 2 - edge - W * .018, a = fit('GRILL', room, bh * .33, .7, 1.6), b = fit('HOUSE', room, a.cap, .7, 1.75), cap = Math.min(a.cap, b.cap), base = top + bh * .50 + cap / 2, tip = Math.min(room * 1.02, (low - base) / (250 / 690) * .96);
      twig(mid - rw * .30, base + (low - base) * .10, tip, -1); twig(mid + rw * .30, base + (low - base) * .10, tip, 1); bird(rh, low);
      arch('The Portuguese', mid, top + fs * .86, fs, aw, aw * 1.5); const deep = cap * .055; sign('GRILL', edge + room / 2, base, a.sx, cap / CAP, deep, true); sign('HOUSE', W - edge - room / 2, base, b.sx, cap / CAP, deep, true);
    } else {
      const inn = W - tw * 2 - 18, two = bh > W * 1.12, fs = lim(Math.min(bh * .115, inn * .112), 18, 70), rows = two ? ['GRILL', 'HOUSE'] : ['GRILL HOUSE'], f = rows.map((s) => fit(s, inn - 6, two ? inn * .235 : inn * .17, .7, 1.75)), cap = Math.min(...f.map((v) => v.cap)), gap = cap * .20, words = cap * rows.length + gap * (rows.length - 1), rh = Math.min(bh - fs * 1.32 - words - cap * .30, inn * 1.12), slack = Math.max(0, bh - fs * 1.32 - words - cap * .30 - rh) / 2, foot = low - words - cap * .24 - slack;
      twig(mid - rh * .14, foot - inn * .22, inn * .47, -1); twig(mid + rh * .14, foot - inn * .22, inn * .47, 1); bird(rh, foot); arch('The Portuguese', mid, top + fs * .86 + slack, fs, Math.min(inn * .92, fs * 9.2), inn * 1.35);
      rows.forEach((s, i) => sign(s, mid, low - slack * .5 - (rows.length - 1 - i) * (cap + gap), f[i].sx, cap / CAP, cap * .06, true));
    }
    if (muralT) gl.deleteTexture(muralT); muralT = tex({ mip: true }); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); c.width = c.height = 1;
  }
  function inkTex(c) { const t = tex({ mip: true }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); return t; }

  /* ---------- sizes ---------- */
  let W = 0, H = 0, as = 1, wide = true, F = 15, Q = 1, L = {}, HW = 0, HH = 0, heat, heatB;
  const base = () => Math.min(devicePixelRatio || 1, W * H > 2.4e6 ? 1 : small ? 1.75 : 1.5);
  function fitCanvas() { cv.width = Math.round(W * base() * Q); cv.height = Math.round(H * base() * Q); }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; W = w; H = h; as = W / H; wide = as > 1.05; fitCanvas();
    sayH = $('[data-film-say]').offsetHeight; mural();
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
      stoke(dt); if (ign < 1) ign = Math.min(1, ign + dt / 2.5);
      use(P.wall, { uR: [cv.width, cv.height], uT: t, tN: noise, tM: muralT, tH: heatT, tS: shadeT, uN: tiles, uZoom: 1.012 + part(s, 0, HOLE[1]) * .34, uPan: [ptr.sx * .004, ptr.sy * .004], uSun: [ptr.sx * .9 - .32, ptr.sy * .9 + .22], uIgn: ign, uBoil: boil }); tri();
      if (hole > 0) { if (fresh && film.readyState > 1) { gl.bindTexture(gl.TEXTURE_2D, videoT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, film); fresh = false; Fire.film = true; } const big = wide ? .44 : Math.min(as * .62, .40); use(P.film, { uR: [cv.width, cv.height], uT: t, tN: noise, tV: videoT, uHole: -.12 + hole * (big + .10), uBig: big * 1.13, uAt: [0, .055], uLive: 1, uIn: 1 - (1 - hole) * .22 }); tri(); }
      const f0 = HOLE[0] + (HOLE[1] - HOLE[0]) * .62; use(P.shade, { uR: [cv.width, cv.height], uT: t, tN: noise, uA: 0, uB: part(s, f0, f0 + .25), uTop: Math.min(.8, sayH / H) }); tri();
    } else plate(DISH[done], 1, t, now);
    if (now1) plate(now1, fr, t, now);
    const f = fr; fly(dt, t, now1 ? 95 * (small ? .5 : 1) : done < 0 ? boil * 14 + hole * 18 + (ptr.push > .2 ? 10 : 0) : 0, () => (now1 ? [(R() - .5) * as, f * 1.3 - .72 + R() * .12, 1.7] : ptr.push > .2 && R() < .6 ? [ptr.x + (R() - .5) * .08, ptr.y + (R() - .5) * .06, 1.3] : [(R() - .5) * as * .95, R() * .8 - .5, .9]));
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

  const go = async () => { try { await Promise.race([Promise.all([document.fonts.load(`200px ${FONT}`, 'CHOURIÇO'), document.fonts.load('200px "Bevan"', 'The Portuguese GRILL HOUSE'), fetchArt()]), wait(3500)]); } catch (e) { /* system letters will do */ }
    treeShade(); resize(); if (!W) return; for (const d of DISH) { s = d.at[0] + .2; draw(performance.now(), .001); } s = (HOLE[0] + HOLE[1]) / 2; draw(performance.now(), .001); s = 0; roll(false); sp.forEach((x) => { x.life = 0; }); gl.finish(); // every effect is drawn once before anyone sees it
    Fire.on = true; dispatchEvent(new Event('fire-on')); };
  go();
})();
