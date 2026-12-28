// Encyclopedia shelf, sign-in, and signed-in writes. Reading does not need this file.
(function () {
  const TOKEN = 'pp_access_token';

  function token() { return localStorage.getItem(TOKEN) || ''; }

  async function authConfig() {
    if (window.PP_AUTH) return window.PP_AUTH;
    const res = await fetch('/api/auth-config');
    window.PP_AUTH = await res.json();
    return window.PP_AUTH;
  }

  function saveSessionFromHash() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const access = hash.get('access_token');
    if (access) {
      localStorage.setItem(TOKEN, access);
      const next = window.PP_NEXT || sessionStorage.getItem('pp_next') || '';
      sessionStorage.removeItem('pp_next');
      if (next.startsWith('/')) { location.replace(next); return; }
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (window.PP_NEXT) sessionStorage.setItem('pp_next', window.PP_NEXT);
  }

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: token() ? `Bearer ${token()}` : '' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function featured() {
    const list = document.getElementById('feat-list');
    const book = document.getElementById('hero-book');
    if (!list || !book) return;
    const show = (btn) => {
      list.querySelectorAll('.feat-row').forEach((row) => row.classList.toggle('on', row === btn));
      book.href = `/wiki/${btn.dataset.slug}`;
      book.setAttribute('aria-label', btn.dataset.title);
      book.querySelector('b').textContent = btn.dataset.title;
      book.querySelector('small').textContent = btn.dataset.cite;
      const title = document.getElementById('feature-title');
      const excerpt = document.getElementById('feature-excerpt');
      const read = document.getElementById('feature-read');
      if (title) { title.textContent = btn.dataset.title; title.href = book.href; }
      if (excerpt) excerpt.textContent = btn.dataset.excerpt;
      if (read) read.href = book.href;
    };
    list.querySelectorAll('.feat-row').forEach((btn) => {
      btn.addEventListener('mouseenter', () => show(btn));
      btn.addEventListener('focus', () => show(btn));
      btn.addEventListener('click', () => { location.href = `/wiki/${btn.dataset.slug}`; });
    });
  }

  function spy() {
    const links = [...document.querySelectorAll('.toc a')];
    if (!links.length) return;
    const mark = () => {
      let current = links[0];
      for (const link of links) {
        const target = document.getElementById(link.getAttribute('href').slice(1));
        if (target && target.getBoundingClientRect().top < 120) current = link;
      }
      links.forEach((link) => link.classList.toggle('on', link === current));
    };
    document.addEventListener('scroll', mark, { passive: true });
    mark();
  }

  function shelf() {
    const root = document.getElementById('shelf');
    document.querySelector('.shelf-prev')?.addEventListener('click', () => root?.scrollBy({ left: -280, behavior: 'smooth' }));
    document.querySelector('.shelf-next')?.addEventListener('click', () => root?.scrollBy({ left: 280, behavior: 'smooth' }));
    const present = document.getElementById('present');
    if (!root) return;
    if (!present) {
      root.querySelectorAll('.book').forEach((b) => b.addEventListener('click', () => { location.href = `/wiki/${b.dataset.slug}`; }));
      return;
    }
    const books = [...root.querySelectorAll('.book')];
    let selected = -1;
    function show(i) {
      books.forEach((b, n) => b.classList.toggle('on', n === i));
      selected = i;
      if (i < 0) { present.hidden = true; present.innerHTML = ''; return; }
      const b = books[i];
      present.hidden = false;
      present.innerHTML = `<p class="kicker">Selected</p><h3>${b.dataset.title}</h3><p>${b.dataset.cite}</p><p>${b.dataset.excerpt}</p><p>${b.dataset.reads}</p><p>Select again to open the article.</p>`;
      b.focus();
    }
    books.forEach((b, i) => b.addEventListener('click', () => {
      if (selected === i) location.href = `/wiki/${b.dataset.slug}`;
      else show(i);
    }));
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { show(-1); root.focus(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = selected < 0 ? 0 : (selected + (e.key === 'ArrowRight' ? 1 : -1) + books.length) % books.length;
        show(next);
      }
      if (e.key === 'Enter' && selected >= 0) location.href = `/wiki/${books[selected].dataset.slug}`;
    });
  }

  async function login() {
    const form = document.getElementById('login-form');
    if (!form) return;
    const note = document.getElementById('login-note');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cfg = await authConfig();
      const email = document.getElementById('login-email').value;
      const res = await fetch(`${cfg.url}/auth/v1/otp`, {
        method: 'POST',
        headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, create_user: true, options: { email_redirect_to: `${location.origin}/login` } }),
      });
      note.textContent = res.ok ? 'Check your email for the sign-in link.' : 'Could not send the link. Try again.';
    });
    const google = document.getElementById('google-login');
    if (google) google.addEventListener('click', async () => {
      const cfg = await authConfig();
      location.href = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin + '/login')}`;
    });
  }

  function writes() {
    document.querySelectorAll('a[href="#edit-form"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        if (token()) return;
        e.preventDefault();
        location.href = `/login?next=${encodeURIComponent(location.pathname + '#edit-form')}`;
      });
    });
    const edit = document.getElementById('edit-form');
    if (edit) edit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = document.getElementById('edit-note');
      if (!token()) { location.href = `/login?next=${encodeURIComponent(location.pathname)}`; return; }
      const got = await api('/api/edits', { slug: edit.dataset.slug, body: document.getElementById('edit-body').value });
      note.textContent = got.ok ? 'Proposal saved as pending. It is not public until PracticePedia approves it.' : (got.data.error || 'Could not save.');
    });
    const req = document.getElementById('topic-request');
    if (req) req.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = document.getElementById('request-note');
      if (!token()) { note.innerHTML = 'Sign in to request a topic. <a href="/login">Sign in</a>'; return; }
      const got = await api('/api/requests', { topic: document.getElementById('topic').value });
      note.textContent = got.ok ? 'Request saved. It is checked against the sources before any article is published.' : (got.data.error || 'Could not save.');
    });
    document.getElementById('copy-link')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(location.href.split('#')[0]); }
      catch { /* clipboard can be blocked; the address bar still has the link */ }
    });
    const save = document.getElementById('save-article');
    if (save) save.addEventListener('click', async () => {
      if (!token()) { location.href = '/login'; return; }
      const got = await api('/api/saved', { slug: save.dataset.slug });
      save.textContent = got.ok ? 'Saved' : 'Could not save';
    });
  }

  async function account() {
    const body = document.getElementById('account-body');
    if (!body) return;
    const note = document.getElementById('account-note');
    const out = document.getElementById('sign-out');
    if (!token()) return;
    const got = await api('/api/account');
    if (!got.ok) { note.textContent = 'Sign in to see your account.'; return; }
    note.textContent = got.data.email || 'Signed in';
    out.hidden = false;
    out.addEventListener('click', () => { localStorage.removeItem(TOKEN); location.href = '/'; });
    const items = (rows, line) => rows.length ? `<ul>${rows.map(line).join('')}</ul>` : '<p>None yet.</p>';
    body.innerHTML = `<h2>Saved</h2>${items(got.data.saved, (r) => `<li><a href="/wiki/${r.article_slug}">${r.article_slug}</a></li>`)}
      <h2>Edit proposals</h2>${items(got.data.edits, (r) => `<li>${r.article_slug} · ${r.status}</li>`)}
      <h2>Topic requests</h2>${items(got.data.requests, (r) => `<li>${r.topic} · ${r.status}</li>`)}`;
  }

  saveSessionFromHash();
  featured();
  spy();
  shelf();
  login();
  writes();
  account();
})();
