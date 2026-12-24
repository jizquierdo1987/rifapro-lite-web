(function () {
  const I18n = window.RifaI18n;
  const $topbar = document.getElementById('topbar');
  const $app = document.getElementById('app');
  const $footer = document.getElementById('footer');
  const $toast = document.getElementById('toast');

  let activeTimer = null;
  let toastTimer = null;
  let currentRouteKey = '';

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

  function scrollToHash(hash) {
    if (!hash || hash === '#') return false;
    const target = document.querySelector(hash);
    if (!target) return false;
    const top = target.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    return true;
  }

  function applyPlatformShell() {
    document.body.className = 'platform-shell';
    document.body.style.cssText = '';
    const wa = document.getElementById('wa-float-slot');
    if (wa) wa.innerHTML = '';
  }

  function setFavicon(href) {
    const link = document.getElementById('siteFavicon');
    if (!link) return;
    const url = href || '/favicon.svg?v=4.4';
    link.type = /\.svg(\?|$)/i.test(url) ? 'image/svg+xml' : 'image/png';
    link.href = url;
  }

  let waGlobalBound = false;

  function bindWaGlobalEvents() {
    if (waGlobalBound) return;
    waGlobalBound = true;
    document.addEventListener('click', (e) => {
      const widget = document.querySelector('#wa-float-slot .wa-widget');
      if (!widget) return;
      const trigger = e.target.closest('.wa-trigger');
      if (trigger) {
        const next = !widget.classList.contains('is-open');
        widget.classList.toggle('is-open', next);
        trigger.setAttribute('aria-expanded', next ? 'true' : 'false');
        return;
      }
      if (e.target.closest('.wa-close') || e.target.closest('.wa-option') || !e.target.closest('.wa-widget')) {
        widget.classList.remove('is-open');
        const btn = widget.querySelector('.wa-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const widget = document.querySelector('#wa-float-slot .wa-widget');
      if (!widget) return;
      widget.classList.remove('is-open');
      const btn = widget.querySelector('.wa-trigger');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  function renderWaWidget({ phone, title, statusText, greeting, options = [], triggerLabel = 'WhatsApp' }) {
    const slot = document.getElementById('wa-float-slot');
    if (!slot) return;
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) { slot.innerHTML = ''; return; }
    bindWaGlobalEvents();

    slot.innerHTML = `
      <div class="wa-widget">
        <div class="wa-panel" role="dialog" aria-label="${esc(title)}">
          <div class="wa-panel-head">
            <div>
              <strong>${esc(title)}</strong>
              <span class="wa-status"><span class="wa-dot"></span>${esc(statusText)}</span>
            </div>
            <button type="button" class="wa-close" aria-label="Cerrar">&times;</button>
          </div>
          <div class="wa-panel-body">
            <p class="wa-greeting">${esc(greeting)}</p>
            <div class="wa-options">
              ${options.map((opt) => `
                <a class="wa-option" href="https://wa.me/${digits}?text=${encodeURIComponent(opt.text)}" target="_blank" rel="noopener noreferrer">
                  <span>${esc(opt.label)}</span>
                  <i class="bi bi-arrow-up-right"></i>
                </a>`).join('')}
            </div>
          </div>
        </div>
        <button type="button" class="wa-trigger" aria-expanded="false" aria-label="${esc(triggerLabel)}" title="${esc(triggerLabel)}">
          <i class="bi bi-whatsapp"></i>
        </button>
      </div>`;
  }

  function renderPlatformWa() {
    const phone = window.RIFAPRO_CONFIG?.PLATFORM_WHATSAPP || '';
    renderWaWidget({
      phone,
      title: 'RifaPro · Contacto directo',
      statusText: 'En línea por WhatsApp',
      greeting: '¡Hola! ¿En qué te podemos ayudar hoy?',
      triggerLabel: 'Abrir menú de WhatsApp',
      options: [
        {
          label: 'Solicitar demo / activar mi tienda',
          text: 'Hola AppNexo, quiero solicitar una demo y activar mi propia tienda en RifaPro Lite.'
        },
        {
          label: 'Cotizar plan comercial o institucional',
          text: 'Hola AppNexo, quiero conocer los planes y precios de RifaPro Lite para organizar rifas.'
        },
        {
          label: 'Rifa para colegio o fundación',
          text: 'Hola AppNexo, me interesa el modo institucional de RifaPro Lite para un colegio o fundación.'
        },
        {
          label: 'Escribir mensaje directo',
          text: 'Hola AppNexo, tengo una consulta sobre RifaPro Lite.'
        }
      ]
    });
  }

  function renderTenantWa(org, raffle) {
    const rawPhone = (raffle && raffle.whatsapp) || org?.phone || '';
    const isPt = I18n.getLang(org) === 'pt';
    const refTitle = raffle?.title || (isPt ? 'a campanha' : 'la actividad');
    const pp = org?.publicProfile || {};

    const customLines = String(pp.wa_quick_options || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6);

    let options = [];

    if (customLines.length) {
      options = customLines.map((line) => {
        const sep = line.indexOf('|');
        const label = (sep >= 0 ? line.slice(0, sep) : line).trim();
        const rawText = (sep >= 0 ? line.slice(sep + 1) : '').trim();
        const fallbackText = isPt
          ? `Olá ${org.name}, ${label} (${refTitle}).`
          : `Hola ${org.name}, ${label} (${refTitle}).`;
        const text = (rawText || fallbackText)
          .replace(/\{rifa\}/gi, refTitle)
          .replace(/\{marca\}/gi, org.name || '');
        return { label, text };
      }).filter((o) => o.label);
    }

    if (!options.length) {
      options = isPt ? [
        { label: 'Como comprar bilhetes', text: `Olá ${org.name}, quero saber como comprar bilhetes para ${refTitle}.` },
        { label: 'Validar pagamento / comprovante', text: `Olá ${org.name}, já fiz meu pagamento para ${refTitle} e preciso validar meu comprovante.` },
        { label: 'Consultar meus bilhetes', text: `Olá ${org.name}, preciso de ajuda para consultar meus bilhetes em ${refTitle}.` }
      ] : [
        { label: '¿Cómo comprar boletos?', text: `Hola ${org.name}, quiero saber cómo comprar boletos para ${refTitle}.` },
        { label: 'Enviar o validar comprobante', text: `Hola ${org.name}, ya realicé mi pago para ${refTitle} y necesito validar mi comprobante.` },
        { label: 'Consultar mis boletos', text: `Hola ${org.name}, necesito ayuda para consultar mis boletos en ${refTitle}.` }
      ];

      if (pp.contributions_enabled) {
        options.push(isPt
          ? { label: 'Apoio direto / Patrocínio', text: `Olá ${org.name}, quero informações sobre apoio direto para ${org.name}.` }
          : { label: 'Aportes directos / Auspicios', text: `Hola ${org.name}, quiero consultar sobre aportes directos para ${org.name}.` });
      }

      options.push(isPt
        ? { label: 'Enviar mensagem direta', text: `Olá ${org.name}, preciso de ajuda sobre ${refTitle}.` }
        : { label: 'Escribir mensaje directo', text: `Hola ${org.name}, necesito ayuda con ${refTitle}.` });
    }

    renderWaWidget({
      phone: rawPhone,
      title: `${org.name} · ${isPt ? 'Atendimento' : 'Contacto directo'}`,
      statusText: pp.wa_status_text || (isPt ? 'Online no WhatsApp' : 'En línea por WhatsApp'),
      greeting: pp.wa_greeting || (isPt ? 'Olá! Como podemos ajudar hoje?' : '¡Hola! ¿En qué te podemos ayudar hoy?'),
      triggerLabel: I18n.t(org, 'helpStrong'),
      options
    });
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
      const pp = org.publicProfile || {};
      const t = (k) => I18n.t(org, k);
      const headerContrast = I18n.contrastFor(org.brand?.header || '#07100b');
      const navTone = headerContrast !== '#ffffff' ? 'navbar-light' : 'navbar-dark';
      document.title = org.name;
      setFavicon(org.brand?.logo_url || '');
      $topbar.innerHTML = `
        <nav class="navbar navbar-expand-lg ${navTone} site-navbar sticky-top">
          <div class="container">
            <a class="navbar-brand brand-lockup" href="${esc(opts.homePath)}" data-link>
              ${org.brand?.logo_url ? `<img src="${esc(org.brand.logo_url)}" alt="${esc(org.name)}" class="public-brand-logo" />` : `<span class="brand-main">${esc(org.name)}</span>`}
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav"><span class="navbar-toggler-icon"></span></button>
            <div class="collapse navbar-collapse" id="mainNav">
              <div class="navbar-nav ms-auto align-items-lg-center gap-lg-2">
              <a class="nav-link" href="/#modos" data-link>Modos</a>
              <a class="nav-link" href="/#demos" data-link>Demos</a>
              <a class="nav-link" href="/#funciones" data-link>Funciones</a>
              <a class="nav-link" href="/#planes" data-link>Planes</a>
              ${session ? `
                <a class="nav-link" href="/seguridad" data-link><i class="bi bi-shield-lock me-1"></i>Seguridad</a>
                <a class="btn btn-success rounded-pill px-4" href="/admin" data-link><i class="bi bi-grid me-1"></i>Panel</a>
                ${session.user?.platform_role === 'owner' ? `<a class="btn btn-outline-warning rounded-pill px-4" href="/platform" data-link><i class="bi bi-buildings me-1"></i>Plataforma</a>` : ''}
              ` : `<a class="btn btn-outline-success rounded-pill px-4" href="/login" data-link>Ingresar</a>`}
              <button class="btn platform-theme-toggle rounded-circle" id="btnThemeToggle" type="button" title="Cambiar tema claro/oscuro">
                <i class="bi ${isLightTheme ? 'bi-moon-stars' : 'bi-sun'}" id="themeIcon"></i>
              </button>
            </div>
            </div>
          </div>
        </nav>`;
      return;
    }

    document.title = window.RIFAPRO_CONFIG.BRAND_NAME || 'RifaPro Lite';
    document.title = window.RIFAPRO_CONFIG.BRAND_NAME || 'RifaPro Lite';
    setFavicon('');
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
              <a class="nav-link" href="/#modos" data-link>Modos</a>
              <a class="nav-link" href="/#demos" data-link>Demos</a>
              <a class="nav-link" href="/#funciones" data-link>Funciones</a>
              <a class="nav-link" href="/#planes" data-link>Planes</a>
              ${session ? `
                <a class="nav-link" href="/seguridad" data-link><i class="bi bi-shield-lock me-1"></i>Seguridad</a>
                <a class="btn btn-success rounded-pill px-4" href="/admin" data-link><i class="bi bi-grid me-1"></i>Panel</a>
                ${session.user?.platform_role === 'owner' ? `<a class="btn btn-outline-warning rounded-pill px-4" href="/platform" data-link><i class="bi bi-buildings me-1"></i>Plataforma</a>` : ''}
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

  function normSocialUrl(raw, basePrefix) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    const handle = s.replace(/^@+/, '');
    return basePrefix + encodeURIComponent(handle);
  }

  function renderFooter(opts) {
    const year = new Date().getFullYear();
    if (opts.mode === 'public' && opts.org) {
      const org = opts.org;
      const p = org.publicProfile || {};
      const isPt = I18n.getLang(org) === 'pt';
      const base = opts.homePath === '/' ? '' : String(opts.homePath || '').replace(/\/+$/, '');
      const waDigits = String(org.phone || '').replace(/\D/g, '');
      const waUrl = waDigits ? `https://wa.me/${waDigits}` : '';
      const igUrl = normSocialUrl(p.instagram, 'https://instagram.com/');
      const ttUrl = normSocialUrl(p.tiktok, 'https://tiktok.com/@');
      const fbUrl = normSocialUrl(p.facebook, 'https://facebook.com/');
      const ytUrl = normSocialUrl(p.youtube, 'https://youtube.com/@');
      const minAge = Number(p.legal_min_age || 18);
      const showMeta = p.show_meta_disclaimer !== false;
      const tagline = p.social_tagline || (isPt ? 'Campanhas ao vivo e resultados oficiais' : 'Dinámicas en vivo y resultados oficiales');
      const hoursNote = p.contact_hours || (isPt ? 'Atendimento por WhatsApp e redes sociais' : 'Atención por WhatsApp y redes sociales');

      const socialButtons = [
        igUrl ? `<a class="sf-social-btn" href="${esc(igUrl)}" target="_blank" rel="noopener" aria-label="Instagram"><i class="bi bi-instagram"></i></a>` : '',
        ttUrl ? `<a class="sf-social-btn" href="${esc(ttUrl)}" target="_blank" rel="noopener" aria-label="TikTok"><i class="bi bi-tiktok"></i></a>` : '',
        fbUrl ? `<a class="sf-social-btn" href="${esc(fbUrl)}" target="_blank" rel="noopener" aria-label="Facebook"><i class="bi bi-facebook"></i></a>` : '',
        ytUrl ? `<a class="sf-social-btn" href="${esc(ytUrl)}" target="_blank" rel="noopener" aria-label="YouTube"><i class="bi bi-youtube"></i></a>` : '',
        waUrl ? `<a class="sf-social-btn" href="${esc(waUrl)}" target="_blank" rel="noopener" aria-label="WhatsApp"><i class="bi bi-whatsapp"></i></a>` : ''
      ].filter(Boolean).join('');

      $footer.innerHTML = `
        <footer class="site-footer mt-auto">
          <div class="container py-5">
            <div class="row g-4 pb-4">
              <div class="col-md-6">
                <div class="sf-footer-heading"><i class="bi bi-headset"></i>${isPt ? 'Contato' : 'Contacto'}</div>
                <div class="sf-footer-contact-list">
                  ${waUrl ? `<a class="sf-footer-contact-item" href="${esc(waUrl)}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i><span>${esc(org.phone)}</span></a>` : ''}
                  ${p.contact_email ? `<a class="sf-footer-contact-item" href="mailto:${esc(p.contact_email)}"><i class="bi bi-envelope"></i><span>${esc(p.contact_email)}</span></a>` : ''}
                  <div class="small text-secondary mt-1">${esc(hoursNote)}</div>
                </div>
              </div>
              <div class="col-md-6">
                <div class="sf-footer-heading"><i class="bi bi-broadcast"></i>${isPt ? 'Siga-nos' : 'Síguenos'}</div>
                <div class="small text-secondary">${esc(tagline)}</div>
                ${socialButtons ? `<div class="sf-social-row">${socialButtons}</div>` : ''}
              </div>
            </div>

            <div class="sf-footer-divider pt-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div class="d-flex align-items-center gap-3">
                ${org.brand?.logo_url ? `<img src="${esc(org.brand.logo_url)}" alt="${esc(org.name)}" class="footer-brand-logo" />` : ''}
                <div class="small text-secondary">
                  <strong style="color:var(--brand-footer-contrast,#fff)">${esc(org.name)}</strong> © ${year}. ${isPt ? 'Todos os direitos reservados.' : 'Todos los derechos reservados.'}
                </div>
              </div>
              <div class="d-flex flex-wrap gap-3">
                <a class="footer-link ms-0" href="${esc(base)}/terminos" data-link>${isPt ? 'Termos e Condições' : 'Términos y Condiciones'}</a>
                <a class="footer-link ms-0" href="${esc(base)}/privacidad" data-link>${isPt ? 'Política de Privacidade' : 'Política de Privacidad'}</a>
                <a class="footer-link ms-0" href="${esc(base)}/cookies" data-link>${isPt ? 'Política de Cookies' : 'Política de Cookies'}</a>
              </div>
            </div>

            ${showMeta ? `
              <div class="sf-footer-divider mt-4 pt-3 sf-meta-disclaimer">
                ${isPt
                  ? `Esta promoção <strong>não é patrocinada, avalizada nem administrada pela Meta Platforms, Inc.</strong> nem está associada ao Instagram, Facebook ou WhatsApp. Apenas para maiores de ${minAge} anos.`
                  : `Esta promoción <strong>no está patrocinada, avalada ni administrada por Meta Platforms, Inc.</strong> ni está asociada a Instagram, Facebook o WhatsApp. Solo para mayores de ${minAge} años.`}
              </div>` : ''}
          </div>
        </footer>`;
      return;
    }
    $footer.innerHTML = `
      <footer class="site-footer mt-auto">
        <div class="container py-4 d-flex flex-wrap justify-content-between align-items-center gap-3 small text-secondary">
          <div>
            © ${year} <strong>${esc(window.RIFAPRO_CONFIG.BRAND_NAME || 'RifaPro Lite')}</strong> · Desarrollado por
            <a href="https://appnexo.dev" target="_blank" rel="noopener">AppNexo</a>
          </div>
          <div class="d-flex flex-wrap gap-3">
            <a class="footer-link ms-0" href="/#modos" data-link>Modos</a>
            <a class="footer-link ms-0" href="/#demos" data-link>Demos</a>
            <a class="footer-link ms-0" href="/#planes" data-link>Planes</a>
            <a class="footer-link ms-0" href="/login" data-link>Ingresar</a>
            <a class="footer-link ms-0" href="mailto:${esc(window.RIFAPRO_CONFIG?.PLATFORM_EMAIL || 'contact@appnexo.dev')}">${esc(window.RIFAPRO_CONFIG?.PLATFORM_EMAIL || 'contact@appnexo.dev')}</a>
          </div>
        </div>
      </footer>`;
  }

  async function logout() {
    await RifaApi.call('auth.logout', {}, { skipStepUp: true }).catch(() => {});
    RifaApi.setSession(null);
    RifaApi.setPendingMfa(null);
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

  const UI = {
    $app, esc, toast, openModal, closeModal, copyText, showSpinner,
    clearTimers, setTimer, applyPlatformShell, applyBrand,
    renderHeader, renderFooter, renderWaWidget, renderPlatformWa, renderTenantWa,
    navigate, logout
  };
  window.RifaUI = UI;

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

  function isPlatformHost() {
    return (window.RIFAPRO_CONFIG.PLATFORM_HOSTS || []).includes(window.location.hostname.toLowerCase());
  }

  async function router(scrollHash = window.location.hash) {
    clearTimers();
    currentRouteKey = window.location.pathname + window.location.search;
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const customDomain = !isPlatformHost();
    const Pub = window.RifaPublicViews;
    const Adm = window.RifaAdminViews;
    const Mfa = window.RifaMfaUI;
    const showPlatformHome = () => {
      Pub.renderPlatformHome(UI);
      renderPlatformWa();
    };

    if (path === '/login') return Pub.renderLogin(UI);
    if (path === '/mfa/configurar') return Mfa.renderMfaSetup(UI);
    if (path === '/mfa/verificar') return Mfa.renderMfaVerify(UI);
    if (path === '/seguridad') return Mfa.renderSecurityPage(UI);
    if (path === '/platform') return Adm.renderPlatformPanel(UI);
    if (path === '/admin') return Adm.renderAdminPanel(UI);

    if (customDomain) {
      const domain = window.location.hostname.toLowerCase();
      if (path === '/') await Pub.renderStorefront(UI, { domain, customDomainMode: true });
      else if (path === '/checkout') await Pub.renderCheckout(UI, { domain, customDomainMode: true });
      else if (path === '/consultar') await Pub.renderLookup(UI, { domain, customDomainMode: true });
      else if (path === '/historial') await Pub.renderHistory(UI, { domain, customDomainMode: true });
      else if (path === '/terminos') await Pub.renderLegal(UI, { domain, docType: 'terminos', customDomainMode: true });
      else if (path === '/privacidad') await Pub.renderLegal(UI, { domain, docType: 'privacidad', customDomainMode: true });
      else if (path === '/cookies') await Pub.renderLegal(UI, { domain, docType: 'cookies', customDomainMode: true });
      else if (/^\/pedido\/([^/]+)$/.test(path)) await Pub.renderOrder(UI, { domain, orderCode: decodeURIComponent(path.match(/^\/pedido\/([^/]+)$/)[1]), customDomainMode: true });
      else showPlatformHome();
    } else {
      const mOrg = path.match(/^\/o\/([^/]+)(?:\/(.*))?$/);
      if (mOrg) {
        const orgSlug = decodeURIComponent(mOrg[1]);
        const rest = mOrg[2] || '';
        if (!rest) await Pub.renderStorefront(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'checkout') await Pub.renderCheckout(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'consultar') await Pub.renderLookup(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'historial') await Pub.renderHistory(UI, { orgSlug, customDomainMode: false });
        else if (rest === 'terminos') await Pub.renderLegal(UI, { orgSlug, docType: 'terminos', customDomainMode: false });
        else if (rest === 'privacidad') await Pub.renderLegal(UI, { orgSlug, docType: 'privacidad', customDomainMode: false });
        else if (rest === 'cookies') await Pub.renderLegal(UI, { orgSlug, docType: 'cookies', customDomainMode: false });
        else if (/^pedido\/([^/]+)$/.test(rest)) await Pub.renderOrder(UI, { orgSlug, orderCode: decodeURIComponent(rest.match(/^pedido\/([^/]+)$/)[1]), customDomainMode: false });
        else showPlatformHome();
      } else {
        showPlatformHome();
      }
    }

    if (scrollHash) {
      setTimeout(() => scrollToHash(scrollHash), 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  router(window.location.hash);
})();