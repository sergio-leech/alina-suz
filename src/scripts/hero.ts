import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

declare global { interface Window { heroPose(): { x: number; y: number; scale: number } } }

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const open = $<HTMLButtonElement>('[data-open]');
const viewer = $<HTMLDialogElement>('[data-viewer]');
const zoom = $<HTMLButtonElement>('[data-zoom]');
const pan = $('[data-pan]');
let lenis: Lenis | undefined;

if (document.documentElement.classList.contains('motion')) {
  gsap.registerPlugin(ScrollTrigger);
  const work = $('[data-work]');
  work.style.transform = '';

  // Поки картина на весь екран, випадковий дотик не має її відкривати.
  const setReady = (ready: boolean) => { open.style.pointerEvents = ready ? '' : 'none'; };
  setReady(false);

  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: '[data-hero]', start: 'top top', end: 'bottom bottom', scrub: 0.4, invalidateOnRefresh: true,
      onUpdate: (st) => setReady(st.progress > 0.8),
    },
  })
    .fromTo(work,
      { x: () => window.heroPose().x, y: () => window.heroPose().y, scale: () => window.heroPose().scale },
      { x: 0, y: 0, scale: 1, duration: 0.85, ease: 'power2.out', force3D: false }, 0)
    .to('[data-veil]', { opacity: 0, duration: 0.45 }, 0.35)
    .to({}, { duration: 0.15 }); // коротка пауза: картина вже висить на стіні

  lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

const setZoom = (on: boolean) => {
  zoom.setAttribute('aria-pressed', String(on));
  zoom.setAttribute('aria-label', on ? 'Зменшити картину' : 'Наблизити картину');
};
const show = () => { setZoom(false); viewer.showModal(); lenis?.stop(); };
open.addEventListener('click', show);
const more = $<HTMLButtonElement>('[data-open-painting]');
more.hidden = false; // без JS кнопка не працює, тому її не видно
more.addEventListener('click', show);
$('[data-close]').addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => lenis?.start());
pan.setAttribute('data-lenis-prevent', '');
zoom.addEventListener('click', (e) => {
  const r = zoom.getBoundingClientRect();
  const fx = e.detail ? (e.clientX - r.left) / r.width : 0.5;
  const fy = e.detail ? (e.clientY - r.top) / r.height : 0.5;
  const on = zoom.getAttribute('aria-pressed') !== 'true';
  setZoom(on);
  if (on) pan.scrollTo(fx * pan.scrollWidth - innerWidth / 2, fy * pan.scrollHeight - innerHeight / 2);
});
