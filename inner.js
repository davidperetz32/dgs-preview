{
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.23,1,.32,1)';

  /* phone menu */
  const b = document.querySelector('.menu-b'), sheet = document.getElementById('sheet');
  const setMenu = open => {
    document.body.classList.toggle('menu-open', open);
    b.setAttribute('aria-expanded', open); b.setAttribute('aria-label', open ? 'סגירת התפריט' : 'פתיחת התפריט');
    sheet.inert = !open;
  };
  b.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  let closeLb = null;
  addEventListener('keydown', e => { if (e.key === 'Escape') { setMenu(false); closeLb && closeLb(); } });

  /* images fade in once loaded, never pop */
  const softImages = root => root.querySelectorAll('img').forEach(im => {
    if (im.complete && im.naturalWidth) return;
    im.classList.add('ld');
    const done = () => im.classList.remove('ld');
    im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true });
  });

  let io = null, stopTl = null;

  /* everything that lives inside <main>, run again after every page swap */
  function init(root) {
    softImages(root);

    io && io.disconnect();
    io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    root.querySelectorAll('.rv:not(.on)').forEach(el => io.observe(el));

    /* project photos open large */
    closeLb = null;
    const lb = root.querySelector('#lb');
    if (lb) {
      const img = lb.querySelector('img'); let back = null;
      closeLb = () => { lb.classList.remove('on'); if (back) back.focus(); };
      root.querySelectorAll('button.ph').forEach(btn => btn.addEventListener('click', () => {
        back = btn; img.src = btn.dataset.full; img.alt = btn.querySelector('img').alt;
        lb.classList.add('on'); lb.querySelector('button').focus();
      }));
      lb.addEventListener('click', e => { if (e.target !== img) closeLb(); });
    }

    /* contact form: checks the fields; there is no address to send to yet */
    const form = root.querySelector('#form');
    if (form) form.addEventListener('submit', e => {
      e.preventDefault();
      let ok = true;
      [['f-name', 'f-name-err'], ['f-phone', 'f-phone-err']].forEach(([i, er]) => {
        const el = document.getElementById(i), bad = !el.checkValidity();
        document.getElementById(er).hidden = !bad; el.setAttribute('aria-invalid', bad); if (bad && ok) { el.focus(); ok = false; }
      });
      form.querySelector('.form-msg').textContent = ok ? 'הטופס עוד לא מחובר. עד שיתווסף מספר, אפשר לשלוח לנו וואטסאפ.' : '';
    });

    /* steps: the line follows the scroll and lights each number it reaches */
    stopTl && stopTl(); stopTl = null;
    const tlw = root.querySelector('.tlw');
    if (tlw) {
      const line = tlw.querySelector('.tl-line'), items = [...tlw.querySelectorAll('.tl li')];
      let ticking = false;
      const update = () => {
        ticking = false;
        const c = items.map(li => li.offsetTop + 24);
        const t0 = c[0], len = c[c.length - 1] - t0;
        line.style.setProperty('--t0', t0 + 'px'); line.style.setProperty('--len', len + 'px');
        const anchor = innerHeight * .6 - tlw.getBoundingClientRect().top;
        const fill = still ? len : Math.max(0, Math.min(len, anchor - t0));
        line.style.setProperty('--fill', fill + 'px');
        let now = -1;
        items.forEach((li, i) => { const on = t0 + fill >= c[i] - 2; li.classList.toggle('on', on); if (on) now = i; });
        items.forEach((li, i) => li.classList.toggle('now', i === now && !still));
      };
      const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
      addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); update();
      stopTl = () => { removeEventListener('scroll', ask); removeEventListener('resize', ask); };
    }
  }
  init(document.querySelector('main'));

  /* ---------- moving between pages without a reload ----------
     The header never leaves. The next page is fetched (already on hover), its first
     pictures are decoded before it is shown, then the content cross-fades in place
     and the tab underline glides to its new tab. Nothing blinks, nothing jumps. */
  history.scrollRestoration = 'manual';
  const cache = new Map();
  const pageOf = href => { try { const u = new URL(href, location.href); return u.origin === location.origin ? u : null; } catch (e) { return null; } };
  const isInner = u => /\.html$/.test(u.pathname) && !/(^|\/)(home|index)\.html$/.test(u.pathname);
  const fetchDoc = u => {
    const key = u.pathname;
    if (!cache.has(key)) cache.set(key, fetch(u.href).then(r => { if (!r.ok) throw 0; return r.text(); })
      .then(t => new DOMParser().parseFromString(t, 'text/html')).catch(e => { cache.delete(key); throw e; }));
    return cache.get(key);
  };
  const decodeFirst = (main, n) => Promise.race([
    Promise.all([...main.querySelectorAll('img')].slice(0, n).map(im => {
      const pre = new Image(); pre.src = im.getAttribute('src'); if (im.srcset) { pre.srcset = im.srcset; pre.sizes = im.sizes; }
      return pre.decode().catch(() => {});
    })),
    new Promise(r => setTimeout(r, 450))]);

  let busy = false;
  async function go(u, push) {
    if (busy) return; busy = true;
    setMenu(false);
    const main = document.querySelector('main');
    try {
      const docP = fetchDoc(u);
      const out = still ? null : main.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' });
      const doc = await docP;
      const next = document.importNode(doc.querySelector('main'), true);
      await Promise.all([decodeFirst(next, 3), out && out.finished]);

      /* underline: remember where it was */
      const oldU = document.querySelector('.top .nav .uline'), from = oldU && oldU.getBoundingClientRect();

      document.querySelector('.top .nav').innerHTML = doc.querySelector('.top .nav').innerHTML;
      document.title = doc.title;
      const d = doc.querySelector('meta[name=description]'), dm = document.querySelector('meta[name=description]');
      if (d && dm) dm.content = d.content;
      next.style.opacity = 0;
      main.replaceWith(next);
      if (push) history.pushState({}, '', u.href);

      const target = u.hash && next.querySelector(u.hash);
      if (target) target.scrollIntoView({ block: 'start' }); else scrollTo(0, 0);
      next.querySelectorAll('.rv').forEach(el => { if (el.getBoundingClientRect().top < innerHeight) el.classList.add('on'); });
      init(next);

      const newU = document.querySelector('.top .nav .uline');
      if (!still && from && newU) {
        const to = newU.getBoundingClientRect();
        newU.style.transformOrigin = 'left center';
        newU.animate([{ transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transform: 'none' }], { duration: 340, easing: EASE });
      }
      if (still) next.style.opacity = '';
      else next.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE }).finished.then(() => { next.style.opacity = ''; });
      if (!still) next.style.opacity = '';
    } catch (e) {
      location.href = u.href;            /* if anything fails, a normal page load */
    } finally { busy = false; }
  }

  const warm = e => { const a = e.target.closest && e.target.closest('a[href]'); const u = a && pageOf(a.href); if (u && isInner(u) && u.pathname !== location.pathname) fetchDoc(u).catch(() => {}); };
  addEventListener('pointerover', warm, { passive: true });
  addEventListener('touchstart', warm, { passive: true });
  addEventListener('focusin', warm);

  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const u = pageOf(a.href); if (!u) return;
    if (u.pathname === location.pathname && u.hash) return;          /* same page anchor: let it scroll */
    if (isInner(u)) { e.preventDefault(); go(u, true); return; }
    if (/\.html$/.test(u.pathname) && !still) {                        /* to the home page: fade, then load */
      e.preventDefault();
      document.documentElement.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }).finished.then(() => { location.href = u.href; });
    }
  });
  addEventListener('popstate', () => { const u = pageOf(location.href); if (u && isInner(u)) go(u, false); else location.reload(); });
  addEventListener('pageshow', e => { if (e.persisted) document.documentElement.getAnimations().forEach(a => a.cancel()); });
}
