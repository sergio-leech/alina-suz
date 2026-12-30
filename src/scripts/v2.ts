import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const open = $<HTMLButtonElement>('[data-open]');
const viewer = $<HTMLDialogElement>('[data-viewer]');
let lenis: Lenis | undefined;

if (document.documentElement.classList.contains('motion')) {
  gsap.registerPlugin(ScrollTrigger);

  // Сонце зсувається, поки людина гортає перший екран.
  gsap.to('[data-light]', { xPercent: 9, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: 0.6 } });

  // Жалюзі: спершу щілини, потім планки одна за одною розвертаються.
  gsap.timeline({ scrollTrigger: { trigger: '[data-window]', start: 'top top', end: 'bottom bottom', scrub: 0.5 } })
    .fromTo('[data-slat]', { scaleY: 0.86 }, { scaleY: 0, duration: 0.6, ease: 'power1.inOut', stagger: { amount: 0.2 } }, 0)
    .to({}, { duration: 0.2 }); // пауза: картину видно цілою

  lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

open.addEventListener('click', () => { viewer.showModal(); lenis?.stop(); });
$('[data-close]').addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => lenis?.start());
