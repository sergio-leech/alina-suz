// Дрібні ефекти. Без JS і з reduced-motion сторінка повністю видима й без них.
if (document.documentElement.classList.contains('motion')) {
  // Золота дуга промальовується, а смуга світла один раз проходить портретом.
  const once = (el: Element | null, threshold: number) => {
    if (!el) return;
    el.classList.add('wait');
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      el.classList.add('draw');
      io.disconnect();
    }, { threshold });
    io.observe(el);
  };
  once(document.querySelector('[data-arc]'), 0.3);
  once(document.querySelector('[data-light]'), 0.4);

  // Кнопка запису заповнюється кольором від місця дотику.
  document.querySelectorAll<HTMLElement>('[data-fill]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--x', `${e.clientX - r.left}px`);
      b.style.setProperty('--y', `${e.clientY - r.top}px`);
      b.classList.remove('filling');
      void b.offsetWidth;
      b.classList.add('filling');
    });
    b.addEventListener('animationend', () => b.classList.remove('filling'));
  });
}
