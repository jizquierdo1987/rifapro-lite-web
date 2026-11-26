(function () {
  const $app = document.getElementById('app');
  const $topbar = document.getElementById('topbar');
  const $footer = document.getElementById('footer');
  const $toast = document.getElementById('toast');
  const $modalBackdrop = document.getElementById('modal-backdrop');
  const $modalTitle = document.getElementById('modal-title');
  const $modalBody = document.getElementById('modal-body');

  document.getElementById('modal-close').onclick = () => $modalBackdrop.classList.add('hidden');
  $modalBackdrop.onclick = (e) => { if (e.target === $modalBackdrop) $modalBackdrop.classList.add('hidden'); };

  let activeTimer = null;
  let toastTimer = null;

  function clearTimers() {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function money(amount, currency = 'USD') {
    const num = Number(amount || 0);
    return `${esc(currency)} ${num.toFixed(2)}`;
  }

  function showToast(msg, isError = false) {
    $toast.textContent = msg;
    $toast.className = 'toast' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.add('hidden'), 4200);
  }

  function openModal(title, html) {
    $modalTitle.textContent = title;
    $modalBody.innerHTML = html;
    $modalBackdrop.classList.remove('hidden');
  }

  function navigate(path) {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    router();
  }

  window.addEventListener('popstate', router);
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-link]');
    if (link) {
      e.preventDefault();
      navigate(link.getAttribute('href'));
    }
  });

  function isPlatformHost() {
    const host = window.location.hostname.toLowerCase();
    return (window.RIFAPRO_CONFIG.PLATFORM_HOSTS || []).includes(host);
  }

  function applyBrand(brand) {
    const root = document.documentElement.style;
    const b = brand || {};
    root.setProperty('--brand-primary', b.primary || '#28d17c');
    root.setProperty('--brand-secondary', b.secondary || '#16a34a');
    root.setProperty('--brand-bg', b.background || '#08110c');
    root.setProperty('--brand-surface', b.surface || '#111f18');
    root.setProperty('--brand-header', b.header || '#07100b');
    root.setProperty('--brand-footer', b.footer || '#07100b');
  }

  function renderTopbar({ title, logoUrl, homePath, links = [] }) {
    document.title = title || window.RIFAPRO_CONFIG.BRAND_NAME;
    $topbar.innerHTML = `
      <div class="topbar-inner">
        <a class="brand-link" href="${esc(homePath || '/')}" data-link>
          ${logoUrl ? `<img class="brand-logo" src="${esc(logoUrl)}" alt="Logo" />` : ''}
          <span>${esc(title || window.RIFAPRO_CONFIG.BRAND_NAME)}</span>
        </a>
        <nav class="nav-links">
          ${links.map((l) => `<a class="btn ${l.primary ? 'btn-primary' : 'btn-ghost'} btn-sm" href="${esc(l.href)}" data-link>${esc(l.label)}</a>`).join('')}
        </nav>
      </div>`;
  }

  function renderFooter(text) {
    $footer.innerHTML = `<div>${esc(text || window.RIFAPRO_CONFIG.BRAND_NAME)} · ${new Date().getFullYear()}</div>`;
  }

  function orgBasePath(orgSlug, customDomainMode) {
    return customDomainMode ? '' : `/o/${encodeURIComponent(orgSlug)}`;
  }

  /* ==================== ENRUTADOR ==================== */

  async function router() {
    clearTimers();
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const customDomainMode = !isPlatformHost();

    if (path === '/login') return renderLogin();
    if (path === '/platform') return renderPlatformPanel();
    if (path === '/admin') return renderAdminPanel();

    // Rutas en dominio propio de un cliente
    if (customDomainMode) {
      const domain = window.location.hostname.toLowerCase();
      if (path === '/') return renderStorefront({ domain, customDomainMode: true });
      if (path === '/consultar') return renderLookup({ domain, customDomainMode: true });
      if (path === '/historial') return renderHistory({ domain, customDomainMode: true });
      const mOrder = path.match(/^\/pedido\/([^/]+)$/);
      if (mOrder) return renderOrderPage({ domain, orderCode: decodeURIComponent(mOrder[1]), customDomainMode: true });
    }

    // Rutas bajo el dominio de la plataforma (/o/:slug/...)
    const mOrg = path.match(/^\/o\/([^/]+)(?:\/(.*))?$/);
    if (mOrg) {
      const orgSlug = decodeURIComponent(mOrg[1]);
      const rest = mOrg[2] || '';
      if (!rest) return renderStorefront({ orgSlug, customDomainMode: false });
      if (rest === 'consultar') return renderLookup({ orgSlug, customDomainMode: false });
      if (rest === 'historial') return renderHistory({ orgSlug, customDomainMode: false });
      const mOrder = rest.match(/^pedido\/([^/]+)$/);
      if (mOrder) return renderOrderPage({ orgSlug, orderCode: decodeURIComponent(mOrder[1]), customDomainMode: false });
    }

    if (path === '/') return renderPlatformHome();

    applyBrand(null);
    renderTopbar({ title: window.RIFAPRO_CONFIG.BRAND_NAME, homePath: '/', links: [{ href: '/login', label: 'Ingresar' }] });
    $app.innerHTML = `<div class="card"><h2>Página no encontrada</h2><p class="muted">Verifica el enlace e inténtalo nuevamente.</p><a href="/" data-link class="btn btn-primary">Volver al inicio</a></div>`;
  }

  /* ==================== 1. PORTADA DE PLATAFORMA ==================== */

  function renderPlatformHome() {
    applyBrand(null);
    const session = RifaApi.getSession();
    const navLinks = session
      ? [
          ...(session.user?.platform_role === 'owner' ? [{ href: '/platform', label: 'Panel Creador' }] : []),
          { href: '/admin', label: 'Mi Panel', primary: true }
        ]
      : [{ href: '/login', label: 'Iniciar sesión', primary: true }];

    renderTopbar({ title: window.RIFAPRO_CONFIG.BRAND_NAME, homePath: '/', links: navLinks });
    renderFooter('Plataforma SaaS Multi-Organización · AppNexo');

    $app.innerHTML = `
      <div class="card hero">
        <div>
          <span class="badge">Multi-SaaS · Multipaís · Cero costo fijo</span>
          <h1 style="margin-top:12px">Lanza sorteos profesionales con tu propia marca</h1>
          <p class="muted">Cada organizador cuenta con su tienda white-label, inventario atómico de boletos en JSON, premios instantáneos verificables con SHA-256, comprobantes privados y consulta segura para compradores.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
            <a href="/login" data-link class="btn btn-primary">Acceder al Panel</a>
            <a href="/o/demo-appnexo" data-link class="btn btn-secondary">Ver Tienda Demo</a>
          </div>
        </div>
        <div class="card" style="margin:0;background:rgba(0,0,0,0.25)">
          <h3>Ir a una organización</h3>
          <p class="muted small">Escribe el identificador (slug) de la organización para abrir su tienda pública.</p>
          <form id="go-org-form">
            <div class="form-group">
              <label>Slug del organizador</label>
              <input id="go-org-slug" placeholder="ej: demo-appnexo" required />
            </div>
            <button class="btn btn-primary btn-block" type="submit">Abrir tienda</button>
          </form>
        </div>
      </div>`;

    document.getElementById('go-org-form').onsubmit = (e) => {
      e.preventDefault();
      const slug = document.getElementById('go-org-slug').value.trim().toLowerCase();
      if (slug) navigate(`/o/${encodeURIComponent(slug)}`);
    };
  }

  /* ==================== 2. STOREFRONT WHITE-LABEL + BOLETOS JSON ==================== */

  async function renderStorefront(ctx) {
    $app.innerHTML = '<div class="spinner"></div>';
    try {
      const data = await RifaApi.call('public.bootstrap', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true });
      const { organization: org, raffle, paymentMethods } = data;
      RifaApi.registerOrgShard(org.slug, org.api_shard_url);
      applyBrand(org.brand);

      const base = orgBasePath(org.slug, ctx.customDomainMode);
      renderTopbar({
        title: org.name,
        logoUrl: org.brand?.logo_url,
        homePath: base || '/',
        links: [
          { href: `${base}/consultar`, label: 'Mis boletos' },
          { href: `${base}/historial`, label: 'Historial' },
          { href: '/login', label: 'Admin' }
        ]
      });
      renderFooter(`${org.name} · Impulsado por AppNexo`);

      if (!raffle) {
        $app.innerHTML = `<div class="card"><h2>${esc(org.name)}</h2><p class="muted">No hay actividades activas publicadas en este momento.</p></div>`;
        return;
      }

      const sold = Number(raffle.counts?.s || 0);
      const total = Number(raffle.total_tickets || 1);
      const pct = Math.min(100, Math.round((sold / total) * 1000) / 10);
      const mainImg = raffle.gallery?.[0]?.image_url || raffle.prizes?.[0]?.image_url || '';
      const allowManual = raffle.assignment_mode !== 'random_unique';
      const requireManual = raffle.assignment_mode === 'selectable_unique';

      const state = {
        packageId: raffle.packages?.[0]?.package_id || '',
        quantity: Number(raffle.packages?.[0]?.quantity || 1),
        subtotal: Number(raffle.packages?.[0]?.price || raffle.ticket_price),
        holdToken: sessionStorage.getItem(`hold_${raffle.raffle_uid}`) || '',
        selectedNumbers: [],
        holdExpiresAt: null,
        gridFrom: Number(raffle.start_number || 0),
        gridLimit: 100
      };

      $app.innerHTML = `
        <section class="card hero">
          <div>
            <span class="badge">${esc(org.event_label || 'Actividad')} #${raffle.event_number} · ${raffle.status === 'active' ? 'Ventas abiertas' : esc(raffle.status)}</span>
            <h1 style="margin-top:10px">${esc(raffle.title)}</h1>
            ${raffle.subtitle ? `<p class="muted">${esc(raffle.subtitle)}</p>` : ''}
            ${raffle.description ? `<p class="small">${esc(raffle.description)}</p>` : ''}
            <div style="margin-top:16px">
              <div style="display:flex;justify-content:space-between;font-size:0.88rem;font-weight:700">
                <span>Progreso: ${pct}%</span>
                <span>${sold} / ${total} boletos</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              <div class="small muted">Valor por boleto: <strong>${money(raffle.ticket_price, org.currency)}</strong> · Disponibles: <strong>${raffle.remainingTargetCapacity}</strong></div>
            </div>
            ${raffle.instantPrizes?.visible ? `
              <div style="margin-top:14px;padding:10px 12px;border-radius:10px;background:rgba(40,209,124,0.1);border:1px solid rgba(40,209,124,0.3)">
                <strong>Premios instantáneos activos:</strong> ${raffle.instantPrizes.wonCount} / ${raffle.instantPrizes.totalCount} encontrados.
                <div class="small muted" style="word-break:break-all">Sello SHA-256: ${esc(raffle.instantPrizes.commitment || '')}</div>
              </div>` : ''}
          </div>
          <div>
            ${mainImg ? `<img class="gallery-main" src="${esc(mainImg)}" alt="${esc(raffle.title)}" />` : `<div class="gallery-main" style="display:flex;align-items:center;justify-content:center;color:var(--text-muted)">Premio principal</div>`}
          </div>
        </section>

        ${raffle.prizes?.length ? `
          <section class="card">
            <h2>Premios de esta actividad</h2>
            <div class="grid-3">
              ${raffle.prizes.map((p) => `
                <div style="border:1px solid var(--border);border-radius:12px;padding:12px">
                  ${p.image_url ? `<img src="${esc(p.image_url)}" style="width:100%;height:140px;object-fit:cover;border-radius:8px;margin-bottom:8px" />` : ''}
                  <strong>${esc(p.name)}</strong>
                  <p class="small muted" style="margin:6px 0 0">${esc(p.description || '')}</p>
                </div>`).join('')}
            </div>
          </section>` : ''}

        ${raffle.status === 'active' && raffle.remainingTargetCapacity > 0 ? `
          <section class="card" id="buy-section">
            <h2>1. Elige tus boletos</h2>
            <div class="pkg-grid" id="pkg-grid">
              ${(raffle.packages || []).map((pkg) => `
                <div class="pkg-card ${pkg.package_id === state.packageId ? 'active' : ''}" data-pkg="${esc(pkg.package_id)}" data-qty="${pkg.quantity}" data-price="${pkg.price}">
                  ${pkg.badge ? `<span class="badge" style="margin-bottom:6px">${esc(pkg.badge)}</span>` : ''}
                  <div style="font-weight:700">${esc(pkg.name)}</div>
                  <div class="pkg-price">${money(pkg.price, org.currency)}</div>
                  <div class="small muted">${pkg.quantity} boleto(s)</div>
                </div>`).join('')}
              <div class="pkg-card ${!state.packageId ? 'active' : ''}" data-pkg="" data-qty="1" data-price="${raffle.ticket_price}">
                <div style="font-weight:700">Cantidad libre</div>
                <div class="pkg-price">${money(raffle.ticket_price, org.currency)}</div>
                <div class="small muted">Por boleto</div>
              </div>
            </div>

            <div id="custom-qty-box" class="form-group ${state.packageId ? 'hidden' : ''}" style="max-width:220px">
              <label>Cantidad de boletos</label>
              <input id="custom-qty" type="number" min="1" max="${Math.min(100, raffle.remainingTargetCapacity)}" value="${state.quantity}" />
            </div>

            ${allowManual ? `
              <div id="ticket-picker-box" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border)">
                <div class="ticket-toolbar">
                  <div>
                    <strong>Selector de números</strong>
                    <span class="small muted" id="hold-status-text"> (${requireManual ? 'Obligatorio elegir' : 'Opcional: elige o deja aleatorio'})</span>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button type="button" id="btn-random-fill" class="btn btn-secondary btn-sm">Completar al azar</button>
                    <button type="button" id="btn-clear-holds" class="btn btn-ghost btn-sm">Liberar selección</button>
                  </div>
                </div>
                <div id="selected-pills" style="margin-bottom:10px"></div>
                <div class="ticket-toolbar">
                  <div style="display:flex;gap:8px;align-items:center">
                    <button type="button" id="grid-prev" class="btn btn-ghost btn-sm">← Anterior</button>
                    <span id="grid-range-label" class="small muted">Cargando...</span>
                    <button type="button" id="grid-next" class="btn btn-ghost btn-sm">Siguiente →</button>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;max-width:220px">
                    <input id="grid-jump" type="number" placeholder="Ir al número..." />
                    <button type="button" id="grid-jump-btn" class="btn btn-secondary btn-sm">Ir</button>
                  </div>
                </div>
                <div id="ticket-grid" class="ticket-grid"></div>
              </div>` : ''}

            <h2 style="margin-top:24px">2. Datos del comprador y pago</h2>
            <form id="checkout-form">
              <div class="grid-2">
                <div class="form-group"><label>Nombres</label><input name="firstName" required minlength="2" /></div>
                <div class="form-group"><label>Apellidos</label><input name="lastName" required minlength="2" /></div>
                <div class="form-group">
                  <label>${org.id_validation_mode === 'EC_CEDULA_RUC' ? 'Cédula o RUC (Ecuador)' : 'Documento de identidad'}</label>
                  <input name="idNumber" required />
                </div>
                <div class="form-group">
                  <label>WhatsApp (${esc(org.phone_prefix || '+593')})</label>
                  <input name="phone" placeholder="${esc(org.phone_prefix || '+593')}..." required />
                </div>
                <div class="form-group"><label>Correo electrónico</label><input name="email" type="email" required /></div>
                <div class="form-group"><label>Ciudad</label><input name="city" required /></div>
                <div class="form-group"><label>Provincia / Estado</label><input name="province" required /></div>
                <div class="form-group"><label>Dirección</label><input name="address" required /></div>
              </div>

              <div class="form-group">
                <label>Método de pago</label>
                <select name="paymentMethodId" required>
                  ${paymentMethods.map((pm) => `<option value="${esc(pm.method_id)}">${esc(pm.name)}${pm.bank_name ? ' — ' + esc(pm.bank_name) : ''}</option>`).join('')}
                </select>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;padding:14px;border-radius:12px;background:rgba(0,0,0,0.25);margin-bottom:14px">
                <div>
                  <div class="small muted">Total a pagar</div>
                  <div id="checkout-total" style="font-size:1.5rem;font-weight:800;color:var(--brand-primary)">${money(state.subtotal, org.currency)}</div>
                </div>
                <button id="btn-submit-order" type="submit" class="btn btn-primary">Reservar mis boletos</button>
              </div>
            </form>
          </section>` : `
          <section class="card">
            <h3>Ventas cerradas</h3>
            <p class="muted">Esta actividad ya no acepta nuevas compras. Puedes revisar tus boletos en la sección <strong>Mis boletos</strong>.</p>
          </section>`}
      `;

      if (raffle.status === 'active' && raffle.remainingTargetCapacity > 0) {
        const updateSummary = () => {
          document.getElementById('checkout-total').textContent = money(state.subtotal, org.currency);
        };

        document.querySelectorAll('.pkg-card').forEach((card) => {
          card.onclick = () => {
            document.querySelectorAll('.pkg-card').forEach((c) => c.classList.remove('active'));
            card.classList.add('active');
            state.packageId = card.dataset.pkg;
            const customBox = document.getElementById('custom-qty-box');
            if (state.packageId) {
              customBox.classList.add('hidden');
              state.quantity = Number(card.dataset.qty);
              state.subtotal = Number(card.dataset.price);
            } else {
              customBox.classList.remove('hidden');
              const q = Math.max(1, Number(document.getElementById('custom-qty').value || 1));
              state.quantity = q;
              state.subtotal = q * Number(raffle.ticket_price);
            }
            updateSummary();
          };
        });

        const customQty = document.getElementById('custom-qty');
        if (customQty) {
          customQty.oninput = () => {
            const q = Math.max(1, Math.min(100, Number(customQty.value || 1)));
            state.quantity = q;
            state.subtotal = q * Number(raffle.ticket_price);
            updateSummary();
          };
        }

        if (allowManual) {
          const renderSelectedPills = () => {
            const $pills = document.getElementById('selected-pills');
            if (!state.selectedNumbers.length) {
              $pills.innerHTML = `<span class="small muted">Ningún número preseleccionado todavía.</span>`;
              return;
            }
            $pills.innerHTML = `<div class="small muted">Seleccionados (${state.selectedNumbers.length}/${state.quantity}):</div>` +
              state.selectedNumbers.map((n) => `<span class="tk-pill">${String(n).padStart(raffle.number_width, '0')}</span>`).join('');
          };

          const startHoldCountdown = () => {
            clearTimers();
            const $status = document.getElementById('hold-status-text');
            if (!state.holdExpiresAt || !state.selectedNumbers.length) return;
            activeTimer = setInterval(() => {
              const sec = Math.max(0, Math.floor((new Date(state.holdExpiresAt).getTime() - Date.now()) / 1000));
              if (sec <= 0) {
                clearTimers();
                state.selectedNumbers = [];
                state.holdExpiresAt = null;
                renderSelectedPills();
                $status.textContent = ' (Tu preselección expiró; vuelve a elegir)';
                loadGrid();
              } else {
                const m = Math.floor(sec / 60);
                const s = String(sec % 60).padStart(2, '0');
                $status.textContent = ` · Retenidos por ${m}:${s}`;
              }
            }, 1000);
          };

          const loadGrid = async () => {
            const $grid = document.getElementById('ticket-grid');
            $grid.innerHTML = '<div class="small muted">Cargando boletos...</div>';
            try {
              const avail = await RifaApi.call('public.tickets', {
                orgSlug: org.slug,
                raffleUid: raffle.raffle_uid,
                from: state.gridFrom,
                limit: state.gridLimit,
                holdToken: state.holdToken || undefined
              }, { skipAuth: true });

              state.selectedNumbers = avail.myHeldNumbers || [];
              state.holdExpiresAt = avail.myHoldExpiresAt || null;
              renderSelectedPills();
              startHoldCountdown();

              const endNum = avail.items.length ? avail.items[avail.items.length - 1].n : avail.from;
              document.getElementById('grid-range-label').textContent = `Números ${avail.from} – ${endNum}`;
              document.getElementById('grid-prev').disabled = state.gridFrom <= avail.start;
              document.getElementById('grid-next').disabled = !avail.hasMore;

              $grid.innerHTML = avail.items.map((it) => {
                const cls = it.s === 'mine' ? 'tk-mine' : (it.s === '0' ? '' : 'tk-taken');
                const dis = it.s !== '0' && it.s !== 'mine' ? 'disabled' : '';
                return `<button type="button" class="tk-btn ${cls}" data-num="${it.n}" ${dis}>${esc(it.d)}</button>`;
              }).join('');

              $grid.querySelectorAll('.tk-btn:not(:disabled)').forEach((btn) => {
                btn.onclick = async () => {
                  const num = Number(btn.dataset.num);
                  let next = [...state.selectedNumbers];
                  if (next.includes(num)) next = next.filter((x) => x !== num);
                  else {
                    if (next.length >= state.quantity) {
                      showToast(`Ya elegiste ${state.quantity} boleto(s). Cambia de paquete o quita un número.`, true);
                      return;
                    }
                    next.push(num);
                  }
                  try {
                    const res = await RifaApi.call('public.hold.replace', {
                      orgSlug: org.slug,
                      raffleUid: raffle.raffle_uid,
                      numbers: next,
                      holdToken: state.holdToken || undefined
                    }, { skipAuth: true });
                    state.holdToken = res.holdToken;
                    sessionStorage.setItem(`hold_${raffle.raffle_uid}`, res.holdToken);
                    state.selectedNumbers = res.heldNumbers;
                    state.holdExpiresAt = res.expiresAt;
                    if (res.rejectedNumbers?.length) showToast('Algunos números acababan de ocuparse.', true);
                    loadGrid();
                  } catch (err) {
                    showToast(err.message, true);
                  }
                };
              });
            } catch (err) {
              $grid.innerHTML = `<div class="small muted">${esc(err.message)}</div>`;
            }
          };

          document.getElementById('grid-prev').onclick = () => {
            state.gridFrom = Math.max(Number(raffle.start_number || 0), state.gridFrom - state.gridLimit);
            loadGrid();
          };
          document.getElementById('grid-next').onclick = () => {
            state.gridFrom += state.gridLimit;
            loadGrid();
          };
          document.getElementById('grid-jump-btn').onclick = () => {
            const val = Number(document.getElementById('grid-jump').value);
            if (!isNaN(val)) {
              state.gridFrom = Math.max(Number(raffle.start_number || 0), Math.floor(val / state.gridLimit) * state.gridLimit);
              loadGrid();
            }
          };
          document.getElementById('btn-random-fill').onclick = async () => {
            try {
              const res = await RifaApi.call('public.hold.randomFill', {
                orgSlug: org.slug,
                raffleUid: raffle.raffle_uid,
                numbers: state.selectedNumbers,
                targetCount: state.quantity,
                holdToken: state.holdToken || undefined
              }, { skipAuth: true });
              state.holdToken = res.holdToken;
              sessionStorage.setItem(`hold_${raffle.raffle_uid}`, res.holdToken);
              state.selectedNumbers = res.heldNumbers;
              state.holdExpiresAt = res.expiresAt;
              loadGrid();
            } catch (err) { showToast(err.message, true); }
          };
          document.getElementById('btn-clear-holds').onclick = async () => {
            if (!state.holdToken) return;
            await RifaApi.call('public.hold.release', { orgSlug: org.slug, raffleUid: raffle.raffle_uid, holdToken: state.holdToken }, { skipAuth: true }).catch(() => {});
            state.selectedNumbers = [];
            state.holdExpiresAt = null;
            loadGrid();
          };

          loadGrid();
        }

        document.getElementById('checkout-form').onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btn-submit-order');
          if (requireManual && state.selectedNumbers.length !== state.quantity) {
            showToast(`Debes seleccionar exactamente ${state.quantity} boleto(s) antes de continuar.`, true);
            return;
          }
          if (state.selectedNumbers.length > 0 && state.selectedNumbers.length !== state.quantity) {
            showToast(`Seleccionaste ${state.selectedNumbers.length} de ${state.quantity} boletos. Completa la selección o libérala.`, true);
            return;
          }

          btn.disabled = true;
          btn.textContent = 'Reservando...';
          try {
            const fd = new FormData(e.target);
            const created = await RifaApi.call('public.order.create', {
              orgSlug: org.slug,
              raffleUid: raffle.raffle_uid,
              packageId: state.packageId || null,
              quantity: state.quantity,
              selectedTicketNumbers: state.selectedNumbers,
              ticketHoldToken: state.holdToken || null,
              paymentMethodId: fd.get('paymentMethodId'),
              customer: {
                firstName: fd.get('firstName'),
                lastName: fd.get('lastName'),
                idNumber: fd.get('idNumber'),
                phone: fd.get('phone'),
                email: fd.get('email'),
                city: fd.get('city'),
                province: fd.get('province'),
                address: fd.get('address')
              }
            }, { skipAuth: true });

            sessionStorage.removeItem(`hold_${raffle.raffle_uid}`);
            showToast('¡Pedido reservado! Sube tu comprobante.');
            navigate(`${base}/pedido/${encodeURIComponent(created.orderCode)}`);
          } catch (err) {
            showToast(err.message, true);
            btn.disabled = false;
            btn.textContent = 'Reservar mis boletos';
          }
        };
      }
    } catch (err) {
      applyBrand(null);
      renderTopbar({ title: window.RIFAPRO_CONFIG.BRAND_NAME, homePath: '/' });
      $app.innerHTML = `<div class="card"><h2>No disponible</h2><p class="muted">${esc(err.message)}</p></div>`;
    }
  }

  /* ==================== 3. ESTADO DEL PEDIDO + COMPROBANTE + WHATSAPP ==================== */

  async function renderOrderPage(ctx) {
    $app.innerHTML = '<div class="spinner"></div>';
    try {
      const [boot, order] = await Promise.all([
        RifaApi.call('public.bootstrap', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true }),
        RifaApi.call('public.order.get', { orgSlug: ctx.orgSlug, domain: ctx.domain, orderCode: ctx.orderCode }, { skipAuth: true })
      ]);
      const org = boot.organization;
      applyBrand(org.brand);
      const base = orgBasePath(org.slug, ctx.customDomainMode);
      renderTopbar({
        title: org.name,
        logoUrl: org.brand?.logo_url,
        homePath: base || '/',
        links: [{ href: base || '/', label: 'Volver a la rifa' }, { href: `${base}/consultar`, label: 'Mis boletos' }]
      });

      const statusLabels = {
        pending_payment: ['Pendiente de pago', 'badge-warn'],
        payment_uploaded: ['Comprobante en revisión', 'badge-warn'],
        paid: ['Pago aprobado · Boletos confirmados', ''],
        cancelled: ['Pedido cancelado', 'badge-danger'],
        expired: ['Reserva expirada', 'badge-danger']
      };
      const [stText, stCls] = statusLabels[order.status] || [order.status, 'badge-neutral'];
      const pm = order.paymentMethod;

      const waDigits = String(order.whatsapp || '').replace(/\D/g, '');
      const waMsg = encodeURIComponent(
        `Hola ${org.name}, acabo de reservar el pedido ${order.order_code} (${order.quantity} boletos: ${order.ticket_numbers.join(', ')}) por ${order.currency} ${Number(order.subtotal).toFixed(2)}.`
      );
      const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${waMsg}` : '';

      $app.innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div>
              <div class="small muted">Código de pedido</div>
              <h1 style="margin:2px 0">${esc(order.order_code)}</h1>
            </div>
            <span class="badge ${stCls}">${esc(stText)}</span>
          </div>
          <p class="muted small">${esc(order.raffle_title)} · Total: <strong>${money(order.subtotal, order.currency)}</strong></p>

          <div style="margin:14px 0">
            <div class="small muted">Tus boletos (${order.quantity}):</div>
            <div>${order.ticket_numbers.map((t) => `<span class="tk-pill">${esc(t)}</span>`).join('')}</div>
          </div>

          ${pm ? `
            <div class="card" style="background:rgba(0,0,0,0.22);margin-top:16px">
              <h3>Datos para realizar tu pago (${esc(pm.name)})</h3>
              ${pm.bank_name ? `<div class="small"><strong>Banco:</strong> ${esc(pm.bank_name)} (${esc(pm.account_type || '')})</div>` : ''}
              ${pm.account_number ? `<div class="small"><strong>Cuenta:</strong> ${esc(pm.account_number)}</div>` : ''}
              ${pm.holder_name ? `<div class="small"><strong>Titular:</strong> ${esc(pm.holder_name)} ${pm.holder_id ? '(' + esc(pm.holder_id) + ')' : ''}</div>` : ''}
              ${pm.payment_url ? `<div style="margin-top:10px"><a class="btn btn-primary btn-sm" href="${esc(pm.payment_url)}" target="_blank" rel="noopener">Abrir enlace de pago</a></div>` : ''}
              ${pm.qr_url ? `<div style="margin-top:10px"><img src="${esc(pm.qr_url)}" style="max-width:200px;border-radius:10px" /></div>` : ''}
            </div>` : ''}

          ${['pending_payment', 'payment_uploaded'].includes(order.status) ? `
            <div class="card" style="margin-top:16px">
              <h3>${order.has_proof ? 'Actualizar comprobante enviado' : 'Subir comprobante de pago'}</h3>
              <form id="proof-form">
                <div class="grid-2">
                  <div class="form-group">
                    <label>Número de referencia / comprobante</label>
                    <input name="reference" value="${esc(order.payment_ref || '')}" required minlength="3" />
                  </div>
                  <div class="form-group">
                    <label>Foto del comprobante o PDF (máx. 4 MB)</label>
                    <input name="proofFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required />
                  </div>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap">
                  <button id="btn-upload-proof" class="btn btn-primary" type="submit">Enviar comprobante</button>
                  ${waUrl ? `<a class="btn btn-whatsapp" href="${waUrl}" target="_blank" rel="noopener">Notificar por WhatsApp</a>` : ''}
                </div>
              </form>
            </div>` : (waUrl ? `<a class="btn btn-whatsapp" href="${waUrl}" target="_blank" rel="noopener">Contactar por WhatsApp</a>` : '')}
        </div>`;

      const form = document.getElementById('proof-form');
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btn-upload-proof');
          btn.disabled = true;
          btn.textContent = 'Subiendo comprobante...';
          try {
            const fd = new FormData(form);
            const file = fd.get('proofFile');
            const encoded = await RifaApi.fileToOptimizedBase64(file);
            await RifaApi.call('public.order.proof', {
              orgSlug: org.slug,
              orderCode: order.order_code,
              reference: fd.get('reference'),
              fileBase64: encoded.fileBase64,
              mimeType: encoded.mimeType
            }, { skipAuth: true });
            showToast('Comprobante recibido. El organizador validará tu pago.');
            renderOrderPage(ctx);
          } catch (err) {
            showToast(err.message, true);
            btn.disabled = false;
            btn.textContent = 'Enviar comprobante';
          }
        };
      }
    } catch (err) {
      $app.innerHTML = `<div class="card"><h2>Error</h2><p class="muted">${esc(err.message)}</p></div>`;
    }
  }

  /* ==================== 4. CONSULTA PROTEGIDA Y HISTORIAL ==================== */

  async function renderLookup(ctx) {
    $app.innerHTML = '<div class="spinner"></div>';
    const boot = await RifaApi.call('public.bootstrap', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true });
    const org = boot.organization;
    applyBrand(org.brand);
    const base = orgBasePath(org.slug, ctx.customDomainMode);
    renderTopbar({
      title: org.name, logoUrl: org.brand?.logo_url, homePath: base || '/',
      links: [{ href: base || '/', label: 'Volver a la rifa' }, { href: `${base}/historial`, label: 'Historial' }]
    });

    $app.innerHTML = `
      <div class="card" style="max-width:560px;margin:0 auto">
        <h2>Consultar mis boletos</h2>
        <p class="muted small">Por seguridad, solo se muestran pedidos pagados que coincidan con tu correo y los últimos 4 dígitos de tu documento.</p>
        <form id="lookup-form">
          <div class="form-group"><label>Correo electrónico</label><input name="email" type="email" required /></div>
          <div class="form-group"><label>Últimos 4 dígitos de cédula / documento</label><input name="documentLast4" maxlength="4" minlength="4" required /></div>
          <button class="btn btn-primary btn-block" type="submit">Buscar mis boletos</button>
        </form>
        <div id="lookup-results" style="margin-top:18px"></div>
      </div>`;

    document.getElementById('lookup-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const $out = document.getElementById('lookup-results');
      $out.innerHTML = '<div class="spinner"></div>';
      try {
        const res = await RifaApi.call('public.lookup', {
          orgSlug: org.slug,
          email: fd.get('email'),
          documentLast4: fd.get('documentLast4')
        }, { skipAuth: true });
        if (!res.orders.length) {
          $out.innerHTML = `<p class="muted">No encontramos pedidos aprobados con esos datos.</p>`;
          return;
        }
        $out.innerHTML = res.orders.map((o) => `
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:10px">
            <strong>${esc(o.raffle_title)}</strong> · <span class="small muted">${esc(o.order_code)}</span>
            <div style="margin-top:8px">${o.tickets.map((t) => `<span class="tk-pill">${esc(t)}</span>`).join('')}</div>
          </div>`).join('');
      } catch (err) {
        $out.innerHTML = `<p style="color:#f87171">${esc(err.message)}</p>`;
      }
    };
  }

  async function renderHistory(ctx) {
    $app.innerHTML = '<div class="spinner"></div>';
    const [boot, hist] = await Promise.all([
      RifaApi.call('public.bootstrap', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true }),
      RifaApi.call('public.history', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true })
    ]);
    const org = boot.organization;
    applyBrand(org.brand);
    const base = orgBasePath(org.slug, ctx.customDomainMode);
    renderTopbar({
      title: org.name, logoUrl: org.brand?.logo_url, homePath: base || '/',
      links: [{ href: base || '/', label: 'Actividad actual' }, { href: `${base}/consultar`, label: 'Mis boletos' }]
    });

    $app.innerHTML = `
      <div class="card">
        <h2>Ganadores publicados</h2>
        ${hist.winners.length ? `<div class="grid-3">${hist.winners.map((w) => `
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px">
            <span class="tk-pill">#${esc(w.ticket_number)}</span>
            <h3 style="margin-top:8px">${esc(w.public_name)}</h3>
            <div class="small muted">${esc([w.city, w.province].filter(Boolean).join(', '))}</div>
            ${w.evidence_public && w.evidence_url ? `<a class="small" href="${esc(w.evidence_url)}" target="_blank" rel="noopener">Ver evidencia de entrega →</a>` : ''}
          </div>`).join('')}</div>` : '<p class="muted">Todavía no hay ganadores publicados.</p>'}
      </div>
      <div class="card">
        <h2>Historial de actividades</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>#</th><th>Actividad</th><th>Estado</th><th>Vendidos</th></tr></thead>
          <tbody>${hist.raffles.map((r) => `<tr><td>${r.event_number}</td><td>${esc(r.title)}</td><td>${esc(r.status)}</td><td>${r.sold_count} / ${r.total_tickets}</td></tr>`).join('')}</tbody>
        </table></div>
      </div>`;
  }

  /* ==================== 5. LOGIN ==================== */

  function renderLogin() {
    applyBrand(null);
    renderTopbar({ title: window.RIFAPRO_CONFIG.BRAND_NAME, homePath: '/' });
    $app.innerHTML = `
      <div class="card" style="max-width:440px;margin:30px auto">
        <h2>Iniciar sesión</h2>
        <p class="muted small">Accede como propietario de plataforma, organizador o colaborador.</p>
        <form id="login-form">
          <div class="form-group"><label>Correo electrónico</label><input name="email" type="email" required /></div>
          <div class="form-group"><label>Contraseña</label><input name="password" type="password" required /></div>
          <button id="btn-login" class="btn btn-primary btn-block" type="submit">Entrar</button>
        </form>
      </div>`;

    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-login');
      btn.disabled = true;
      try {
        const fd = new FormData(e.target);
        const res = await RifaApi.call('auth.login', { email: fd.get('email'), password: fd.get('password') }, { skipAuth: true });
        RifaApi.setSession(res);
        showToast(`Bienvenido, ${res.user.display_name}`);
        if (res.user.platform_role === 'owner' && !res.activeOrg) navigate('/platform');
        else navigate('/admin');
      } catch (err) {
        showToast(err.message, true);
        btn.disabled = false;
      }
    };
  }

  /* ==================== 6. PANEL DEL CREADOR (PLATFORM_OWNER) ==================== */

  async function renderPlatformPanel() {
    const session = RifaApi.getSession();
    if (!session) return navigate('/login');
    applyBrand(null);
    renderTopbar({
      title: 'Panel Creador · RifaPro',
      homePath: '/',
      links: [{ href: '/admin', label: 'Panel Organización' }]
    });
    $app.innerHTML = '<div class="spinner"></div>';

    try {
      const data = await RifaApi.call('platform.dashboard');
      $app.innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div><h2>Organizaciones SaaS (${data.organizations.length})</h2><p class="muted small">Cada nueva organización provisiona automáticamente su Google Sheet y carpetas en Drive.</p></div>
            <button id="btn-logout" class="btn btn-ghost btn-sm">Cerrar sesión</button>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Organización</th><th>País / Moneda</th><th>Plan</th><th>Estado</th><th>Tienda</th><th>Acciones</th></tr></thead>
            <tbody>
              ${data.organizations.map((o) => `
                <tr>
                  <td><strong>${esc(o.name)}</strong><div class="small muted">${esc(o.email)}</div></td>
                  <td>${esc(o.country_code)} · ${esc(o.currency)}</td>
                  <td>${esc(o.plan_code)}</td>
                  <td><span class="badge ${o.status === 'active' ? '' : 'badge-danger'}">${esc(o.status)}</span></td>
                  <td><a href="/o/${esc(o.slug)}" data-link>/o/${esc(o.slug)}</a></td>
                  <td>
                    <button class="btn btn-secondary btn-sm btn-toggle-org" data-org="${esc(o.org_id)}" data-next="${o.status === 'active' ? 'suspended' : 'active'}">
                      ${o.status === 'active' ? 'Suspender' : 'Activar'}
                    </button>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table></div>
        </div>

        <div class="card">
          <h3>Provisionar nueva organización</h3>
          <form id="new-org-form">
            <div class="grid-3">
              <div class="form-group"><label>Nombre comercial</label><input name="name" required /></div>
              <div class="form-group"><label>Correo del Owner</label><input name="ownerEmail" type="email" required /></div>
              <div class="form-group"><label>Contraseña inicial</label><input name="ownerPassword" required minlength="8" /></div>
              <div class="form-group">
                <label>Plan</label>
                <select name="planCode">${data.plans.map((p) => `<option value="${esc(p.plan_code)}">${esc(p.name)} ($${p.monthly_price})</option>`).join('')}</select>
              </div>
              <div class="form-group"><label>País (ISO)</label><input name="countryCode" value="EC" required /></div>
              <div class="form-group"><label>Moneda</label><input name="currency" value="USD" required /></div>
              <div class="form-group"><label>Prefijo WhatsApp</label><input name="phonePrefix" value="+593" /></div>
              <div class="form-group"><label>Subdominio / Dominio propio (opcional)</label><input name="customDomain" placeholder="cliente.appnexo.dev" /></div>
            </div>
            <button id="btn-create-org" class="btn btn-primary" type="submit">Crear organización + Sheet aislado</button>
          </form>
        </div>`;

      document.getElementById('btn-logout').onclick = async () => {
        await RifaApi.call('auth.logout').catch(() => {});
        RifaApi.setSession(null);
        navigate('/login');
      };

      document.querySelectorAll('.btn-toggle-org').forEach((btn) => {
        btn.onclick = async () => {
          try {
            await RifaApi.call('platform.org.update', { orgId: btn.dataset.org, status: btn.dataset.next });
            showToast('Estado actualizado.');
            renderPlatformPanel();
          } catch (err) { showToast(err.message, true); }
        };
      });

      document.getElementById('new-org-form').onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btn-create-org');
        btn.disabled = true;
        btn.textContent = 'Provisionando Sheet y carpetas en Drive...';
        try {
          const fd = new FormData(e.target);
          const created = await RifaApi.call('platform.org.create', Object.fromEntries(fd.entries()));
          showToast(`Organización /o/${created.slug} creada correctamente.`);
          renderPlatformPanel();
        } catch (err) {
          showToast(err.message, true);
          btn.disabled = false;
          btn.textContent = 'Crear organización + Sheet aislado';
        }
      };
    } catch (err) {
      showToast(err.message, true);
      navigate('/login');
    }
  }

  /* ==================== 7. PANEL DE ORGANIZACIÓN Y COLABORADORES ==================== */

  async function renderAdminPanel(activeTab = 'orders') {
    const session = RifaApi.getSession();
    if (!session) return navigate('/login');
    applyBrand(null);

    const navLinks = [];
    if (session.user?.platform_role === 'owner') navLinks.push({ href: '/platform', label: 'Panel Creador' });
    renderTopbar({ title: 'Panel Organizador · RifaPro', homePath: '/', links: navLinks });
    $app.innerHTML = '<div class="spinner"></div>';

    try {
      const orgId = session.activeOrg?.org_id || session.memberships?.[0]?.org_id || '';
      const dash = await RifaApi.call('admin.dashboard', { orgId });
      const org = dash.organization;
      const role = dash.role;
      const canOperate = ['operator', 'admin', 'owner'].includes(role);
      const canAdmin = ['admin', 'owner'].includes(role);
      const isOwner = role === 'owner';

      $app.innerHTML = `
        <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h2 style="margin:0">${esc(org.name)} <span class="badge">${esc(role)}</span></h2>
            <div class="small muted">Tienda pública: <a href="/o/${esc(org.slug)}" data-link>/o/${esc(org.slug)}</a> · Plan: ${esc(org.plan_code)}</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            ${(session.memberships?.length > 1) ? `
              <select id="org-switcher" style="width:auto">
                ${session.memberships.map((m) => `<option value="${esc(m.org_id)}" ${m.org_id === org.org_id ? 'selected' : ''}>${esc(m.name)} (${esc(m.role)})</option>`).join('')}
              </select>` : ''}
            <button id="admin-logout" class="btn btn-ghost btn-sm">Salir</button>
          </div>
        </div>

        <div class="tabs">
          <button class="btn ${activeTab === 'orders' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-tab="orders">Pedidos (${dash.orders.length})</button>
          <button class="btn ${activeTab === 'raffles' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-tab="raffles">Rifas (${dash.raffles.length})</button>
          ${canAdmin ? `<button class="btn ${activeTab === 'brand' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-tab="brand">Marca y Tienda</button>` : ''}
          ${canAdmin ? `<button class="btn ${activeTab === 'team' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-tab="team">Equipo</button>` : ''}
        </div>
        <div id="admin-tab-body"></div>`;

      document.getElementById('admin-logout').onclick = async () => {
        await RifaApi.call('auth.logout').catch(() => {});
        RifaApi.setSession(null);
        navigate('/login');
      };

      const switcher = document.getElementById('org-switcher');
      if (switcher) {
        switcher.onchange = async () => {
          const res = await RifaApi.call('auth.switchOrg', { orgId: switcher.value });
          session.activeOrg = res.activeOrg;
          RifaApi.setSession(session);
          renderAdminPanel(activeTab);
        };
      }

      document.querySelectorAll('[data-tab]').forEach((b) => {
        b.onclick = () => renderAdminPanel(b.dataset.tab);
      });

      const $body = document.getElementById('admin-tab-body');

      if (activeTab === 'orders') {
        $body.innerHTML = `<div class="card"><div class="table-wrap"><table>
          <thead><tr><th>Pedido</th><th>Comprador</th><th>Boletos</th><th>Total</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            ${dash.orders.map((o) => `
              <tr>
                <td><strong>${esc(o.order_code)}</strong><div class="small muted">Ref: ${esc(o.payment_ref || '—')}</div></td>
                <td>${esc(o.customer.name)}<div class="small muted">${esc(o.customer.phone)} · ${esc(o.customer.email)}</div></td>
                <td class="small">${esc(o.tickets.join(', '))}</td>
                <td>${money(o.subtotal, o.currency)}</td>
                <td><span class="badge ${o.status === 'paid' ? '' : (o.status === 'payment_uploaded' ? 'badge-warn' : 'badge-neutral')}">${esc(o.status)}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap">
                  ${o.has_proof ? `<button class="btn btn-ghost btn-sm btn-view-proof" data-code="${esc(o.order_code)}">Comprobante</button>` : ''}
                  ${canOperate && ['pending_payment', 'payment_uploaded'].includes(o.status) ? `
                    <button class="btn btn-primary btn-sm btn-order-act" data-code="${esc(o.order_code)}" data-dec="approve">Aprobar</button>
                    <button class="btn btn-danger btn-sm btn-order-act" data-code="${esc(o.order_code)}" data-dec="cancel">Cancelar</button>` : ''}
                </td>
              </tr>`).join('')}
          </tbody>
        </table></div></div>`;

        $body.querySelectorAll('.btn-view-proof').forEach((b) => {
          b.onclick = async () => {
            try {
              const p = await RifaApi.call('admin.order.proof', { orgId: org.org_id, orderCode: b.dataset.code });
              const html = p.mimeType === 'application/pdf'
                ? `<iframe src="${p.dataUrl}" style="width:100%;height:70vh;border:0"></iframe>`
                : `<img src="${p.dataUrl}" alt="Comprobante" />`;
              openModal(`Comprobante ${p.orderCode}`, html);
            } catch (err) { showToast(err.message, true); }
          };
        });

        $body.querySelectorAll('.btn-order-act').forEach((b) => {
          b.onclick = async () => {
            if (!confirm(`¿Confirmas ${b.dataset.dec === 'approve' ? 'APROBAR' : 'CANCELAR'} el pedido ${b.dataset.code}?`)) return;
            b.disabled = true;
            try {
              const res = await RifaApi.call('admin.order.review', { orgId: org.org_id, orderCode: b.dataset.code, decision: b.dataset.dec });
              showToast(res.instantAwards?.length ? `Aprobado + ¡${res.instantAwards.length} premio(s) instantáneo(s)!` : `Pedido ${res.status}.`);
              renderAdminPanel('orders');
            } catch (err) { showToast(err.message, true); b.disabled = false; }
          };
        });
      }

      if (activeTab === 'raffles') {
        $body.innerHTML = `
          <div class="card">
            <h3>Actividades existentes</h3>
            <div class="table-wrap"><table>
              <thead><tr><th>#</th><th>Título</th><th>Modo boletos</th><th>Progreso</th><th>Estado</th></tr></thead>
              <tbody>${dash.raffles.map((r) => `<tr><td>${r.event_number}</td><td><strong>${esc(r.title)}</strong><div class="small muted">${esc(r.raffle_uid)}</div></td><td>${esc(r.assignment_mode)}</td><td>${r.sold_count || 0} / ${r.total_tickets}</td><td><span class="badge">${esc(r.status)}</span></td></tr>`).join('')}</tbody>
            </table></div>
          </div>
          ${canAdmin ? `
            <div class="card">
              <h3>Crear nueva rifa (genera archivo JSON de boletos)</h3>
              <form id="new-raffle-form">
                <div class="grid-3">
                  <div class="form-group"><label>Título</label><input name="title" required /></div>
                  <div class="form-group"><label>Subtítulo</label><input name="subtitle" /></div>
                  <div class="form-group"><label>Nombre del premio principal</label><input name="prizeName" required /></div>
                  <div class="form-group"><label>Precio del boleto (${esc(org.currency)})</label><input name="ticketPrice" type="number" step="0.01" min="0.1" value="2" required /></div>
                  <div class="form-group"><label>Total de boletos</label><input name="totalTickets" type="number" min="10" max="50000" value="1000" required /></div>
                  <div class="form-group">
                    <label>Asignación de números</label>
                    <select name="assignmentMode">
                      <option value="mixed_unique">Mixto (elegir o aleatorio)</option>
                      <option value="random_unique">Solo aleatorio</option>
                      <option value="selectable_unique">Solo selección manual</option>
                    </select>
                  </div>
                  <div class="form-group"><label>WhatsApp de soporte</label><input name="whatsapp" placeholder="5939..." /></div>
                  <div class="form-group"><label>Número inicial</label><input name="startNumber" type="number" value="0" /></div>
                  <div class="form-group"><label style="margin-top:26px"><input name="setAsFeatured" type="checkbox" checked /> Mostrar como rifa principal</label></div>
                </div>
                <button id="btn-create-raffle" class="btn btn-primary" type="submit">Crear rifa</button>
              </form>
            </div>` : ''}`;

        const rfForm = document.getElementById('new-raffle-form');
        if (rfForm) {
          rfForm.onsubmit = async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btn-create-raffle');
            btn.disabled = true;
            try {
              const fd = new FormData(rfForm);
              const payload = Object.fromEntries(fd.entries());
              payload.orgId = org.org_id;
              payload.setAsFeatured = fd.get('setAsFeatured') === 'on';
              await RifaApi.call('admin.raffle.create', payload);
              showToast('Rifa y archivo JSON creados.');
              renderAdminPanel('raffles');
            } catch (err) { showToast(err.message, true); btn.disabled = false; }
          };
        }
      }

      if (activeTab === 'brand' && canAdmin) {
        const b = org.brand || {};
        $body.innerHTML = `
          <div class="card">
            <h3>Identidad White-Label</h3>
            <form id="brand-form">
              <div class="grid-3">
                <div class="form-group"><label>Color primario</label><input name="primary" type="color" value="${esc(b.primary || '#28d17c')}" /></div>
                <div class="form-group"><label>Fondo general</label><input name="background" type="color" value="${esc(b.background || '#08110c')}" /></div>
                <div class="form-group"><label>Tarjetas (Surface)</label><input name="surface" type="color" value="${esc(b.surface || '#111f18')}" /></div>
                <div class="form-group"><label>Encabezado</label><input name="header" type="color" value="${esc(b.header || '#07100b')}" /></div>
                <div class="form-group"><label>Pie de página</label><input name="footer" type="color" value="${esc(b.footer || '#07100b')}" /></div>
                <div class="form-group"><label>Logo (JPG/PNG/WEBP)</label><input id="brand-logo-file" type="file" accept="image/*" /></div>
              </div>
              <button class="btn btn-primary" type="submit">Guardar marca</button>
            </form>
          </div>`;

        document.getElementById('brand-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const fd = new FormData(e.target);
            const brand = {
              primary: fd.get('primary'),
              background: fd.get('background'),
              surface: fd.get('surface'),
              header: fd.get('header'),
              footer: fd.get('footer')
            };
            const logoFile = document.getElementById('brand-logo-file').files[0];
            if (logoFile) {
              const enc = await RifaApi.fileToOptimizedBase64(logoFile);
              const up = await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'brand-logo', ...enc });
              brand.logo_file_id = up.fileId;
            }
            await RifaApi.call('admin.org.update', { orgId: org.org_id, brand });
            showToast('Marca actualizada.');
          } catch (err) { showToast(err.message, true); }
        };
      }

      if (activeTab === 'team' && canAdmin) {
        const team = await RifaApi.call('admin.team.list', { orgId: org.org_id });
        $body.innerHTML = `
          <div class="card">
            <h3>Equipo (${team.members.length} / ${team.maxTeamMembers})</h3>
            <div class="table-wrap"><table>
              <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Acciones</th></tr></thead>
              <tbody>${team.members.map((m) => `
                <tr>
                  <td>${esc(m.display_name)}</td>
                  <td>${esc(m.email)}</td>
                  <td><span class="badge">${esc(m.role)}</span></td>
                  <td>${isOwner && m.role !== 'owner' ? `<button class="btn btn-danger btn-sm btn-rm-mem" data-id="${esc(m.membership_id)}">Quitar</button>` : '—'}</td>
                </tr>`).join('')}</tbody>
            </table></div>
          </div>
          ${isOwner ? `
            <div class="card">
              <h3>Agregar colaborador</h3>
              <form id="team-add-form">
                <div class="grid-3">
                  <div class="form-group"><label>Nombre</label><input name="displayName" required /></div>
                  <div class="form-group"><label>Correo</label><input name="email" type="email" required /></div>
                  <div class="form-group">
                    <label>Rol</label>
                    <select name="role">
                      <option value="operator">Operador (aprueba/cancela pagos)</option>
                      <option value="admin">Admin (crea rifas y edita marca)</option>
                      <option value="viewer">Solo lectura</option>
                    </select>
                  </div>
                </div>
                <button class="btn btn-primary" type="submit">Agregar al equipo</button>
              </form>
            </div>` : ''}`;

        $body.querySelectorAll('.btn-rm-mem').forEach((b) => {
          b.onclick = async () => {
            if (!confirm('¿Quitar a este colaborador?')) return;
            await RifaApi.call('admin.team.remove', { orgId: org.org_id, membershipId: b.dataset.id });
            showToast('Colaborador eliminado.');
            renderAdminPanel('team');
          };
        });

        const tForm = document.getElementById('team-add-form');
        if (tForm) {
          tForm.onsubmit = async (e) => {
            e.preventDefault();
            try {
              const fd = new FormData(tForm);
              const added = await RifaApi.call('admin.team.add', {
                orgId: org.org_id,
                displayName: fd.get('displayName'),
                email: fd.get('email'),
                role: fd.get('role')
              });
              if (added.tempPassword) {
                openModal('Colaborador creado', `<p>Entrega estas credenciales temporales a <strong>${esc(added.email)}</strong>:</p><p><strong>Contraseña temporal:</strong> <code>${esc(added.tempPassword)}</code></p>`);
              } else {
                showToast('Colaborador agregado.');
              }
              renderAdminPanel('team');
            } catch (err) { showToast(err.message, true); }
          };
        }
      }
    } catch (err) {
      showToast(err.message, true);
      navigate('/login');
    }
  }

  router();
})();