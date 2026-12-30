// Mangrove's page. Three small parts: the replay of a recording, the tabs of the faults, and the jump list.
// Everything on the page reads without this file; it only adds motion and the keyboard.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The replay: each line of the pane carries the second at which it was printed (data-t). The lines
  // show at those seconds, eight times faster, and the head on the ruler stands at the same second.
  document.querySelectorAll('[data-run]').forEach((run) => {
    const lines = [...run.querySelectorAll('.ln[data-t]')];
    const ruler = run.querySelector('.ruler');
    const total = Number(ruler.dataset.total);
    const speed = 8;
    const button = document.querySelector(`[data-run-toggle][aria-controls="${run.id || run.dataset.slot}"]`);
    const state = { at: 0, last: 0, frame: 0, seen: false, hover: false, held: still.matches, done: still.matches };

    const show = () => {
      for (const line of lines) line.classList.toggle('is-in', Number(line.dataset.t) <= state.at);
      ruler.style.setProperty('--p', Math.min(1, state.at / total).toFixed(4));
    };
    const label = () => { if (button) button.textContent = state.done ? 'Play it again' : state.held ? 'Play' : 'Pause'; };
    const running = () => state.seen && !state.hover && !state.held && !state.done;
    const step = (now) => {
      state.frame = 0;
      if (!running()) return;
      state.at += ((now - state.last) / 1000) * speed;
      state.last = now;
      if (state.at >= total) { state.at = total; state.done = true; run.classList.remove('is-playing'); }
      show(); label();
      if (!state.done) state.frame = requestAnimationFrame(step);
    };
    const sync = () => {
      label();
      if (running() && !state.frame) { state.last = performance.now(); state.frame = requestAnimationFrame(step); }
    };

    if (!state.done) { run.classList.add('is-playing'); show(); }
    if (button) button.addEventListener('click', () => {
      if (state.done) { state.done = false; state.held = false; state.at = 0; run.classList.add('is-playing'); show(); }
      else state.held = !state.held;
      sync();
    });
    run.addEventListener('pointerenter', () => { state.hover = true; sync(); });
    run.addEventListener('pointerleave', () => { state.hover = false; sync(); });
    new IntersectionObserver(([entry]) => { state.seen = entry.isIntersecting; sync(); }, { threshold: 0.4 }).observe(run);
    label();
  });

  // Copy keys: the text that is copied is the text that is shown.
  document.querySelectorAll('[data-copy]').forEach((key) => {
    const was = key.textContent;
    key.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(key.dataset.copy); key.textContent = 'Copied'; }
      catch { key.textContent = 'Select and copy it'; }
      setTimeout(() => { key.textContent = was; }, 1600);
    });
  });

  // The faults: tabs that move with the arrow keys. Without this script every panel shows, in order.
  document.querySelectorAll('[data-switch]').forEach((box) => {
    const tabs = [...box.querySelectorAll('[role="tab"]')];
    const pick = (tab, focus) => {
      for (const t of tabs) {
        const on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      }
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => pick(tab, false));
      tab.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        pick(tabs[(to + tabs.length) % tabs.length], true);
      });
    });
    pick(tabs[0], false);

    const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
    const wide = matchMedia('(min-width: 60.01rem)');
    const level = () => {
      box.style.removeProperty('--panel-h');
      if (!wide.matches) return;
      let tall = 0;
      for (const panel of panels) { const off = panel.hidden; panel.hidden = false; tall = Math.max(tall, panel.offsetHeight); panel.hidden = off; }
      box.style.setProperty('--panel-h', tall + 'px');
    };
    let waiting = 0;
    addEventListener('resize', () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(level); });
    document.fonts.ready.then(level);
    level();
  });

  // The jump list. The pill in the bar is a link to the index at the foot of the page; here it opens a list instead.
  const palette = document.getElementById('palette');
  const pill = document.querySelector('[data-jump]');
  if (palette && pill && palette.showModal) {
    const field = palette.querySelector('input');
    const links = [...palette.querySelectorAll('a')];
    const shown = () => links.filter((a) => !a.parentElement.hidden);
    const open = () => { if (palette.open) return; field.value = ''; links.forEach((a) => { a.parentElement.hidden = false; }); palette.showModal(); };
    pill.addEventListener('click', (e) => { e.preventDefault(); open(); });
    document.addEventListener('keydown', (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); open(); }
    });
    field.addEventListener('input', () => {
      const q = field.value.trim().toLowerCase();
      links.forEach((a) => { a.parentElement.hidden = !a.textContent.toLowerCase().includes(q); });
    });
    palette.addEventListener('keydown', (e) => {
      const list = shown();
      const i = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); (list[i + 1] || list[0])?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (i <= 0 ? field : list[i - 1]).focus(); }
      else if (e.key === 'Enter' && document.activeElement === field && list[0]) { e.preventDefault(); list[0].click(); }
    });
    palette.addEventListener('click', (e) => { if (e.target === palette || e.target.closest('a')) palette.close(); });
  }
})();
