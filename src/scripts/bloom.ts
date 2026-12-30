// «Дотик кольору»: пастельна картина, на якій від дотику розтікається справжній колір.
// Чистий WebGL. Якщо він недоступний, лишається звичайна кольорова картина.
const MAX = 20;

const VERT = 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';

const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform vec2 res, crop, shift;
uniform vec3 drops[${MAX}]; // x, y (частки полотна), радіус
uniform float all;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * .5 + noise(p * 2.1 + 7.) * .27 + noise(p * 4.3 + 3.) * .15 + noise(p * 9.1) * .08; }

void main(){
  vec2 uv = vec2(v.x, 1. - v.y);
  float asp = res.x / res.y;
  vec2 q = vec2(uv.x * asp, uv.y);
  float n = fbm(q * 3.4) - .5;

  // m > 0 — фарба вже тут; край нерівний, як на мокрому папері
  float m = -1.;
  for (int i = 0; i < ${MAX}; i++) {
    float r = drops[i].z;
    if (r > .001) m = max(m, (r - distance(q, vec2(drops[i].x * asp, drops[i].y)) + n * (.1 + r * .75)) / (.05 + r * .3));
  }
  m = max(m, all * 5. - 2.5 + n * 2.5);
  float wet = smoothstep(0., .55, m);
  float rim = smoothstep(-.02, .1, m) * (1. - smoothstep(.1, .5, m)) * (1. - all);

  // біля краю фарба трохи «пливе»
  vec2 flow = vec2(noise(q * 7. + 2.), noise(q * 7. + 9.)) - .5;
  vec3 c = texture2D(tex, (uv + flow * .03 * rim) * crop + shift).rgb;

  float l = dot(c, vec3(.299, .587, .114));
  vec3 sand = mix(vec3(.74, .61, .49), vec3(.965, .92, .86), smoothstep(.12, .86, l));
  float paper = (noise(uv * res * .35) - .5) * .025;
  vec3 rich = mix(vec3(l), c, 1.18);
  gl_FragColor = vec4(mix(sand + paper, rich, wet) - rim * vec3(.07, .06, .045), 1.);
}`;

export function bloom(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const img = root.querySelector('img')!;
  const hero = root.closest<HTMLElement>('[data-hero]')!;
  const plain = () => root.classList.add('plain');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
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
  const uRes = u('res'), uCrop = u('crop'), uShift = u('shift'), uDrops = u('drops'), uAll = u('all');

  type Drop = { x: number; y: number; t: number; size: number };
  let drops: Drop[] = [];
  let all = 0, allTarget = 0, touched = 0, raf = 0, visible = true, last = 0;
  const data = new Float32Array(MAX * 3);

  const size = () => {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, r.width, r.height);
    // як object-fit: cover, з центром на великих квітах
    const ia = img.naturalWidth / img.naturalHeight, ca = r.width / r.height;
    const cx = Math.min(1, ca / ia), cy = Math.min(1, ia / ca);
    gl.uniform2f(uCrop, cx, cy);
    gl.uniform2f(uShift, (1 - cx) * 0.42, (1 - cy) * 0.6);
    wake();
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    all += (allTarget - all) * Math.min(1, dt * 2.2);
    data.fill(0);
    let busy = Math.abs(allTarget - all) > 0.002;
    drops.forEach((d, i) => {
      const age = Math.max(0, (now - d.t) / 1000);
      data.set([d.x, d.y, d.size * (1 - Math.exp(-age * 0.75))], i * 3);
      if (age < 7) busy = true;
    });
    gl.uniform3fv(uDrops, data); gl.uniform1f(uAll, all);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (busy && visible) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  const drop = (x: number, y: number, s: number, delay = 0) => {
    if (drops.length === MAX) drops.shift();
    drops.push({ x, y, t: performance.now() + delay, size: s });
    wake();
  };

  let px = -1, py = -1;
  const paint = (cx: number, cy: number, force = false) => {
    const r = canvas.getBoundingClientRect();
    const x = (cx - r.left) / r.width, y = (cy - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (!force && Math.hypot((x - px) * r.width, (y - py) * r.height) < 56) return;
    px = x; py = y;
    drop(x, y, 0.16 + Math.random() * 0.14);
    // після кількох дотиків колір заповнює все полотно й уже не зникає
    if (++touched === 1) root.classList.add('touched');
    if (touched >= 9) allTarget = 1;
  };

  const start = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); } catch { return plain(); }
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, val);
    size();
    root.classList.add('ready');
    drop(0.44, 0.52, 0.2, 900); // перша крапля сама показує, що тут відбувається

    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(canvas);
    hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') paint(e.clientX, e.clientY); });
    hero.addEventListener('pointerdown', (e) => paint(e.clientX, e.clientY, true));
    // passive: гортання сторінки працює, а палець водночас малює
    hero.addEventListener('touchmove', (e) => paint(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    addEventListener('scroll', () => { if (scrollY > innerHeight * 0.18) { allTarget = 1; wake(); } }, { passive: true });
    canvas.addEventListener('webglcontextlost', () => { root.classList.remove('ready'); plain(); });
  };
  img.decode().then(start, plain);
}
