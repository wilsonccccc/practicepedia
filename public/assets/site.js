/* Page behaviour and the remembered light/dark theme. */
const $ = (id) => document.getElementById(id);

function applyTheme(theme) {
  const dark = theme !== 'light';
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  const btn = $('theme');
  if (btn) btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
}

function init() {
  const saved = localStorage.getItem('pp-theme');
  applyTheme(saved === 'light' || saved === 'dark' ? saved : (document.documentElement.classList.contains('light') ? 'light' : 'dark'));
  const signin = document.querySelector('nav .signin, header .signin');
  const menu = document.querySelector('.account-menu');
  if (localStorage.getItem('pp_access_token') && signin && menu) {
    signin.hidden = true;
    menu.hidden = false;
  }
  document.querySelectorAll('.sign-out').forEach((b) => b.addEventListener('click', () => {
    localStorage.removeItem('pp_access_token');
    location.href = '/';
  }));
  document.querySelectorAll('form[role="search"]').forEach((form) => {
    const input = form.querySelector('input[type="search"]');
    const box = form.querySelector('.suggest');
    if (!input || !box) return;
    let items = [];
    let active = -1;
    const close = () => { box.hidden = true; box.innerHTML = ''; items = []; active = -1; };
    const paint = () => {
      box.hidden = items.length === 0;
      box.innerHTML = items.map((item, i) => `<a href="/wiki/${item.slug}" class="${i === active ? 'on' : ''}">${item.title}</a>`).join('')
        + (items.length ? '<p class="suggest-hint">Arrow keys move. Enter opens. Escape closes.</p>' : '');
    };
    input.addEventListener('input', async () => {
      const q = input.value.trim();
      if (q.length < 2) return close();
      const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => ({ suggestions: [] }));
      items = data.suggestions || [];
      active = -1;
      paint();
    });
    input.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        paint();
      }
      if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        location.href = `/wiki/${items[active].slug}`;
      }
    });
  });
  const btn = $('theme');
  if (btn) btn.addEventListener('click', () => {
    const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    localStorage.setItem('pp-theme', next);
    applyTheme(next);
  });

  document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
    const t = $(b.dataset.copy).textContent;
    try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; }
    catch (e) {
      const r = document.createRange();
      r.selectNodeContents($(b.dataset.copy));
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      b.textContent = 'Selected';
    }
    setTimeout(() => { b.textContent = 'Copy'; }, 1600);
  }));

  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  const layer = $('connect-layer');
  const openConnect = () => { if (layer) layer.hidden = false; };
  const closeConnect = () => { if (layer) layer.hidden = true; };
  document.querySelectorAll('.connect-open').forEach((b) => b.addEventListener('click', openConnect));
  if (layer && (new URLSearchParams(location.search).get('connect') === '1' || location.hash === '#connect')) openConnect();
  document.querySelector('.connect-close')?.addEventListener('click', closeConnect);
  layer?.addEventListener('click', (e) => { if (e.target === layer) closeConnect(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeConnect(); });
  document.querySelectorAll('.connect-tabs button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.connect-tabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.connect-pane').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.tab; });
  }));
  $('connect-copy')?.addEventListener('click', async () => {
    const field = $('connect-url');
    try { await navigator.clipboard.writeText(field.value); $('connect-copy').textContent = 'Copied'; }
    catch { field.select(); $('connect-copy').textContent = 'Selected'; }
    setTimeout(() => { $('connect-copy').textContent = 'Copy'; }, 1600);
  });
}
