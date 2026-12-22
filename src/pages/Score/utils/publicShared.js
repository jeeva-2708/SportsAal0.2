// Shared bits of the public Score pages (/score/watch and /score/find): escaping, the toast, the top-bar search,
// the Share and Install buttons, and the page's app manifest. Each returns a cleanup function.

export const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Only https pictures and our own logo links are put on the page.
export const safeUrl = (u) => (/^(https:\/\/|\/api\/score\/logo\?)/.test(String(u || '')) ? u : '');

export const findLinkOf = (id) => (id[0] === 'T' ? '/score/find?id=' + id : '/score/watch?m=' + id);

export function makeToast(root) {
  let timer;
  return (msg) => {
    const t = root.querySelector('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => t.classList.remove('show'), 3200);
  };
}

// Links drawn into the page as HTML open inside the app instead of reloading it.
export function keepLinksInApp(root, navigate) {
  const onClick = (e) => {
    const a = e.target.closest('a[href^="/score/"]');
    if (!a || a.target || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(a.getAttribute('href'));
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}

// The search box in the top bar: type a match id or tournament id and go there.
// On a narrow phone only the magnifier shows; tapping it opens the search page.
export function mountTopSearch(root, navigate, toast) {
  const form = root.querySelector('#topFind');
  if (!form) return () => {};
  const onSubmit = async (e) => {
    e.preventDefault();
    const input = form.elements.q;
    const q = input.value.trim();
    if (!q || !input.offsetParent) return navigate('/score/find');
    let r;
    try {
      r = await (await fetch('/api/score/find?id=' + encodeURIComponent(q), { cache: 'no-store' })).json();
    } catch {
      r = { ok: false, error: 'Could not reach Sportsaal Score. Check your internet and try again.' };
    }
    if (r.ok) {
      input.value = '';
      return navigate(r.kind === 'tournament' ? '/score/find?id=' + r.id : '/score/watch?m=' + r.id);
    }
    toast(r.error || 'That could not be found.');
  };
  form.addEventListener('submit', onSubmit);
  return () => form.removeEventListener('submit', onSubmit);
}

export function mountShare(root, toast) {
  const btn = root.querySelector('#share');
  if (!btn) return () => {};
  const onClick = async () => {
    const url = location.href;
    const title = document.title;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // closed by the user
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied. Paste it in WhatsApp or anywhere.');
    } catch {
      toast('Copy the address of this page to share it.');
    }
  };
  btn.addEventListener('click', onClick);
  return () => btn.removeEventListener('click', onClick);
}

// "Install app": the browser's own Add to Home Screen. iPhones have no prompt, so they get the two taps to do.
export function mountInstall(root, toast) {
  const btn = root.querySelector('#install');
  if (!btn) return () => {};
  let installEvent = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const onPrompt = (e) => {
    e.preventDefault();
    installEvent = e;
    btn.hidden = false;
  };
  const onInstalled = () => {
    btn.hidden = true;
  };
  const onClick = () => {
    if (installEvent) {
      installEvent.prompt();
      installEvent = null;
      btn.hidden = true;
    } else toast('Tap the Share button of your browser, then \u201cAdd to Home Screen\u201d.');
  };
  addEventListener('beforeinstallprompt', onPrompt);
  addEventListener('appinstalled', onInstalled);
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) btn.hidden = false;
  btn.addEventListener('click', onClick);
  return () => {
    removeEventListener('beforeinstallprompt', onPrompt);
    removeEventListener('appinstalled', onInstalled);
    btn.removeEventListener('click', onClick);
  };
}

// The page's app manifest and phone app tags, so "Add to Home Screen" opens on this page. Removed on leaving.
export function addAppHead(manifestHref) {
  const made = [];
  const add = (tag, attrs) => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
    made.push(el);
  };
  add('link', { rel: 'manifest', href: manifestHref });
  add('link', { rel: 'apple-touch-icon', href: '/score/icon-192.png' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'apple-mobile-web-app-title', content: 'Sportsaal Score' });
  const theme = document.querySelector('meta[name="theme-color"]');
  const wasTheme = theme ? theme.getAttribute('content') : null;
  if (theme) theme.setAttribute('content', '#3f0a0a');
  else add('meta', { name: 'theme-color', content: '#3f0a0a' });
  return () => {
    made.forEach((el) => el.remove());
    if (theme && wasTheme != null) theme.setAttribute('content', wasTheme);
  };
}

// A team logo that fails to load falls back to the team's short name.
export function logoFallback(root) {
  const onError = (e) => {
    const img = e.target;
    if (img.tagName === 'IMG' && img.dataset.short != null && img.parentNode) img.parentNode.textContent = img.dataset.short;
  };
  root.addEventListener('error', onError, true);
  return () => root.removeEventListener('error', onError, true);
}
