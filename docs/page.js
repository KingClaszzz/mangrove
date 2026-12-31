// Mangrove's page. Four small parts: the stack, the replay of a recording, the tabs of the faults, and the jump list.
// Everything on the page reads without this file; it only adds motion and the keyboard.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The stack: a layer rises while the pointer is on it. A risen layer has left the place where the pointer
  // found it, so a layer stays up while the pointer is on it or on the place it rose from; only then is the
  // layer under the pointer asked again. A press on a layer opens what its name links to. A finger has no
  // hover: its tap raises the layer, a second tap lets it down, and the name stays the link.
  document.querySelectorAll('[data-tower]').forEach((tower) => {
    const names = [...tower.querySelectorAll('.legend a')];
    let at = null, late = 0, mouse = true;
    const layerAt = (x, y) => document.elementFromPoint(x, y)?.closest('.box')?.dataset.l;
    const set = (layer) => {
      clearTimeout(late);
      if (layer) tower.dataset.on = layer;
      else late = setTimeout(() => { delete tower.dataset.on; }, 90);
    };
    const look = () => {
      if (!at) return set(null);
      const on = tower.dataset.on;
      const rise = on ? parseFloat(getComputedStyle(tower).fontSize) * 1.5 * 0.866 : 0;
      const here = layerAt(at.x, at.y);
      set(on && (here === on || layerAt(at.x, at.y - rise) === on) ? on : here);
    };
    tower.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { at = { x: e.clientX, y: e.clientY }; look(); } });
    tower.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { at = null; look(); } });
    tower.addEventListener('pointerdown', (e) => { mouse = e.pointerType === 'mouse'; });
    tower.addEventListener('click', (e) => {
      const layer = e.target.closest('.box')?.dataset.l;
      if (!layer) return;
      if (mouse) return names[layer - 1].click();
      clearTimeout(late);
      if (tower.dataset.on === layer) delete tower.dataset.on; else tower.dataset.on = layer;
    });
  });

  // The replay: each line of the pane carries the second at which it was printed (data-t). The lines
  // show at those seconds, eight times faster, and the head on the ruler stands at the same second.
  document.querySelectorAll('[data-run]').forEach((run) => {
    const lines = [...run.querySelectorAll('.ln[data-t]')];
    const ruler = run.querySelector('.ruler');
    const total = Number(ruler.dataset.total);
    const speed = 8;
    const button = document.querySelector(`[data-run-toggle][aria-controls="${run.id || run.dataset.slot}"]`);
    const state = { at: 0, last: 0, frame: 0, seen: false, held: still.matches, done: still.matches };

    const show = () => {
      for (const line of lines) line.classList.toggle('is-in', Number(line.dataset.t) <= state.at);
      ruler.style.setProperty('--p', Math.min(1, state.at / total).toFixed(4));
    };
    const label = () => { if (button) button.textContent = state.done ? 'Play it again' : state.held ? 'Play' : 'Pause'; };
    const running = () => state.seen && !state.held && !state.done;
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
      if (running() && !state.frame) { begin(); state.last = performance.now(); state.frame = requestAnimationFrame(step); }
    };

    // Until the pane comes near the window all of its lines show, so a page that is printed or captured whole has the log.
    let begun = state.done;
    const begin = () => { if (begun) return; begun = true; run.classList.add('is-playing'); show(); };
    if (button) button.addEventListener('click', () => {
      if (state.done) { state.done = false; state.held = false; state.at = 0; run.classList.add('is-playing'); show(); }
      else state.held = !state.held;
      sync();
    });
    new IntersectionObserver(([entry]) => { if (entry.isIntersecting) begin(); }).observe(run);
    // It starts when its top has come a quarter of the way up the window, however tall the pane is.
    new IntersectionObserver(([entry]) => { state.seen = entry.isIntersecting; sync(); }, { rootMargin: '0px 0px -25% 0px' }).observe(run);
    label();
  });

  // Copy keys: the text that is copied is the text that is shown. A key with data-copy-from copies the commands
  // of that pane, which are its lines that begin with "$". The key keeps its width while its label is another.
  document.querySelectorAll('[data-copy], [data-copy-from]').forEach((key) => {
    const was = key.textContent;
    const text = () => {
      if (!key.dataset.copyFrom) return key.dataset.copy;
      const pane = document.querySelector(`[data-slot="${key.dataset.copyFrom}"]`);
      return [...pane.querySelectorAll('.ln--cmd .tx')].map((line) => line.textContent.replace(/^\$ /, '')).join('\n');
    };
    let back = 0;
    key.addEventListener('click', async () => {
      clearTimeout(back);
      key.style.minWidth = key.getBoundingClientRect().width + 'px';
      try { await navigator.clipboard.writeText(text()); key.textContent = 'Copied'; }
      catch { key.textContent = 'Failed'; }
      back = setTimeout(() => { key.textContent = was; key.style.minWidth = ''; }, 1600);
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
