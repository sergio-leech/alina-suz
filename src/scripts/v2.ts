import Lenis from 'lenis';
import { bloomAll } from './bloom';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const open = $<HTMLButtonElement>('[data-open]');
const viewer = $<HTMLDialogElement>('[data-viewer]');
let lenis: Lenis | undefined;

if (document.documentElement.classList.contains('motion')) {
  bloomAll();
  lenis = new Lenis({ anchors: true, autoRaf: true });
}

// Відповідь зафарбовується від пальця; з клавіатури — від значка праворуч
document.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => d.querySelector('summary')!.addEventListener('click', (e) => {
  if (!e.detail) return;
  const r = d.getBoundingClientRect();
  d.style.setProperty('--x', `${e.clientX - r.left}px`);
  d.style.setProperty('--y', `${e.clientY - r.top}px`);
}));

open.addEventListener('click', () => { viewer.showModal(); lenis?.stop(); });
$('[data-close]').addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => lenis?.start());
