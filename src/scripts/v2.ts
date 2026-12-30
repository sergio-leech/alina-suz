import Lenis from 'lenis';
import { bloom } from './bloom';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const open = $<HTMLButtonElement>('[data-open]');
const viewer = $<HTMLDialogElement>('[data-viewer]');
let lenis: Lenis | undefined;

if (document.documentElement.classList.contains('motion')) {
  bloom($('[data-bloom]'));
  lenis = new Lenis({ anchors: true, autoRaf: true });
}

open.addEventListener('click', () => { viewer.showModal(); lenis?.stop(); });
$('[data-close]').addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => lenis?.start());
