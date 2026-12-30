// «Дотик кольору»: акварель, що розтікається по паперу. Чистий WebGL.
// Два режими для елемента з data-bloom:
//   image — пастельне зображення, під фарбою проступає його справжній колір;
//   wash  — прозоре полотно, на яке лягають плями кольорів із data-colors.
// Звідки починає текти фарба, задають елементи з data-seed="колір:розмір:затримка"
// (розмір «flood» заливає весь розділ). Без WebGL лишається звичайна сторінка.
const MAX = 20;

const VERT = 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';

const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform vec2 res, crop, shift;
uniform vec4 drops[${MAX}]; // x, y (частки полотна), радіус, номер кольору
uniform float all, unit, wash;
uniform vec3 colA, colB;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * .5 + noise(p * 2.1 + 7.) * .27 + noise(p * 4.3 + 3.) * .15 + noise(p * 9.1) * .08; }
float rimOf(float m){ return smoothstep(-.02, .1, m) * (1. - smoothstep(.1, .5, m)); }

void main(){
  vec2 uv = vec2(v.x, 1. - v.y);
  vec2 k = res / unit, q = uv * k;
  float n = fbm(q * 3.4) - .5;

  // m > 0 — фарба вже тут; край нерівний, як на мокрому папері
  float a = -1., b = -1.;
  for (int i = 0; i < ${MAX}; i++) {
    float r = drops[i].z;
    if (r > .001) {
      float s = min(r, .6);
      float m = (r - distance(q, drops[i].xy * k) + n * (.1 + s * .75)) / (.05 + s * .3);
      if (drops[i].w < .5) a = max(a, m); else b = max(b, m);
    }
  }

  if (wash > .5) {
    // угорі й унизу розділу фарба не доходить до межі, а закінчується мокрим краєм
    float e = min(uv.y, 1. - uv.y) * res.y / 70. - .75 + n * 2.6;
    a = min(a, e); b = min(b, e);
    float grain = fbm(q * 1.7 + 11.) - .5;
    float wa = smoothstep(0., .5, a), wb = smoothstep(0., .5, b);
    vec3 c = mix(colA, colB, wa > 0. ? wb : 1.) - grain * .07;
    float rim = max(rimOf(a) * (1. - wb), rimOf(b));
    float alpha = clamp(max(wa, wb), 0., 1.);
    c -= rim * .06;
    gl_FragColor = vec4(c * alpha, alpha);
    return;
  }

  float m = max(max(a, b), all * 5. - 2.5 + n * 2.5);
  float wet = smoothstep(0., .55, m);
  float rim = rimOf(m) * (1. - all);
  vec2 flow = vec2(noise(q * 7. + 2.), noise(q * 7. + 9.)) - .5; // біля краю фарба «пливе»
  vec3 c = texture2D(tex, (uv + flow * .03 * rim) * crop + shift).rgb;
  float l = dot(c, vec3(.299, .587, .114));
  vec3 sand = mix(vec3(.74, .61, .49), vec3(.965, .92, .86), smoothstep(.12, .86, l));
  float paper = (noise(uv * res * .35) - .5) * .025;
  gl_FragColor = vec4(mix(sand + paper, mix(vec3(l), c, 1.0 + .18 * colA.r), wet) - rim * vec3(.07, .06, .045), 1.);
}`;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
type Drop = { x: number; y: number; t: number; size: number; kind: number; dry: boolean };

function bloom(root: HTMLElement) {
  const wash = root.dataset.bloom === 'wash';
  const hero = root.hasAttribute('data-first');
  const area = root.closest<HTMLElement>('section')!;
  const canvas = root.querySelector('canvas')!;
  const img = root.querySelector('img');
  const plain = () => { root.classList.remove('ready'); root.classList.add('plain'); };
  const gl = canvas.getContext('webgl', { alpha: wash, antialias: false, powerPreference: 'low-power' });
  if (!gl) return plain();

  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return plain();
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u('res'), uCrop = u('crop'), uShift = u('shift'), uDrops = u('drops'), uAll = u('all'), uUnit = u('unit');

  const colors = (root.dataset.colors ?? '#ffffff,#ffffff').split(',').map(rgb);
  gl.uniform1f(u('wash'), wash ? 1 : 0);
  // для портрета (не першого екрана) кольори не підсилюємо: шкіра має лишитися природною
  gl.uniform3f(u('colA'), ...(wash || hero ? colors[0] : [0, 0, 0] as [number, number, number]));
  gl.uniform3f(u('colB'), ...(colors[1] ?? colors[0]));

  const seeds: Drop[] = [];
  const drops: Drop[] = [];
  let all = 0, allTarget = 0, touched = 0, raf = 0, visible = false, last = 0, w = 1, h = 1, unit = 1;
  const data = new Float32Array(MAX * 4);

  const size = () => {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, wash ? 1 : 1.5);
    w = Math.max(1, r.width); h = Math.max(1, r.height); unit = wash ? 420 : h;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, w, h); gl.uniform1f(uUnit, unit);
    if (img) {
      // як object-fit: cover
      const [fx, fy] = (root.dataset.focus ?? '0.5,0.5').split(',').map(Number);
      const ia = img.naturalWidth / img.naturalHeight, ca = w / h;
      const cx = Math.min(1, ca / ia), cy = Math.min(1, ia / ca);
      gl.uniform2f(uCrop, cx, cy); gl.uniform2f(uShift, (1 - cx) * fx, (1 - cy) * fy);
    }
    draw(performance.now());
    wake();
  };

  const draw = (now: number) => {
    data.fill(0);
    let busy = false;
    [...seeds, ...drops].slice(0, MAX).forEach((d, i) => {
      const age = Math.max(0, (now - d.t) / 1000);
      let r = d.size * (1 - Math.exp(-age * 0.75));
      if (d.dry && age > 5) r *= Math.max(0, 1 - (age - 5) / 4); // пляма повільно висихає
      data.set([d.x, d.y, r, d.kind], i * 4);
      if (age < (d.dry ? 9.2 : 8)) busy = true;
    });
    gl.uniform4fv(uDrops, data); gl.uniform1f(uAll, all);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return busy;
  };
  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    all += (allTarget - all) * Math.min(1, dt * 2.2);
    if (wash) while (drops.length && now - drops[0].t > 9500) drops.shift();
    const busy = draw(now) || Math.abs(allTarget - all) > 0.002;
    if (busy && visible) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  let px = -999, py = -999;
  const paint = (cx: number, cy: number, force = false) => {
    const r = canvas.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
    if (x < 0 || x > w || y < 0 || y > h) return;
    if (!force && Math.hypot(x - px, y - py) < (wash ? 90 : 56)) return;
    px = x; py = y;
    if (seeds.length + drops.length >= MAX) drops.shift();
    drops.push({ x: x / w, y: y / h, t: performance.now(), size: 0.16 + Math.random() * 0.14, kind: wash ? 1 : 0, dry: wash });
    if (++touched === 1) root.classList.add('touched');
    if (!wash && touched >= 9) allTarget = 1; // далі колір заповнює все й не зникає
    wake();
  };

  // Фарба починає текти, коли розділ видно
  let sown = false;
  const sow = () => {
    if (sown) return;
    sown = true;
    const r = canvas.getBoundingClientRect(), now = performance.now();
    area.querySelectorAll<HTMLElement>('[data-seed]').forEach((el) => {
      const [kind, s, delay] = el.dataset.seed!.split(':'), b = el.getBoundingClientRect();
      const flood = s === 'flood';
      seeds.push({
        x: (b.left + b.width / 2 - r.left) / w, y: (b.top + b.height / 2 - r.top) / h, t: now + Number(delay || 0) * 1000,
        size: flood ? (Math.hypot(w, h) / unit) * 1.1 : Number(s), kind: Number(kind), dry: false,
      });
    });
    if (!wash && !hero) setTimeout(() => { allTarget = 1; wake(); }, 3000);
    wake();
  };

  const start = () => {
    if (img) {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); } catch { return plain(); }
      for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, val);
    }
    size();
    root.classList.add('ready');
    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(canvas);
    // «видно» = верх полотна піднявся вище за 70% екрана
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { sow(); io.disconnect(); } }, { rootMargin: '0px 0px -30% 0px' }).observe(canvas);

    area.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') paint(e.clientX, e.clientY); });
    area.addEventListener('pointerdown', (e) => paint(e.clientX, e.clientY, true));
    // passive: гортання сторінки працює, а палець водночас малює
    area.addEventListener('touchmove', (e) => paint(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    if (hero) addEventListener('scroll', () => { if (scrollY > innerHeight * 0.18) { allTarget = 1; wake(); } }, { passive: true });
    canvas.addEventListener('webglcontextlost', plain);
  };
  if (img) img.decode().then(start, plain); else start();
}

export function bloomAll() {
  // Полотна створюємо лише тоді, коли до них догортали: так легше телефону
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    bloom(e.target as HTMLElement);
  }), { rootMargin: '400px 0px' });
  document.querySelectorAll('[data-bloom]').forEach((el) => io.observe(el));
}
