/* The opening, drawn live in plain WebGL2: the restaurant's own logo as a Portuguese flag in the wind. Scrolling lifts it away
   (the flag itself never burns) to show a tiled wall that heats up and burns open onto their grill video, then plates that arrive as flames sweep up the screen. */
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
  const K = small ? .86 : 1, LIFT = [.03, .86 * K], HOLE = [.46 * K, 1.36 * K], BOIL = [.12 * K, 1.5 * K];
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
  // the flag: a sheet hung from above the screen. Lifting curls it up towards us and away over the top, right-hand side first
  const HANG = `
  const float LEN = 1.24, OVER = 1.16, FAR = 2.4;
  float led(float x, float lift) { float e = clamp(lift * 1.42 - .42 * (1. - x), 0., 1.); return e * e * (3. - 2. * e); }
  vec3 sheet(float x, float r, float lift, out vec3 n) { float e = led(x, lift), k = e * 3.3 / LEN, a = k * r; n = vec3(0., sin(a), cos(a)); return vec3(0., .5 * LEN + e * e * .66, 0.) + (k < .002 ? vec3(0., -r, 0.) : vec3(0., -sin(a) / k, (1. - cos(a)) / k)); }
  float flagEdge(float x, float lift) { vec3 n, p = sheet(x, LEN, lift, n), q = sheet(x, LEN * .5, lift, n); return min(p.y * FAR / (FAR - p.z), q.y * FAR / (FAR - q.z)); }
  `;
  const CLOTH_V = `#version 300 es
  precision highp float; layout(location=0) in vec2 a; uniform vec2 uR; uniform float uT, uLift, uGust; uniform vec3 uPtr; out vec2 vA; out vec3 vN; out float vW;` + HANG + `
  float wind(vec2 p, float x) {
    float t = uT, b = sin(p.y * 1.7 + t * .43) * .9 + sin(p.x * 1.1 - t * .31) * .7;
    float w = .034 * sin(p.x * 5.1 - p.y * 2.3 - t * 1.75 + b) + .015 * sin(p.x * 9.7 + p.y * 3.7 - t * 2.6 + b * 1.6 + 1.3) + .008 * sin(p.x * 3.1 + p.y * 13. + t * 1.3 + b * 2.);
    vec2 d = p - uPtr.xy; return w * (.62 + .5 * x) * uGust - uPtr.z * .085 * exp(-dot(d, d) * 16.);
  }
  vec3 at(vec2 a, float as) { vec3 n, s = sheet(a.x, a.y * LEN, uLift, n); float x = (a.x - .5) * as * OVER; s.x = x; return s + n * wind(vec2(x, (.5 - a.y) * LEN), a.x); }
  void main() {
    float as = uR.x / uR.y, e = .004; vec3 p = at(a, as), dx = at(a + vec2(e, 0.), as) - p, dy = at(a - vec2(0., e), as) - p; vN = cross(dx / length(dx), dy / length(dy)); vA = a; vW = wind(vec2((a.x - .5) * as * OVER, (.5 - a.y) * LEN), a.x);
    gl_Position = vec4(p.x * 2. / as * FAR, p.y * 2. * FAR, 0., FAR - p.z);
  }`;
  const CLOTH = TOP + `
  uniform sampler2D tF; uniform float uSeam, uGlow; in vec2 vA; in vec3 vN; in float vW;
  void main() {
    float as = uR.x / uR.y, px = 1. / uR.y; vec2 uv = vec2((vA.x - .5) * 1.16 + .5, .5 + (.5 - vA.y) * 1.24), q = vec2(uv.x * as, uv.y); vec4 ink = texture(tF, uv);
    float seam = uv.x - uSeam, sw = fwidth(uv.x) + 1e-5; vec3 dye = mix(vec3(.070, .385, .225), vec3(.800, .085, .045), smoothstep(-sw, sw, seam)); dye *= 1. - .16 * exp(-abs(seam) * as * 260.);
    vec2 l2 = vec2(textureSize(tF, 0)); float lod = max(0., log2(l2.y * fwidth(uv.y))) + 1.2; vec2 e = 2.2 * exp2(lod - 1.2) / l2; vec2 slope = vec2(textureLod(tF, uv - vec2(e.x, 0.), lod).a - textureLod(tF, uv + vec2(e.x, 0.), lod).a, textureLod(tF, uv - vec2(0., e.y), lod).a - textureLod(tF, uv + vec2(0., e.y), lod).a);
    float warp = texture(tN, q * vec2(46., 1.6)).b, weft = texture(tN, q * vec2(1.6, 46.)).b, sew = texture(tN, vec2(q.x * .82 + q.y * .57, q.y * .82 - q.x * .57) * vec2(2.4, 58.)).b, thread = mix((warp + weft - 1.) * .15, (sew - .5) * .17, ink.a);
    vec3 n = normalize(vN); float back = gl_FrontFacing ? 0. : 1.; if (back > .5) n = -n; n = normalize(n + vec3(-slope * .42 * (1. - back), 0.) + vec3((warp - .5) * .05, (weft - .5) * .05, 0.));
    vec3 col = dye * (1. - ink.a) + ink.rgb; if (back > .5) col = mix(col, dye, .35) * .62;
    vec2 g = vec2(q.x * .90 + q.y * .44, q.y * .90 - q.x * .44) * vec2(1.05, .30) + vec2(-uT * .035, uT * .010); float c0 = textureLod(tN, g, 2.5).r, c1 = textureLod(tN, g + vec2(.012, 0.), 2.5).r; n = normalize(n + vec3(.90, .44, 0.) * clamp((c0 - c1) * 2.6, -.34, .34));
    const vec3 S = vec3(-.470, .560, .682); float lit = dot(n, S), raw = max(.20 + 1.16 * max(lit, 0.) + vW * 3.0, .0), day = raw < .55 ? .37 + .18 * exp((raw - .55) / .18) : raw < .9 ? raw : .9 + .30 * (1. - exp(-(raw - .9) / .30)), gloss = pow(max(dot(n, normalize(S + vec3(0., 0., 1.))), 0.), 26.);
    col *= mix(day, .30 + .70 * day, ink.a) * (1. + thread); col += vec3(.085, .070, .060) * gloss * (1. - ink.a * .6); col += dye * .22 * pow(1. - clamp(n.z, 0., 1.), 2.);
    col.g += .035 * max(col.r - .80, 0.); float hem = (1. - vA.y) * 1.24; col *= 1. - .22 * exp(-pow((hem - .016) / .0016, 2.)) - .12 * smoothstep(.016, .010, hem);
    float low = clamp(dot(n, vec3(0., -.75, .5)), 0., 1.); col += uGlow * (dye + .10) * vec3(1.25, .52, .16) * (low * .55 + back * .75 + smoothstep(.5, 0., hem) * .5);
    float a = smoothstep(0., fwidth(vA.y) * 1.4, 1. - vA.y); o = vec4((col + grain()) * a, a);
  }`;
  const WALL = TOP + HANG + `
  uniform sampler2D tM, tH; uniform vec2 uN, uPan, uSun; uniform float uZoom, uBoil, uLift;
  vec4 h4(vec2 i) { vec4 v = fract(i.xyxy * vec4(.1031, .1030, .0973, .1099)); v += dot(v, v.wzxy + 33.33); return fract((v.xxyz + v.yzzw) * v.zywx); }
  void main() {
    vec2 p = (gl_FragCoord.xy - .5 * uR) / uR.y, as = vec2(uR.y / uR.x, 1.), q = p / uZoom + uPan, uv = q * as + .5, g = uv * uN, id = floor(g), f = g - id, m = f - .5, c = abs(m); vec4 r = h4(id + 3.7);
    float n1 = texture(tN, q * vec2(2.2, 5.) + r.xy * .3).g, n2 = texture(tN, q * 6.).b, sd = length(max(c - .46, 0.)) + min(max(c.x - .46, c.y - .46), 0.) - .04, d = -sd - .010 - (texture(tN, g * .13).r - .5) * .012, px = 1.5 * uN.y / uR.y / uZoom, tile = smoothstep(0., px, d);
    float l = max(0., log2(float(textureSize(tM, 0).y) / uR.y / uZoom)); vec2 mu = (id + clamp(m + vec2(-m.y, m.x) * (r.z - .5) * .014 + .5 + (r.xy - .5) * .017, .0, 1.)) / uN;
    vec3 ink = textureLod(tM, mu, l).rgb, wide = textureLod(tM, mu, l + 4.).rgb, k = vec3(.3, .55, .15); float pool = clamp(dot(wide - ink, k), 0., 1.), blue = clamp((ink.b - ink.r) * 1.7, 0., 1.);
    ink = mix(ink, vec3(1.), blue * (.26 * n1 + .12 * n2)) * (1. - pool * .26);
    vec3 col = vec3(.905, .905, .875) * (.945 + .07 * r.w) * mix(vec3(1.), vec3(.93, .97, 1.03), r.x * .6) * (.97 + .05 * n2) * ink;
    vec2 dir = c.x > c.y ? vec2(sign(m.x), 0.) : vec2(0., sign(m.y)), n = dir * smoothstep(.045, 0., d) * .38 + (r.yz - .5) * .07 + (vec2(texture(tN, q * 1.5 + r.xy).r, texture(tN, q * 1.5 + r.zw).g) - .5) * .11; col *= 1. + dot(n, vec2(-.53, .85)) * .5;
    float edge = flagEdge(p.x / uR.x * uR.y / OVER + .5, uLift), sun = 1. - .85 * smoothstep(edge - .34, edge - .02, p.y);
    vec3 day = mix(vec3(.34, .33, .36), vec3(1.05, 1.035, .995), sun); col *= day; vec2 h = (q - uSun + n * 1.5) * vec2(1.15, .9); col += exp(-dot(h, h) * 9.) * (.05 + .13 * sun);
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
  let blank, P, noise, muralT, tiles = [16, 9], flagT, seam = .34, heatT, videoT;
  const quad = gl.createVertexArray(), weave = gl.createVertexArray(), dots = gl.createVertexArray(), dotBuf = gl.createBuffer();
  try {
    blank = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    P = { noise: build(VS, NOISE), wall: build(VS, WALL), cloth: build(CLOTH_V, CLOTH), film: build(VS, FILM), shade: build(VS, SHADE), plate: build(VS, PLATE), spark: build(SVS, SFS) };
  } catch (e) { console.warn('The live fire could not start', e.message); root.classList.remove('gl'); return; }
  gl.bindVertexArray(quad); const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // the sheet's grid, listed from the top row down so the part that swings towards us is drawn last
  const GX = small ? 56 : 96, GY = small ? 72 : 80; { const v = new Float32Array((GX + 1) * (GY + 1) * 2), ix = new Uint16Array(GX * GY * 6); let i = 0, k = 0; for (let y = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) { v[i++] = x / GX; v[i++] = y / GY; } for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const p = y * (GX + 1) + x, q = p + GX + 1; ix.set([p, q, p + 1, p + 1, q, q + 1], k); k += 6; }
    gl.bindVertexArray(weave); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(quad); }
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
  /* ---------- the tiled wall behind the flag, and the logo laid out for this screen the way the restaurant lays it out ---------- */
  const art = {}, fetchArt = () => Promise.all(['padrao', 'nome', 'brasao'].map((n) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = `img/${n}.svg`; art[n] = im; }))), has = (n) => art[n] && art[n].naturalWidth;
  const sheetFor = (k) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(W * k); c.height = Math.round(H * k); x.scale(k, k); return [c, x]; };
  function mural() {
    const T = wide ? lim(H / 8.5, 70, 150) : lim(W / 6.5, 54, 100); tiles = [Math.max(4, Math.round(W / T)), Math.max(4, Math.round(H / T))]; const tw = W / tiles[0], th = H / tiles[1], [c, x] = sheetFor(Math.min(1920 / W, Math.min(devicePixelRatio || 1, 1.5))); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    if (has('padrao')) { const one = document.createElement('canvas'); one.width = Math.ceil(tw * c.width / W); one.height = Math.ceil(th * c.width / W); one.getContext('2d').drawImage(art.padrao, 0, 0, one.width, one.height); for (let i = 0; i < tiles[0]; i++) for (let k = 0; k < tiles[1]; k++) { x.save(); x.translate((i + .5) * tw, (k + .5) * th); if ((i + k) % 2) x.scale(-1, 1); x.drawImage(one, -tw / 2, -th / 2, tw + .4, th + .4); x.restore(); } }
    if (muralT) gl.deleteTexture(muralT); muralT = tex({ mip: true }); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); c.width = c.height = 1;
  }
  function logo() {
    // measured in the logo's own units: lettering 1124 x 823 at (154, 105), shield 271 across whose centre sits on the seam at 397
    const top = 46, low = H - $('[data-open-say]').offsetHeight - 116 - (wide ? 22 : 12), room = low - top, u = Math.min(room / 903, (W - (wide ? W * .08 : 22)) / 1124), spare = Math.max(0, room - 903 * u), d = Math.min(271 * u + spare * .62, wide ? 300 * u : 560 * u, ((W - 1124 * u) / 2 + 243 * u - 13) * 2), grow = d - 271 * u, y0 = top + Math.max(0, spare - grow) * .5 + grow, x0 = (W - 1124 * u) / 2, cx = x0 + (397 - 154) * u;
    const [c, x] = sheetFor(Math.min(3000 / W, 3000 / H, Math.min(devicePixelRatio || 1, 2) * 1.15)); seam = cx / W; root.style.setProperty('--seam', `${(seam * 100).toFixed(2)}%`);
    [[d, cx - d * .4892, y0 + 275 * u - d * 1.013], [1124 * u, x0, y0 + 80 * u]].forEach(([w, l, y], i) => { const im = $('[data-veil]').children[i]; if (im) im.style.cssText = `width:${w}px;left:${l}px;top:${y}px;opacity:1`; }); // the still logo on the loading cover sits exactly where the live one will be
    if (has('brasao')) x.drawImage(art.brasao, cx - d * .4892, y0 + 275 * u - d * 1.013, d, d * 962 / 950); if (has('nome')) x.drawImage(art.nome, x0, y0 + 80 * u, 1124 * u, 823 * u);
    if (flagT) gl.deleteTexture(flagT); flagT = tex({ mip: true }); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); c.width = c.height = 1;
  }
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function inkTex(c) { const t = tex({ mip: true }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); return t; }

  /* ---------- sizes ---------- */
  let W = 0, H = 0, as = 1, wide = true, F = 15, Q = 1, L = {}, HW = 0, HH = 0, heat, heatB;
  const base = () => Math.min(devicePixelRatio || 1, W * H > 2.4e6 ? 1 : small ? 1.75 : 1.5);
  function fitCanvas() { cv.width = Math.round(W * base() * Q); cv.height = Math.round(H * base() * Q); }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; W = w; H = h; as = W / H; wide = as > 1.05; fitCanvas();
    sayH = $('[data-film-say]').offsetHeight; mural(); logo();
    // plates and their names
    L = wide ? { at: [0, -.075], size: Math.min(.365, as * .30, (as * .5 - (W * .045 + 235) / H + .055) / 1.22), oval: 1.22, word: [0, .235], box: [as * .475, .185] } : (() => { const top = .5 - 40 / H, bh = lim(as * .20, .085, .13), low = -.5 + ($('.dishes li').offsetHeight + 14) / H, room = top - bh * 2 + .05 - low, r = Math.min(as * .5, room / 2); return { at: [0, low + room / 2], size: r, oval: Math.min(as * .56, room / 1.44) / r, word: [0, top - bh], box: [as * .475, bh] }; })();
    for (const d of DISH) if (d.word) { if (d.ink1) gl.deleteTexture(d.ink1); const tw = Math.min(2048, Math.round(W * Math.min(devicePixelRatio || 1, 1.5))), th = Math.round(tw * L.box[1] / L.box[0]); d.ink1 = inkTex(letter([d.word], tw, th, { x: 0, y: th * .02, w: tw, h: th * (d.key === 'chourico' ? .84 : .96) }, 0, .55, wide ? 1.5 : 2.3)); }
    HW = 80; HH = Math.max(24, Math.round(HW / as)); heat = new Float32Array(HW * HH); heatB = new Uint8Array(HW * HH); if (heatT) gl.deleteTexture(heatT); heatT = tex(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, HW, HH, 0, gl.RED, gl.UNSIGNED_BYTE, heatB); warm = 0; dirty = true;
  }

  /* ---------- the pointer presses into the flag, and warms the wall behind it once that is showing ---------- */
  const ptr = { x: 0, y: 0, px: 0, py: 0, push: 0, sx: 0, sy: 0, lean: 0 }; let warm = 0, dirty = true;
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

  /* ---------- plates: fetched once the opening is up, one at a time, so nothing stutters ---------- */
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
    const hole = part(s, HOLE[0], HOLE[1]), boil = part(s, BOIL[0], BOIL[1]); const lift = part(s, LIFT[0], LIFT[1]), shown = lift > .0005; roll(done < 0 && tries < 4); // it runs from the start, so nothing has to wake up when the hole opens
    if (done < 0) {
      stoke(dt); if (ign < 1) ign = Math.min(1, ign + dt / 1.9); ptr.lean += (Math.min(1, ptr.push * 1.4) - ptr.lean) * (1 - Math.exp(-dt * 4));
      if (shown) { use(P.wall, { uR: [cv.width, cv.height], uT: t, tN: noise, tM: muralT, tH: heatT, uN: tiles, uZoom: 1.012 + part(s, 0, HOLE[1]) * .34, uPan: [ptr.sx * .004, ptr.sy * .004], uSun: [ptr.sx * .9 - .32, ptr.sy * .9 + .22], uLift: lift, uBoil: boil }); tri(); }
      if (hole > 0) { if (fresh && film.readyState > 1) { gl.bindTexture(gl.TEXTURE_2D, videoT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, film); fresh = false; Fire.film = true; } const big = wide ? .44 : Math.min(as * .62, .40); use(P.film, { uR: [cv.width, cv.height], uT: t, tN: noise, tV: videoT, uHole: -.12 + hole * (big + .10), uBig: big * 1.13, uAt: [0, .055], uLive: 1, uIn: 1 - (1 - hole) * .22 }); tri(); }
      const f0 = HOLE[0] + (HOLE[1] - HOLE[0]) * .62; use(P.shade, { uR: [cv.width, cv.height], uT: t, tN: noise, uA: 0, uB: part(s, f0, f0 + .25), uTop: Math.min(.8, sayH / H) }); tri();
      if (lift < .999) { gl.bindVertexArray(weave); use(P.cloth, { uR: [cv.width, cv.height], uT: t, tN: noise, tF: flagT, uSeam: seam, uLift: lift, uGust: 1 + Math.sin(Math.PI * Math.min(1, lift * 1.1)) * 1.5 + (1 - part(ign, 0, 1)) * .8, uGlow: boil * 1.5 * part(lift, 0, .5), uPtr: [ptr.sx, ptr.sy, ptr.lean] }); gl.drawElements(gl.TRIANGLES, GX * GY * 6, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(quad); }
    } else plate(DISH[done], 1, t, now);
    if (now1) plate(now1, fr, t, now);
    const f = fr; fly(dt, t, now1 ? 95 * (small ? .5 : 1) : done < 0 ? shown && s > .1 ? boil * 14 + hole * 18 + (ptr.push > .2 ? 10 : 0) : 0 : 0, () => (now1 ? [(R() - .5) * as, f * 1.3 - .72 + R() * .12, 1.7] : ptr.push > .2 && R() < .6 ? [ptr.x + (R() - .5) * .08, ptr.y + (R() - .5) * .06, 1.3] : [(R() - .5) * as * .95, R() * .8 - .5, .9]));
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

  const go = async () => { try { await Promise.race([Promise.all([document.fonts.load(`200px ${FONT}`, 'CHOURIÇO'), fetchArt()]), wait(3500)]); } catch (e) { /* system letters will do */ }
    resize(); if (!W) return; for (const d of DISH) { s = d.at[0] + .2; draw(performance.now(), .001); } for (const v of [(HOLE[0] + HOLE[1]) / 2, .3]) { s = v; draw(performance.now(), .001); } s = 0; roll(false); sp.forEach((x) => { x.life = 0; }); gl.finish(); // every effect is drawn once before anyone sees it
    Fire.on = true; dispatchEvent(new Event('fire-on')); };
  go();
})();
