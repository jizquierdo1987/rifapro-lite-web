(function () {
  const I18n = window.RifaI18n;
  const $topbar = document.getElementById('topbar');
  const $app = document.getElementById('app');
  const $footer = document.getElementById('footer');
  const $toast = document.getElementById('toast');

  let activeTimer = null;
  let toastTimer = null;

  function clearTimers() {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
  }

  function setTimer(fn, ms) {
    clearTimers();
    activeTimer = setInterval(fn, ms);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg, isError = false) {
    $toast.textContent = msg;
    $toast.className = 'lite-toast' + (isError ? ' is-error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.add('d-none'), 4200);
  }

  function openModal(title, html) {
    document.getElementById('liteModalTitle').textContent = title;
    document.getElementById('liteModalBody').innerHTML = html;
    bootstrap.Modal.getOrCreateInstance(document.getElementById('liteModal')).show();
  }

  function closeModal() {
    const inst = bootstrap.Modal.getInstance(document.getElementById('liteModal'));
    if (inst) inst.hide();
  }

  function copyText(text, label = 'Copiado') {
    navigator.clipboard?.writeText(String(text || '')).then(() => toast(label)).catch(() => toast('No se pudo copiar', true));
  }

  function showSpinner() {
    $app.innerHTML = '<div class="lite-spinner-wrap"><div class="spinner-border text-success"></div></div>';
  }

  let currentRouteKey = '';

  function scrollToHash(hash) {
    if (!hash || hash === '#') return false;
    const target = document.querySelector(hash);
    if (!target) return false;
    const top = target.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    return true;
  }

  function applyBrand(org) {
    const b = org?.brand || {};
    const primary = b.primary || '#28d17c';
    const secondary = b.secondary || '#0b0f0d';
    const bg = b.background || '#08110c';
    const surface = b.surface || '#132019';
    const header = b.header || '#07100b';
    const footer = b.footer || '#07100b';

    const pC = I18n.contrastFor(primary);
    const sC = I18n.contrastFor(secondary);
    const bgC = I18n.contrastFor(bg);
    const sfC = I18n.contrastFor(surface);
    const hC = I18n.contrastFor(header);
    const fC = I18n.contrastFor(footer);

    // Si primario y fondo tienen la misma luminosidad (ej. blanco sobre blanco), busca un acento legible
    let accentOnBg = primary;
    if (pC === bgC) {
      if (I18n.contrastFor(surface) !== bgC) accentOnBg = surface;
      else if (I18n.contrastFor(header) !== bgC) accentOnBg = header;
      else if (sC !== bgC) accentOnBg = secondary;
      else accentOnBg = bgC;
    }

    document.body.className = `public-brand-shell brand-theme-custom ${sfC === '#08110c' ? 'brand-surface-light' : 'brand-surface-dark'}`;
    document.body.style.cssText =
      `--brand-primary:${primary};--brand-secondary:${secondary};--brand-background:${bg};--brand-surface:${surface};--brand-header:${header};--brand-footer:${footer};` +
      `--brand-primary-contrast:${pC};--brand-secondary-contrast:${sC};--brand-background-contrast:${bgC};--brand-surface-contrast:${sfC};--brand-header-contrast:${hC};--brand-footer-contrast:${fC};` +
      `--brand-accent-bg:${accentOnBg};--tenant-primary:${accentOnBg};--tenant-primary-contrast:${I18n.contrastFor(accentOnBg)};--tenant-surface:${surface};--tenant-text:${sfC};--tenant-border:rgba(128,128,128,.28);`;
  }

  function applyBrand(org) {
    const b = org?.brand || {};
    const primary = b.primary || '#28d17c';
    const secondary = b.secondary || '#0b0f0d';
    const bg = b.background || '#08110c';
    const surface = b.surface || '#132019';
    const header = b.header || '#07100b';
    const footer = b.footer || '#07100b';

    const pC = I18n.contrastFor(primary);
    const sC = I18n.contrastFor(secondary);
    const bgC = I18n.contrastFor(bg);
    const sfC = I18n.contrastFor(surface);
    const hC = I18n.contrastFor(header);
    const fC = I18n.contrastFor(footer);

    document.body.className = `public-brand-shell brand-theme-custom ${sfC === '#08110c' ? 'brand-surface-light' : 'brand-surface-dark'}`;
    document.body.style.cssText =
      `--brand-primary:${primary};--brand-secondary:${secondary};--brand-background:${bg};--brand-surface:${surface};--brand-header:${header};--brand-footer:${footer};` +
      `--brand-primary-contrast:${pC};--brand-secondary-contrast:${sC};--brand-background-contrast:${bgC};--brand-surface-contrast:${sfC};--brand-header-contrast:${hC};--brand-footer-contrast:${fC};` +
      `--tenant-primary:${primary};--tenant-primary-contrast:${pC};--tenant-surface:${surface};--tenant-text:${sfC};--tenant-border:rgba(128,128,128,.28);`;
  }

  function togglePlatformTheme() {
    const next = document.documentElement.dataset.platformTheme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.platformTheme = next;
    try { localStorage.setItem('rifapro.platformTheme', next); } catch (_) {}
    const icon = document.getElementById('themeIcon');
    if (icon) icon.className = next === 'light' ? 'bi bi-moon-stars' : 'bi bi-sun';
  }

  function renderHeader(opts) {
    const session = RifaApi.getSession();
    const isLightTheme = document.documentElement.dataset.platformTheme === 'light';

    if (opts.mode === 'public' && opts.org) {
      const org = opts.org;
      const t = (k) => I18n.t(org, k);
      const headerContrast = I18n.contrastFor(org.brand?.header || '#07100b');
      const navTone = headerContrast !== '#ffffff' ? 'navbar-light' : 'navbar-dark';
      document.title = org.name;
      $topbar.innerHTML = `
        <nav class="navbar navbar-expand-lg ${navTone} site-navbar sticky-top">
          <div class="container">
            <a class="navbar-brand brand-lockup" href="${esc(opts.homePath)}" data-link>
              ${org.brand?.logo_url ? `<img src="${esc(org.brand.logo_url)}" alt="${esc(org.name)}" class="public-brand-logo" />` : `<span class="brand-main">${esc(org.name)}</span>`}
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav"><span class="navbar-toggler-icon"></span></button>
            <div class="collapse navbar-collapse" id="mainNav">
              <div class="navbar-nav ms-auto align-items-lg-center gap-lg-2">
                <a class="nav-link" href="${esc(opts.homePath)}#paquetes" data-link>${t('navTickets')}</a>
                <a class="nav-link" href="${esc(opts.homePath)}#como-funciona" data-link>${t('navHow')}</a>
                <a class="nav-link" href="${esc(opts.historyPath)}" data-link>${t('navWinners')}</a>
                <a class="btn btn-brand-outline rounded-pill px-4" href="${esc(opts.consultPath)}" data-link><i class="bi bi-search me-1"></i>${t('navLookup')}</a>
                <a class="btn btn-brand-primary rounded-pill px-4" href="${esc(opts.homePath)}#paquetes" data-link><i class="bi bi-ticket-perforated me-1"></i>${t('navBuy')}</a>
                              </div>
            </div>
          </div>
        </nav>`;
      return;
    }

    document.title = window.RIFAPRO_CONFIG.BRAND_NAME || 'RifaPro Lite';
    $topbar.innerHTML = `
      <nav class="navbar navbar-expand-lg navbar-dark site-navbar sticky-top">
        <div class="container">
          <a class="navbar-brand brand-lockup" href="/" data-link>
            <span class="brand-main">RIFA</span><span class="brand-accent">PRO</span>
            <small>Multi-SaaS · AppNexo</small>
          </a>
          <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav"><span class="navbar-toggler-icon"></span></button>
          <div class="collapse navbar-collapse" id="mainNav">
            <div class="navbar-nav ms-auto align-items-lg-center gap-lg-2">
              <a class="nav-link" href="/" data-link>Inicio</a>
              ${session ? `
                <a class="btn btn-success rounded-pill px-4" href="/admin" data-link><i class="bi bi-grid me-1"></i>Panel</a>
                ${session.user?.platform_role === 'owner' ? `<a class="btn btn-outline-warning rounded-pill px-4" href="/platform" data-link><i class="bi bi-shield-lock me-1"></i>Plataforma</a>` : ''}
              ` : `<a class="btn btn-outline-success rounded-pill px-4" href="/login" data-link>Ingresar</a>`}
              <button class="btn platform-theme-toggle rounded-circle" id="btnThemeToggle" type="button" title="Cambiar tema claro/oscuro">
                <i class="bi ${isLightTheme ? 'bi-moon-stars' : 'bi-sun'}" id="themeIcon"></i>
              </button>
            </div>
          </div>
        </div>
      </nav>`;

    const btnT = document.getElementById('btnThemeToggle');
    if (btnT) btnT.onclick = togglePlatformTheme;
  }

  function renderFooter(opts) {
    const year = new Date().getFullYear();
    if (opts.mode === 'public' && opts.org) {
      const t = (k) => I18n.t(opts.org, k);
      $footer.innerHTML = `
        <footer class="site-footer mt-auto">
          <div class="container py-4">
            <div class="row g-3 align-items-center">
              <div class="col-md-6"><strong>${esc(opts.org.name)}</strong><div class="small text-secondary">© ${year}</div></div>
              <div class="col-md-6 text-md-end">
                <a class="footer-link" href="${esc(opts.homePath)}" data-link>${t('navHome')}</a>
                <a class="footer-link" href="${esc(opts.consultPath)}" data-link>${t('navLookup')}</a>
                <a class="footer-link" href="${esc(opts.historyPath)}" data-link>${t('navWinners')}</a>
              </div>
            </div>
          </div>
        </footer>`;
      return;
    }
    $footer.innerHTML = `<footer class="site-footer mt-auto"><div class="container py-4 text-center small text-secondary">© ${year} ${esc(window.RIFAPRO_CONFIG.BRAND_NAME || 'RifaPro Lite')}</div></footer>`;
  }

  async function logout() {
    await RifaApi.call('auth.logout').catch(() => {});
    RifaApi.setSession(null);
    navigate('/login');
  }

  function navigate(target) {
    const url = new URL(target, window.location.origin);
    const nextKey = url.pathname + url.search;
    const curKey = window.location.pathname + window.location.search;
    const full = nextKey + url.hash;

    if (nextKey === curKey && url.hash) {
      window.history.replaceState({}, '', full);
      scrollToHash(url.hash);
      return;
    }
    if (window.location.pathname + window.location.search + window.location.hash !== full) {
      window.history.pushState({}, '', full);
    }
    router(url.hash);
  }

  window.addEventListener('popstate', () => {
    const nextKey = window.location.pathname + window.location.search;
    if (nextKey === currentRouteKey && window.location.hash) {
      scrollToHash(window.location.hash);
      return;
    }
    router(window.location.hash);
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#')) {
      e.preventDefault();
      if (href.length > 1) {
        window.history.replaceState({}, '', window.location.pathname + window.location.search + href);
        scrollToHash(href);
      }
      return;
    }
    if (a.hasAttribute('data-link')) {
      e.preventDefault();
      navigate(href);
    }
  });

  const UI = { $app, esc, toast, openModal, closeModal, copyText, showSpinner, clearTimers, setTimer, applyPlatformShell, applyBrand, renderHeader, renderFooter, navigate, logout };
  window.RifaUI = UI;

  window.addEventListener('popstate', () => router());
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (a) { e.preventDefault(); navigate(a.getAttribute('href')); }
  });

  function isPlatformHost() {
    return (window.RIFAPRO_CONFIG.PLATFORM_HOSTS || []).includes(window.location.hostname.toLowerCase());
  }

  async function router(scrollHash = '') {
    clearTimers();
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const customDomain = !isPlatformHost();
    const Pub = window.RifaPublicViews;
    const Adm = window.RifaAdminViews;

    if (path === '/login') return Pub.renderLogin(UI);
    if (path === '/platform') return Adm.renderPlatformPanel(UI);
    if (path === '/admin') return Adm.renderAdminPanel(UI);

    if (customDomain) {
      const domain = window.location.hostname.toLowerCase();
      if (path === '/') await Pub.renderStorefront(UI, { domain, customDomainMode: true });
      else if (path === '/checkout') await Pub.renderCheckout(UI, { domain, customDomainMode: true });
      else if (path === '/consultar') await Pub.renderLookup(UI, { domain, customDomainMode: true });
      else if (path === '/historial') await Pub.renderHistory(UI, { domain, customDomainMode: true });
      else if (/^\/pedido\/([^/]+)$/.test(path)) await Pub.renderOrder(UI, { domain, orderCode: decodeURIComponent(path.match(/^\/pedido\/([^/]+)$/)[1]), customDomainMode: true });
      else Pub.renderPlatformHome(UI);
    } else {
      const mOrg = path.match(/^\/o\/([^/]+)(?:\/(.*))?$/);
      if (mOrg) {
        const orgSlug = decodeURIComponent(mOrg[1]);
        const rest = mOrg[2] || '';
        if (!rest) await Pub.renderStorefront(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'checkout') await Pub.renderCheckout(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'consultar') await Pub.renderLookup(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'historial') await Pub.renderHistory(UI, { orgSlug, customDomainMode: false });
        else if (/^pedido\/([^/]+)$/.test(rest)) await Pub.renderOrder(UI, { orgSlug, orderCode: decodeURIComponent(rest.match(/^pedido\/([^/]+)$/)[1]), customDomainMode: false });
        else Pub.renderPlatformHome(UI);
      } else {
        Pub.renderPlatformHome(UI);
      }
    }

    if (scrollHash) {
      setTimeout(() => scrollToHash(scrollHash), 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  router();
})();