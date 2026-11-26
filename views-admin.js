window.RifaAdminViews = (function () {
  const I18n = window.RifaI18n;

  function countryOptionsHtml(selected) {
    return Object.values(I18n.COUNTRIES).map((c) =>
      `<option value="${c.code}" ${String(selected || 'EC').toUpperCase() === c.code ? 'selected' : ''}>${c.name} (${c.currency} · ${c.phonePrefix})</option>`
    ).join('');
  }

  /* ==================== PANEL DUEÑO DE PLATAFORMA (/platform) ==================== */

  async function renderPlatformPanel(UI, activeTab = 'orgs') {
    const session = RifaApi.getSession();
    if (!session) return UI.navigate('/login');
    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'admin', isPlatformOwner: true });
    UI.renderFooter({ mode: 'platform' });
    UI.showSpinner();

    try {
      const data = await RifaApi.call('platform.dashboard');
      const st = data.stats || {};

      UI.$app.innerHTML = `
        <main class="admin-page platform-admin-page py-4 py-lg-5">
          <div class="container-fluid px-lg-5">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
              <div>
                <span class="eyebrow">PLATFORM OWNER · MULTI-SAAS</span>
                <h1 class="display-6 fw-bold mt-2 mb-1">Control de RifaPro Lite</h1>
                <p class="text-secondary mb-0">Organizaciones multipaís, planes editables y auditoría global.</p>
              </div>
              <div class="d-flex flex-wrap gap-2">
                <a class="btn btn-success rounded-pill px-4" href="/admin" data-link><i class="bi bi-grid me-1"></i>Panel Organización</a>
                <button id="platLogout" class="btn btn-outline-light rounded-pill px-4" type="button"><i class="bi bi-box-arrow-right me-1"></i>Salir</button>
              </div>
            </div>

            <div class="row g-3 mb-4">
              <div class="col-6 col-lg-2"><div class="panel-card p-3 h-100"><small class="text-secondary">Organizaciones</small><strong class="platform-stat">${st.organizationsTotal || 0}</strong></div></div>
              <div class="col-6 col-lg-2"><div class="panel-card p-3 h-100"><small class="text-secondary">Activas</small><strong class="platform-stat text-success">${st.organizationsActive || 0}</strong></div></div>
              <div class="col-6 col-lg-2"><div class="panel-card p-3 h-100"><small class="text-secondary">Trial</small><strong class="platform-stat">${st.organizationsTrial || 0}</strong></div></div>
              <div class="col-6 col-lg-2"><div class="panel-card p-3 h-100"><small class="text-secondary">Suspendidas</small><strong class="platform-stat text-danger">${st.organizationsSuspended || 0}</strong></div></div>
              <div class="col-6 col-lg-2"><div class="panel-card p-3 h-100"><small class="text-secondary">Usuarios</small><strong class="platform-stat">${st.usersTotal || 0}</strong></div></div>
              <div class="col-6 col-lg-2"><div class="panel-card p-3 h-100"><small class="text-secondary">MRR Proyectado</small><strong class="platform-stat">$${Number(st.projectedMrr || 0).toFixed(2)}</strong></div></div>
            </div>

            <div class="d-flex flex-wrap gap-2 mb-4">
              <button class="btn ${activeTab === 'orgs' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-ptab="orgs"><i class="bi bi-buildings me-1"></i>Organizaciones (${data.organizations.length})</button>
              <button class="btn ${activeTab === 'plans' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-ptab="plans"><i class="bi bi-cash-coin me-1"></i>Planes (${data.plans.length})</button>
              <button class="btn ${activeTab === 'audit' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-ptab="audit"><i class="bi bi-journal-text me-1"></i>Auditoría</button>
            </div>
            <div id="platformTabBody"></div>
          </div>
        </main>`;

      document.getElementById('platLogout').onclick = () => UI.logout();
      document.querySelectorAll('[data-ptab]').forEach((b) => { b.onclick = () => renderPlatformPanel(UI, b.dataset.ptab); });
      const $body = document.getElementById('platformTabBody');

      if (activeTab === 'orgs') {
        $body.innerHTML = `
          <div class="row g-4">
            <div class="col-xl-4">
              <section class="panel-card p-4">
                <span class="eyebrow">Alta automática</span>
                <h2 class="h4 mt-2">Provisionar organización</h2>
                <p class="text-secondary small">Crea automáticamente Google Sheet aislado, carpetas Drive y configuración del país elegido.</p>
                <form id="provForm" class="d-grid gap-3 mt-3">
                  <div><label class="form-label">Nombre comercial *</label><input class="form-control" name="name" required placeholder="Ej. Sorteos Colombia" /></div>
                  <div><label class="form-label">Correo del Owner *</label><input class="form-control" name="ownerEmail" type="email" required /></div>
                  <div><label class="form-label">Contraseña inicial *</label><input class="form-control" name="ownerPassword" required minlength="8" /></div>
                  <div>
                    <label class="form-label">País (auto-configura moneda, idioma y documento)</label>
                    <select class="form-select" name="countryCode" id="provCountry">${countryOptionsHtml('CO')}</select>
                  </div>
                  <div class="row g-2">
                    <div class="col-6"><label class="form-label">Moneda</label><input class="form-control" name="currency" id="provCurrency" value="COP" required /></div>
                    <div class="col-6"><label class="form-label">Prefijo WA</label><input class="form-control" name="phonePrefix" id="provPrefix" value="+57" required /></div>
                  </div>
                  <input type="hidden" name="timezone" id="provTz" value="America/Bogota" />
                  <input type="hidden" name="idValidationMode" id="provIdMode" value="GENERIC_ID" />
                  <div>
                    <label class="form-label">Plan</label>
                    <select class="form-select" name="planCode">${data.plans.map((p) => `<option value="${UI.esc(p.plan_code)}">${UI.esc(p.name)} ($${p.monthly_price}/mes)</option>`).join('')}</select>
                  </div>
                  <div><label class="form-label">Dominio propio (opcional)</label><input class="form-control" name="customDomain" placeholder="cliente.appnexo.dev" /></div>
                  <button id="btnProv" class="btn btn-success rounded-pill" type="submit"><i class="bi bi-plus-circle me-1"></i>Crear organización + Sheet</button>
                </form>
              </section>
            </div>
            <div class="col-xl-8">
              <section class="panel-card p-4">
                <h2 class="h4 mb-3">Organizaciones registradas</h2>
                <div class="table-responsive platform-table-wrap">
                  <table class="table table-dark table-hover align-middle mb-0">
                    <thead><tr><th>Organización</th><th>País / Moneda</th><th>Plan</th><th>Estado</th><th>Control</th></tr></thead>
                    <tbody>
                      ${data.organizations.map((o) => `
                        <tr>
                          <td>
                            <strong>${UI.esc(o.name)}</strong>
                            <div class="small text-secondary">${UI.esc(o.email)}</div>
                            <a class="small" href="/o/${UI.esc(o.slug)}" data-link>/o/${UI.esc(o.slug)}</a>
                          </td>
                          <td><strong>${UI.esc(o.country_code)}</strong> · ${UI.esc(o.currency)}</td>
                          <td><span class="badge text-bg-secondary">${UI.esc(o.plan_code)}</span><div class="small text-secondary">${o.paid_until ? 'Hasta ' + UI.esc(String(o.paid_until).slice(0, 10)) : 'Sin vencimiento'}</div></td>
                          <td><span class="badge text-bg-${o.status === 'active' ? 'success' : (o.status === 'suspended' ? 'danger' : 'warning')}">${UI.esc(o.status)}</span></td>
                          <td>
                            <button class="btn btn-sm btn-outline-success rounded-pill btn-edit-org" data-org-id="${UI.esc(o.org_id)}"><i class="bi bi-sliders me-1"></i>Gestionar</button>
                          </td>
                        </tr>`).join('')}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>`;

        document.getElementById('provCountry').onchange = (e) => {
          const c = I18n.getCountry(e.target.value);
          document.getElementById('provCurrency').value = c.currency;
          document.getElementById('provPrefix').value = c.phonePrefix;
          document.getElementById('provTz').value = c.timezone;
          document.getElementById('provIdMode').value = c.idMode;
        };

        document.getElementById('provForm').onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnProv');
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creando Sheet y Drive…';
          try {
            const fd = new FormData(e.target);
            const res = await RifaApi.call('platform.org.create', Object.fromEntries(fd.entries()));
            UI.toast(`Organización /o/${res.slug} creada.`);
            renderPlatformPanel(UI, 'orgs');
          } catch (err) {
            UI.toast(err.message, true);
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-plus-circle me-1"></i>Crear organización + Sheet';
          }
        };

        $body.querySelectorAll('.btn-edit-org').forEach((btn) => {
          btn.onclick = () => {
            const o = data.organizations.find((x) => x.org_id === btn.dataset.orgId);
            if (!o) return;
            UI.openModal(`Gestionar ${o.name}`, `
              <form id="modalOrgEdit" class="d-grid gap-3">
                <div class="row g-2">
                  <div class="col-md-6"><label class="form-label">Estado</label>
                    <select class="form-select" name="status">${['trial', 'active', 'suspended', 'inactive'].map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
                  </div>
                  <div class="col-md-6"><label class="form-label">Plan</label>
                    <select class="form-select" name="planCode">${data.plans.map((p) => `<option value="${UI.esc(p.plan_code)}" ${o.plan_code === p.plan_code ? 'selected' : ''}>${UI.esc(p.name)}</option>`).join('')}</select>
                  </div>
                </div>
                <div><label class="form-label">Suscripción pagada hasta (opcional)</label><input class="form-control" type="date" name="paidUntil" value="${UI.esc(String(o.paid_until || '').slice(0, 10))}" /></div>
                <div><label class="form-label">Dominio propio</label><input class="form-control" name="customDomain" value="${UI.esc(o.custom_domain || '')}" placeholder="cliente.appnexo.dev" /></div>
                <div><label class="form-label">API Shard URL (solo clientes VIP)</label><input class="form-control" name="apiShardUrl" value="${UI.esc(o.api_shard_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" /></div>
                <button class="btn btn-success rounded-pill" type="submit">Guardar cambios</button>
              </form>`);
            document.getElementById('modalOrgEdit').onsubmit = async (ev) => {
              ev.preventDefault();
              const fd = new FormData(ev.target);
              await RifaApi.call('platform.org.update', { orgId: o.org_id, ...Object.fromEntries(fd.entries()) });
              UI.closeModal();
              UI.toast('Organización actualizada.');
              renderPlatformPanel(UI, 'orgs');
            };
          };
        });
      }

      if (activeTab === 'plans') {
        $body.innerHTML = `<div class="row g-4">${data.plans.map((p) => `
          <div class="col-lg-4">
            <form class="platform-plan-card h-100 d-flex flex-column gap-3 plan-edit-form" data-code="${UI.esc(p.plan_code)}">
              <div class="d-flex justify-content-between align-items-center">
                <span class="badge text-bg-success">${UI.esc(String(p.plan_code).toUpperCase())}</span>
                <select class="form-select form-select-sm w-auto" name="status">
                  ${['active', 'inactive'].map((s) => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </div>
              <div class="row g-2">
                <div class="col-7"><label class="form-label small">Nombre</label><input class="form-control" name="name" value="${UI.esc(p.name)}" required /></div>
                <div class="col-5"><label class="form-label small">USD / mes</label><input class="form-control" name="monthlyPrice" type="number" step="0.01" value="${Number(p.monthly_price || 0)}" /></div>
              </div>
              <div class="row g-2">
                <div class="col-4"><label class="form-label small">Rifas</label><input class="form-control" name="maxActiveRaffles" type="number" value="${Number(p.max_active_raffles || 1)}" /></div>
                <div class="col-4"><label class="form-label small">Equipo</label><input class="form-control" name="maxTeamMembers" type="number" value="${Number(p.max_team_members || 2)}" /></div>
                <div class="col-4"><label class="form-label small">Boletos</label><input class="form-control" name="maxTicketsPerRaffle" type="number" value="${Number(p.max_tickets_per_raffle || 5000)}" /></div>
              </div>
              <div class="platform-entitlement-grid">
                <label class="form-check form-switch"><input class="form-check-input" type="checkbox" name="allowInstantPrizes" ${String(p.allow_instant_prizes) === 'true' ? 'checked' : ''} /><span class="form-check-label small">Instantáneos</span></label>
                <label class="form-check form-switch"><input class="form-check-input" type="checkbox" name="allowCustomDomain" ${String(p.allow_custom_domain) === 'true' ? 'checked' : ''} /><span class="form-check-label small">Dominio propio</span></label>
                <label class="form-check form-switch"><input class="form-check-input" type="checkbox" name="allowWinnerMap" ${String(p.allow_winner_map) === 'true' ? 'checked' : ''} /><span class="form-check-label small">Mapa ganadores</span></label>
              </div>
              <button class="btn btn-outline-success rounded-pill mt-auto" type="submit"><i class="bi bi-save me-1"></i>Guardar plan</button>
            </form>
          </div>`).join('')}</div>`;

        $body.querySelectorAll('.plan-edit-form').forEach((form) => {
          form.onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData(form);
            await RifaApi.call('platform.plan.update', {
              planCode: form.dataset.code,
              name: fd.get('name'), status: fd.get('status'),
              monthlyPrice: Number(fd.get('monthlyPrice')),
              maxActiveRaffles: Number(fd.get('maxActiveRaffles')),
              maxTeamMembers: Number(fd.get('maxTeamMembers')),
              maxTicketsPerRaffle: Number(fd.get('maxTicketsPerRaffle')),
              allowInstantPrizes: fd.get('allowInstantPrizes') === 'on',
              allowCustomDomain: fd.get('allowCustomDomain') === 'on',
              allowWinnerMap: fd.get('allowWinnerMap') === 'on'
            });
            UI.toast('Plan actualizado.');
          };
        });
      }

      if (activeTab === 'audit') {
        $body.innerHTML = `<section class="panel-card p-4">
          <h2 class="h4 mb-3">Últimos eventos de plataforma</h2>
          <div class="d-grid gap-2">
            ${(data.auditEvents || []).map((ev) => `
              <div class="border border-secondary-subtle rounded-3 p-3 d-flex justify-content-between flex-wrap gap-2">
                <div><strong>${UI.esc(ev.event_type)}</strong><div class="small text-secondary">${UI.esc(ev.details_json)}</div></div>
                <small class="text-secondary">${UI.esc(String(ev.timestamp || '').slice(0, 19).replace('T', ' '))}</small>
              </div>`).join('') || '<p class="text-secondary mb-0">Sin eventos registrados.</p>'}
          </div>
        </section>`;
      }
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/login');
    }
  }

  /* ==================== PANEL ORGANIZADOR Y COLABORADORES (/admin) ==================== */

  async function renderAdminPanel(UI, activeTab = 'orders', subParam = '') {
    const session = RifaApi.getSession();
    if (!session) return UI.navigate('/login');
    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'admin', isPlatformOwner: session.user?.platform_role === 'owner' });
    UI.renderFooter({ mode: 'platform' });
    UI.showSpinner();

    try {
      const orgId = session.activeOrg?.org_id || session.memberships?.[0]?.org_id || '';
      const dash = await RifaApi.call('admin.dashboard', { orgId });
      const org = dash.organization;
      const role = dash.role;
      const canOperate = ['operator', 'admin', 'owner'].includes(role);
      const canAdmin = ['admin', 'owner'].includes(role);
      const isOwner = role === 'owner';
      const fmt = (v, c) => I18n.formatMoney(v, c || org.currency, org.country_code);

      UI.$app.innerHTML = `
        <main class="admin-page py-4 py-lg-5">
          <div class="container-fluid px-lg-5">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
              <div>
                <span class="eyebrow">Organización · Plan ${UI.esc(String(org.plan_code || '').toUpperCase())}</span>
                <h1 class="display-6 fw-bold mt-2 mb-1">${UI.esc(org.name)} <span class="badge text-bg-success fs-6 align-middle">${UI.esc(role.toUpperCase())}</span></h1>
                <p class="text-secondary mb-0">${UI.esc(org.country_code)} · ${UI.esc(org.currency)} · Tienda: <a href="/o/${UI.esc(org.slug)}" data-link>/o/${UI.esc(org.slug)}</a></p>
              </div>
              <div class="d-flex flex-wrap gap-2 align-items-center">
                ${(session.memberships?.length > 1) ? `
                  <select id="adminOrgSwitch" class="form-select form-select-sm w-auto">
                    ${session.memberships.map((m) => `<option value="${UI.esc(m.org_id)}" ${m.org_id === org.org_id ? 'selected' : ''}>${UI.esc(m.name)} (${UI.esc(m.role)})</option>`).join('')}
                  </select>` : ''}
                <a class="btn btn-outline-info rounded-pill px-4" href="/o/${UI.esc(org.slug)}" data-link><i class="bi bi-box-arrow-up-right me-1"></i>Ver tienda</a>
                ${session.user?.platform_role === 'owner' ? `<a class="btn btn-outline-warning rounded-pill px-4" href="/platform" data-link><i class="bi bi-shield-lock me-1"></i>Plataforma</a>` : ''}
                <button id="adminLogoutBtn" class="btn btn-outline-light rounded-pill px-4" type="button"><i class="bi bi-box-arrow-right me-1"></i>Salir</button>
              </div>
            </div>

            <div class="d-flex flex-wrap gap-2 mb-4">
              <button class="btn ${activeTab === 'orders' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="orders"><i class="bi bi-receipt me-1"></i>Pedidos (${dash.orders.length})</button>
              <button class="btn ${activeTab === 'raffles' || activeTab === 'raffle-cfg' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="raffles"><i class="bi bi-ticket-perforated me-1"></i>Mis rifas (${dash.raffles.length})</button>
              ${canAdmin ? `<button class="btn ${activeTab === 'payments' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="payments"><i class="bi bi-wallet2 me-1"></i>Métodos de pago</button>` : ''}
              ${canAdmin ? `<button class="btn ${activeTab === 'org' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="org"><i class="bi bi-palette2 me-1"></i>Organización y marca</button>` : ''}
              ${canAdmin ? `<button class="btn ${activeTab === 'team' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="team"><i class="bi bi-people me-1"></i>Equipo</button>` : ''}
            </div>

            <div id="adminBody"></div>
          </div>
        </main>`;

      document.getElementById('adminLogoutBtn').onclick = () => UI.logout();
      const sw = document.getElementById('adminOrgSwitch');
      if (sw) {
        sw.onchange = async () => {
          const r = await RifaApi.call('auth.switchOrg', { orgId: sw.value });
          session.activeOrg = r.activeOrg;
          RifaApi.setSession(session);
          renderAdminPanel(UI, 'orders');
        };
      }
      document.querySelectorAll('[data-atab]').forEach((b) => { b.onclick = () => renderAdminPanel(UI, b.dataset.atab); });
      const $body = document.getElementById('adminBody');

      /* ---- TAB 1: PEDIDOS Y MÉTRICAS ---- */
      if (activeTab === 'orders') {
        const totals = dash.raffles.reduce((acc, r) => ({
          total: acc.total + Number(r.total_tickets || 0),
          sold: acc.sold + Number(r.sold_count || 0),
          res: acc.res + Number(r.reserved_count || 0)
        }), { total: 0, sold: 0, res: 0 });
        const paidSum = dash.orders.filter((o) => o.status === 'paid').reduce((s, o) => s + Number(o.subtotal || 0), 0);

        $body.innerHTML = `
          <div class="row g-3 mb-4">
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value">${Math.max(0, totals.total - totals.sold - totals.res).toLocaleString()}</span><span class="metric-label">Disponibles</span></div></div>
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value">${totals.res.toLocaleString()}</span><span class="metric-label">Reservados</span></div></div>
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value text-success">${totals.sold.toLocaleString()}</span><span class="metric-label">Vendidos</span></div></div>
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value">${fmt(paidSum)}</span><span class="metric-label">Recaudado aprobado</span></div></div>
          </div>

          <section class="panel-card overflow-hidden">
            <div class="p-4 border-bottom border-secondary-subtle d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div><h2 class="h4 mb-1">Pedidos recientes</h2><p class="text-secondary small mb-0">Verifica el comprobante acreditado en tu cuenta antes de aprobar.</p></div>
              <button id="btnRefreshOrders" class="btn btn-outline-success rounded-pill btn-sm" type="button"><i class="bi bi-arrow-clockwise me-1"></i>Actualizar</button>
            </div>
            <div class="table-responsive">
              <table class="table table-dark table-hover align-middle admin-table mb-0">
                <thead><tr><th>Pedido</th><th>Comprador</th><th>Boletos</th><th>Total</th><th>Estado</th><th>Pago</th><th class="text-end">Acciones</th></tr></thead>
                <tbody>
                  ${dash.orders.length ? dash.orders.map((o) => {
                    const badge = { pending_payment: ['warning', 'Pendiente'], payment_uploaded: ['info', 'Comprobante'], paid: ['success', 'Pagado'], cancelled: ['danger', 'Cancelado'], expired: ['secondary', 'Expirado'] }[o.status] || ['secondary', o.status];
                    const waPhone = String(o.customer.phone || '').replace(/\D/g, '');
                    return `
                      <tr>
                        <td><strong>${UI.esc(o.order_code)}</strong><small class="d-block text-secondary">${UI.esc(String(o.created_at || '').slice(0, 16).replace('T', ' '))}</small></td>
                        <td><strong>${UI.esc(o.customer.name)}</strong><small class="d-block text-secondary">${UI.esc(o.customer.email)}</small>${waPhone ? `<a class="small" href="https://wa.me/${waPhone}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>${UI.esc(o.customer.phone)}</a>` : ''}</td>
                        <td><strong>${o.quantity}</strong><small class="d-block text-secondary ticket-cell">${UI.esc(o.tickets.join(', '))}</small></td>
                        <td class="fw-bold">${fmt(o.subtotal, o.currency)}</td>
                        <td><span class="badge text-bg-${badge[0]}">${badge[1]}</span></td>
                        <td><span class="d-block small">${UI.esc(o.payment_ref || 'Sin ref.')}</span>${o.has_proof ? `<button class="btn btn-link btn-sm p-0 btn-proof" data-code="${UI.esc(o.order_code)}">Ver comprobante</button>` : ''}</td>
                        <td class="text-end">
                          ${canOperate && ['pending_payment', 'payment_uploaded'].includes(o.status) ? `
                            <div class="btn-group btn-group-sm">
                              <button class="btn btn-success btn-ord-act" data-code="${UI.esc(o.order_code)}" data-dec="approve"><i class="bi bi-check-lg me-1"></i>Aprobar</button>
                              <button class="btn btn-outline-danger btn-ord-act" data-code="${UI.esc(o.order_code)}" data-dec="cancel" title="Cancelar"><i class="bi bi-x-lg"></i></button>
                            </div>` : '<span class="small text-secondary">—</span>'}
                        </td>
                      </tr>`;
                  }).join('') : '<tr><td colspan="7" class="text-center py-5 text-secondary">Todavía no existen pedidos.</td></tr>'}
                </tbody>
              </table>
            </div>
          </section>`;

        document.getElementById('btnRefreshOrders').onclick = () => renderAdminPanel(UI, 'orders');
        $body.querySelectorAll('.btn-proof').forEach((b) => {
          b.onclick = async () => {
            try {
              const p = await RifaApi.call('admin.order.proof', { orgId: org.org_id, orderCode: b.dataset.code });
              UI.openModal(`Comprobante · ${p.orderCode}`, p.mimeType === 'application/pdf'
                ? `<iframe src="${p.dataUrl}" style="width:100%;height:70vh;border:0"></iframe>`
                : `<img src="${p.dataUrl}" class="img-fluid rounded-3" alt="Comprobante" />`);
            } catch (err) { UI.toast(err.message, true); }
          };
        });
        $body.querySelectorAll('.btn-ord-act').forEach((b) => {
          b.onclick = async () => {
            if (!confirm(`¿Confirmas ${b.dataset.dec === 'approve' ? 'APROBAR' : 'CANCELAR'} el pedido ${b.dataset.code}?`)) return;
            b.disabled = true;
            try {
              const r = await RifaApi.call('admin.order.review', { orgId: org.org_id, orderCode: b.dataset.code, decision: b.dataset.dec });
              UI.toast(r.instantAwards?.length ? `Aprobado + ¡${r.instantAwards.length} premio(s) instantáneo(s)!` : `Pedido actualizado: ${r.status}`);
              renderAdminPanel(UI, 'orders');
            } catch (err) { UI.toast(err.message, true); b.disabled = false; }
          };
        });
      }

      /* ---- TAB 2: MIS RIFAS ---- */
      if (activeTab === 'raffles') {
        $body.innerHTML = `
          <div class="row g-4 mb-4">
            ${dash.raffles.map((r) => {
              const pct = Number(r.total_tickets) > 0 ? Math.min(100, (Number(r.sold_count || 0) / Number(r.total_tickets)) * 100) : 0;
              const isFeat = org.featured_raffle_uid === r.raffle_uid;
              return `
                <div class="col-md-6 col-xl-4">
                  <article class="panel-card p-4 h-100 raffle-admin-card d-flex flex-column">
                    <div class="d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div class="d-flex gap-2 flex-wrap">
                          <span class="badge text-bg-${r.status === 'active' ? 'success' : 'secondary'}">${UI.esc(String(r.status).toUpperCase())}</span>
                          ${isFeat ? '<span class="badge text-bg-primary"><i class="bi bi-house-door-fill me-1"></i>PRINCIPAL</span>' : ''}
                        </div>
                        <h3 class="h4 mt-3 mb-1">${UI.esc(r.title)}</h3>
                        <small class="text-secondary">${UI.esc(r.raffle_uid)} · ${UI.esc(r.assignment_mode)}</small>
                      </div>
                      <div class="section-icon"><i class="bi bi-ticket-perforated"></i></div>
                    </div>
                    <div class="mt-4">
                      <div class="d-flex justify-content-between small mb-1"><span>Vendidos</span><strong>${r.sold_count || 0} / ${r.total_tickets}</strong></div>
                      <div class="progress"><div class="progress-bar bg-success" style="width:${pct}%"></div></div>
                    </div>
                    <div class="mt-3 small text-secondary">Precio: <strong class="text-light">${fmt(r.ticket_price)}</strong></div>
                    <div class="d-flex gap-2 mt-auto pt-4">
                      <button class="btn btn-success rounded-pill flex-grow-1 btn-cfg-raffle" data-uid="${UI.esc(r.raffle_uid)}"><i class="bi bi-sliders me-1"></i>Configurar</button>
                    </div>
                  </article>
                </div>`;
            }).join('')}
          </div>

          ${canAdmin ? `
            <section class="panel-card p-4 p-lg-5">
              <span class="eyebrow">Nueva actividad</span>
              <h2 class="h3 mt-2 mb-3">Crear rifa (con inventario JSON)</h2>
              <form id="newRaffleForm" class="row g-3">
                <div class="col-md-6"><label class="form-label">Título *</label><input class="form-control" name="title" required /></div>
                <div class="col-md-6"><label class="form-label">Subtítulo</label><input class="form-control" name="subtitle" /></div>
                <div class="col-md-6"><label class="form-label">Premio principal *</label><input class="form-control" name="prizeName" required /></div>
                <div class="col-md-3"><label class="form-label">Precio (${UI.esc(org.currency)}) *</label><input class="form-control" name="ticketPrice" type="number" step="0.01" min="0.01" required /></div>
                <div class="col-md-3"><label class="form-label">Total boletos *</label><input class="form-control" name="totalTickets" type="number" min="10" max="50000" value="1000" required /></div>
                <div class="col-md-4"><label class="form-label">Asignación</label>
                  <select class="form-select" name="assignmentMode">
                    <option value="mixed_unique">Mixta (elegir o aleatoria)</option>
                    <option value="random_unique">Solo aleatoria</option>
                    <option value="selectable_unique">Solo manual</option>
                  </select>
                </div>
                <div class="col-md-4"><label class="form-label">Número inicial</label><input class="form-control" name="startNumber" type="number" value="0" /></div>
                <div class="col-md-4 d-flex align-items-end"><div class="form-check mb-2"><input class="form-check-input" type="checkbox" name="setAsFeatured" id="chkFeat" checked /><label class="form-check-label" for="chkFeat">Mostrar como principal</label></div></div>
                <div class="col-12"><button id="btnCreateRaffle" class="btn btn-success rounded-pill px-4" type="submit"><i class="bi bi-stars me-1"></i>Crear rifa</button></div>
              </form>
            </section>` : ''}`;

        $body.querySelectorAll('.btn-cfg-raffle').forEach((b) => {
          b.onclick = () => renderAdminPanel(UI, 'raffle-cfg', b.dataset.uid);
        });
        const form = document.getElementById('newRaffleForm');
        if (form) {
          form.onsubmit = async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnCreateRaffle');
            btn.disabled = true;
            try {
              const fd = new FormData(form);
              const payload = Object.fromEntries(fd.entries());
              payload.orgId = org.org_id;
              payload.setAsFeatured = fd.get('setAsFeatured') === 'on';
              const created = await RifaApi.call('admin.raffle.create', payload);
              UI.toast('Rifa creada con inventario JSON.');
              renderAdminPanel(UI, 'raffle-cfg', created.raffle_uid);
            } catch (err) { UI.toast(err.message, true); btn.disabled = false; }
          };
        }
      }

      /* ---- SUBVISTA: CONFIGURADOR COMPLETO DE UNA RIFA ---- */
      if (activeTab === 'raffle-cfg' && subParam) {
        const det = await RifaApi.call('admin.raffle.details', { orgId: org.org_id, raffleUid: subParam });
        const rf = det.raffle;
        $body.innerHTML = `
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h2 class="h3 mb-0"><i class="bi bi-sliders me-2 text-success"></i>${UI.esc(rf.title)}</h2>
            <button id="backRaffles" class="btn btn-outline-light rounded-pill btn-sm" type="button"><i class="bi bi-arrow-left me-1"></i>Volver a rifas</button>
          </div>

          <div class="row g-4">
            <div class="col-xl-7">
              <section class="panel-card p-4 mb-4">
                <h3 class="h5 mb-3">Datos generales y estado</h3>
                <form id="rfEditForm" class="row g-3">
                  <div class="col-md-8"><label class="form-label">Título</label><input class="form-control" name="title" value="${UI.esc(rf.title)}" required /></div>
                  <div class="col-md-4"><label class="form-label">Estado</label>
                    <select class="form-select" name="status">${['draft', 'active', 'paused', 'closed', 'drawn', 'archived'].map((s) => `<option value="${s}" ${rf.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
                  </div>
                  <div class="col-12"><label class="form-label">Subtítulo</label><input class="form-control" name="subtitle" value="${UI.esc(rf.subtitle || '')}" /></div>
                  <div class="col-12"><label class="form-label">Descripción</label><textarea class="form-control" name="description" rows="2">${UI.esc(rf.description || '')}</textarea></div>
                  <div class="col-md-4"><label class="form-label">Precio (${UI.esc(org.currency)})</label><input class="form-control" name="ticketPrice" type="number" step="0.01" value="${Number(rf.ticket_price)}" /></div>
                  <div class="col-md-4"><label class="form-label">Meta (%)</label><input class="form-control" name="drawTriggerPct" type="number" min="1" max="100" value="${Number(rf.draw_trigger_pct || 100)}" /></div>
                  <div class="col-md-4"><label class="form-label">WhatsApp</label><input class="form-control" name="whatsapp" value="${UI.esc(rf.whatsapp || '')}" /></div>
                  <div class="col-12 d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <label class="form-check"><input class="form-check-input" type="checkbox" name="setAsFeatured" ${org.featured_raffle_uid === rf.raffle_uid ? 'checked' : ''} /><span class="form-check-label small">Actividad principal en la tienda</span></label>
                    <button class="btn btn-success rounded-pill px-4" type="submit">Guardar cambios</button>
                  </div>
                </form>
              </section>

              <section class="panel-card p-4 mb-4">
                <h3 class="h5 mb-3">Paquetes de compra</h3>
                <div class="vstack gap-2 mb-3">
                  ${det.packages.map((p) => `
                    <div class="admin-prize-row">
                      <div><strong>${UI.esc(p.name)}</strong> · ×${p.quantity} · <strong>${fmt(p.price)}</strong> ${p.badge ? `<span class="badge text-bg-success ms-1">${UI.esc(p.badge)}</span>` : ''}</div>
                      <button class="btn btn-sm btn-outline-danger rounded-pill btn-del-pkg" data-id="${UI.esc(p.package_id)}"><i class="bi bi-trash"></i></button>
                    </div>`).join('')}
                </div>
                <form id="pkgAddForm" class="row g-2 border-top border-secondary-subtle pt-3">
                  <div class="col-md-3"><input class="form-control form-control-sm" name="name" placeholder="Ej. 25 boletos" required /></div>
                  <div class="col-md-2"><input class="form-control form-control-sm" name="quantity" type="number" min="1" placeholder="Cant." required /></div>
                  <div class="col-md-3"><input class="form-control form-control-sm" name="price" type="number" step="0.01" placeholder="Precio" required /></div>
                  <div class="col-md-2"><input class="form-control form-control-sm" name="badge" placeholder="Etiqueta" /></div>
                  <div class="col-md-2"><button class="btn btn-sm btn-outline-success w-100 rounded-pill" type="submit">Agregar</button></div>
                </form>
              </section>

              <section class="panel-card p-4 mb-4">
                <h3 class="h5 mb-3">Premios y Galería (carrusel)</h3>
                <div class="vstack gap-2 mb-3">
                  ${det.prizes.map((pr) => `
                    <div class="admin-prize-row">
                      <div class="d-flex align-items-center gap-2">
                        ${pr.image_url ? `<img src="${UI.esc(pr.image_url)}" style="width:52px;height:40px;object-fit:cover;border-radius:8px" />` : ''}
                        <div><strong>${UI.esc(pr.name)}</strong><small class="d-block text-secondary">${UI.esc(pr.description || '')}</small></div>
                      </div>
                      <button class="btn btn-sm btn-outline-danger rounded-pill btn-del-prz" data-id="${UI.esc(pr.prize_id)}"><i class="bi bi-trash"></i></button>
                    </div>`).join('')}
                </div>
                <form id="przAddForm" class="row g-2 border-top border-secondary-subtle pt-3 mb-4">
                  <div class="col-md-5"><input class="form-control form-control-sm" name="name" placeholder="Nombre del premio *" required /></div>
                  <div class="col-md-4"><input class="form-control form-control-sm" id="przFile" type="file" accept="image/*" /></div>
                  <div class="col-md-3"><button class="btn btn-sm btn-outline-success w-100 rounded-pill" type="submit">+ Premio</button></div>
                  <div class="col-12"><input class="form-control form-control-sm" name="description" placeholder="Descripción breve (opcional)" /></div>
                </form>

                <h4 class="h6 text-secondary">Fotos del carrusel (${det.gallery.length})</h4>
                <div class="row g-2 mb-3">
                  ${det.gallery.map((g) => `
                    <div class="col-6 col-md-4">
                      <div class="border border-secondary-subtle rounded-3 p-2 text-center">
                        <img src="${UI.esc(g.image_url)}" class="img-fluid rounded-2 mb-2" style="height:80px;object-fit:cover;width:100%" />
                        <button class="btn btn-sm btn-outline-danger w-100 btn-del-gal" data-id="${UI.esc(g.media_id)}">Quitar</button>
                      </div>
                    </div>`).join('')}
                </div>
                <form id="galAddForm" class="row g-2">
                  <div class="col-md-5"><input class="form-control form-control-sm" id="galFile" type="file" accept="image/*" required /></div>
                  <div class="col-md-4"><input class="form-control form-control-sm" name="caption" placeholder="Leyenda de la foto" /></div>
                  <div class="col-md-3"><button class="btn btn-sm btn-outline-success w-100 rounded-pill" type="submit">Subir foto</button></div>
                </form>
              </section>
            </div>

            <div class="col-xl-5">
              <section class="panel-card p-4 mb-4">
                <span class="eyebrow">Transparencia SHA-256</span>
                <h3 class="h5 mt-1">Premios instantáneos</h3>
                ${det.instant.status === 'locked' ? `
                  <div class="alert alert-success small mb-2"><strong>Bloqueados.</strong> Sello: <code class="text-break">${UI.esc(det.instant.commitment || '')}</code></div>
                  <div class="small text-secondary">Ganados detectados: <strong>${det.instant.wonItems.length}</strong></div>
                ` : `
                  <p class="small text-secondary">Genera números premiados antes de tener ventas. Acción irreversible.</p>
                  <form id="instLockForm" class="row g-2">
                    <div class="col-md-6"><input class="form-control form-control-sm" name="name" placeholder="Ej. Premio $50" required /></div>
                    <div class="col-md-3"><input class="form-control form-control-sm" name="rewardValue" type="number" step="0.01" placeholder="Valor" /></div>
                    <div class="col-md-3"><input class="form-control form-control-sm" name="quantity" type="number" min="1" max="50" value="3" required /></div>
                    <div class="col-12"><button class="btn btn-warning btn-sm rounded-pill w-100" type="submit"><i class="bi bi-shuffle me-1"></i>Generar y sellar SHA-256</button></div>
                  </form>`}
              </section>

              <section class="panel-card p-4">
                <span class="eyebrow">Resultados</span>
                <h3 class="h5 mt-1">Registrar ganador oficial</h3>
                <form id="winRegForm" class="d-grid gap-2 mt-3">
                  <div class="row g-2">
                    <div class="col-6"><label class="form-label small">Boleto ganador *</label><input class="form-control form-control-sm" name="ticketNumber" type="number" required /></div>
                    <div class="col-6"><label class="form-label small">Nombre público *</label><input class="form-control form-control-sm" name="publicName" placeholder="Ej. Carlos M." required /></div>
                  </div>
                  <div class="row g-2">
                    <div class="col-6"><input class="form-control form-control-sm" name="province" placeholder="Provincia / Depto." /></div>
                    <div class="col-6"><input class="form-control form-control-sm" name="city" placeholder="Ciudad" /></div>
                  </div>
                  <input class="form-control form-control-sm" name="evidenceUrl" placeholder="URL video de entrega (opcional)" />
                  <label class="form-check small"><input class="form-check-input" type="checkbox" name="isPublic" checked /><span class="form-check-label">Publicar en la tienda e historial</span></label>
                  <button class="btn btn-success btn-sm rounded-pill" type="submit"><i class="bi bi-trophy me-1"></i>Verificar boleto y registrar</button>
                </form>
                ${det.winners.length ? `<hr /><div class="vstack gap-2">${det.winners.map((w) => `<div class="small"><strong>#${UI.esc(w.ticket_number)}</strong> · ${UI.esc(w.public_name)} (${UI.esc(w.order_code)})</div>`).join('')}</div>` : ''}
              </section>
            </div>
          </div>`;

        document.getElementById('backRaffles').onclick = () => renderAdminPanel(UI, 'raffles');
        document.getElementById('rfEditForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          await RifaApi.call('admin.raffle.update', { orgId: org.org_id, raffleUid: rf.raffle_uid, ...Object.fromEntries(fd.entries()), setAsFeatured: fd.get('setAsFeatured') === 'on' });
          UI.toast('Rifa actualizada.');
          renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
        };
        document.getElementById('pkgAddForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          await RifaApi.call('admin.package.save', { orgId: org.org_id, raffleUid: rf.raffle_uid, ...Object.fromEntries(fd.entries()) });
          UI.toast('Paquete agregado.');
          renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
        };
        $body.querySelectorAll('.btn-del-pkg').forEach((b) => { b.onclick = async () => { await RifaApi.call('admin.package.delete', { orgId: org.org_id, packageId: b.dataset.id }); renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid); }; });
        document.getElementById('przAddForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          let imageFileId = '';
          const f = document.getElementById('przFile').files[0];
          if (f) {
            const enc = await RifaApi.fileToOptimizedBase64(f);
            imageFileId = (await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'prize', ...enc })).fileId;
          }
          await RifaApi.call('admin.prize.add', { orgId: org.org_id, raffleUid: rf.raffle_uid, name: fd.get('name'), description: fd.get('description'), imageFileId });
          UI.toast('Premio agregado.');
          renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
        };
        $body.querySelectorAll('.btn-del-prz').forEach((b) => { b.onclick = async () => { await RifaApi.call('admin.prize.delete', { orgId: org.org_id, prizeId: b.dataset.id }); renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid); }; });
        document.getElementById('galAddForm').onsubmit = async (e) => {
          e.preventDefault();
          const f = document.getElementById('galFile').files[0];
          if (!f) return;
          const enc = await RifaApi.fileToOptimizedBase64(f);
          const up = await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'gallery', ...enc });
          await RifaApi.call('admin.gallery.add', { orgId: org.org_id, raffleUid: rf.raffle_uid, fileId: up.fileId, caption: new FormData(e.target).get('caption') });
          UI.toast('Foto agregada al carrusel.');
          renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
        };
        $body.querySelectorAll('.btn-del-gal').forEach((b) => { b.onclick = async () => { await RifaApi.call('admin.gallery.delete', { orgId: org.org_id, mediaId: b.dataset.id }); renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid); }; });

        const instForm = document.getElementById('instLockForm');
        if (instForm) {
          instForm.onsubmit = async (e) => {
            e.preventDefault();
            if (!confirm('¿Generar y BLOQUEAR estos premios instantáneos? Esta acción es irreversible.')) return;
            const fd = new FormData(instForm);
            await RifaApi.call('admin.instant.lock', {
              orgId: org.org_id, raffleUid: rf.raffle_uid,
              rewards: [{ reward_id: 'rw_1', name: fd.get('name'), reward_type: 'cash', reward_value: Number(fd.get('rewardValue') || 0), quantity: Number(fd.get('quantity')) }]
            });
            UI.toast('Premios instantáneos sellados con SHA-256.');
            renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
          };
        }

        document.getElementById('winRegForm').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const fd = new FormData(e.target);
            await RifaApi.call('admin.winner.register', {
              orgId: org.org_id, raffleUid: rf.raffle_uid, prizeId: det.prizes[0]?.prize_id || '',
              ticketNumber: Number(fd.get('ticketNumber')), publicName: fd.get('publicName'),
              province: fd.get('province'), city: fd.get('city'),
              evidenceUrl: fd.get('evidenceUrl'), evidencePublic: Boolean(fd.get('evidenceUrl')),
              isPublic: fd.get('isPublic') === 'on'
            });
            UI.toast('Ganador verificado y registrado.');
            renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
          } catch (err) { UI.toast(err.message, true); }
        };
      }

      /* ---- TAB 3: MÉTODOS DE PAGO (BANCOS, PIX, NEQUI, YAPE, LINKS) ---- */
      if (activeTab === 'payments' && canAdmin) {
        let methods = [];
        if (dash.raffles.length) {
          methods = (await RifaApi.call('admin.raffle.details', { orgId: org.org_id, raffleUid: dash.raffles[0].raffle_uid })).paymentMethods || [];
        } else {
          methods = (await RifaApi.call('public.bootstrap', { orgSlug: org.slug }, { skipAuth: true })).paymentMethods || [];
        }

        $body.innerHTML = `
          <div class="row g-4">
            <div class="col-xl-7">
              <section class="panel-card p-4">
                <h2 class="h4 mb-3">Métodos de pago configurados (${methods.length})</h2>
                <div class="vstack gap-3">
                  ${methods.map((m) => `
                    <div class="payment-admin-row">
                      <div>
                        <strong>${UI.esc(m.name)}</strong> <span class="badge text-bg-secondary ms-1">${UI.esc(m.type)}</span>
                        <div class="small text-secondary">${UI.esc([m.bank_name, m.account_type, m.account_number].filter(Boolean).join(' · '))}</div>
                        <div class="small text-secondary">${UI.esc([m.holder_name, m.holder_id].filter(Boolean).join(' · '))}</div>
                      </div>
                      <button class="btn btn-sm btn-outline-danger rounded-pill btn-del-pm" data-id="${UI.esc(m.method_id)}"><i class="bi bi-trash"></i></button>
                    </div>`).join('') || '<p class="text-secondary">Aún no hay métodos configurados.</p>'}
                </div>
              </section>
            </div>
            <div class="col-xl-5">
              <section class="panel-card p-4">
                <h2 class="h4 mb-3">Agregar cuenta / PIX / billetera</h2>
                <form id="pmAddForm" class="row g-2">
                  <div class="col-md-6"><label class="form-label small">Tipo</label>
                    <select class="form-select form-select-sm" name="type">
                      <option value="bank_transfer">Transferencia bancaria</option>
                      <option value="wallet_qr">Billetera / PIX / Nequi / Yape (QR)</option>
                      <option value="payment_link">Enlace de pago externo</option>
                    </select>
                  </div>
                  <div class="col-md-6"><label class="form-label small">Nombre visible *</label><input class="form-control form-control-sm" name="name" placeholder="Ej. Nequi / Bancolombia / PIX" required /></div>
                  <div class="col-md-6"><label class="form-label small">Banco / Plataforma</label><input class="form-control form-control-sm" name="bankName" placeholder="Bancolombia / Nequi / Nubank" /></div>
                  <div class="col-md-6"><label class="form-label small">Tipo de cuenta / Llave</label><input class="form-control form-control-sm" name="accountType" placeholder="Ahorros / Celular / Chave PIX" /></div>
                  <div class="col-12"><label class="form-label small">Número de cuenta o llave</label><input class="form-control form-control-sm" name="accountNumber" /></div>
                  <div class="col-md-7"><label class="form-label small">Titular</label><input class="form-control form-control-sm" name="holderName" /></div>
                  <div class="col-md-5"><label class="form-label small">ID / NIT / CPF</label><input class="form-control form-control-sm" name="holderId" /></div>
                  <div class="col-12"><label class="form-label small">URL enlace de pago (opcional)</label><input class="form-control form-control-sm" name="paymentUrl" placeholder="https://..." /></div>
                  <div class="col-12"><label class="form-label small">Imagen QR (opcional)</label><input class="form-control form-control-sm" id="pmQrFile" type="file" accept="image/*" /></div>
                  <div class="col-12 mt-3"><button class="btn btn-success rounded-pill w-100" type="submit">Guardar método de pago</button></div>
                </form>
              </section>
            </div>
          </div>`;

        $body.querySelectorAll('.btn-del-pm').forEach((b) => {
          b.onclick = async () => {
            if (!confirm('¿Eliminar este método de pago?')) return;
            await RifaApi.call('admin.payment.delete', { orgId: org.org_id, methodId: b.dataset.id });
            renderAdminPanel(UI, 'payments');
          };
        });
        document.getElementById('pmAddForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          let qrFileId = '';
          const f = document.getElementById('pmQrFile').files[0];
          if (f) {
            const enc = await RifaApi.fileToOptimizedBase64(f);
            qrFileId = (await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'payment-qr', ...enc })).fileId;
          }
          await RifaApi.call('admin.payment.save', { orgId: org.org_id, ...Object.fromEntries(fd.entries()), qrFileId });
          UI.toast('Método de pago guardado.');
          renderAdminPanel(UI, 'payments');
        };
      }

      /* ---- TAB 4: ORGANIZACIÓN, PAÍS/IDIOMA Y WHITE-LABEL ---- */
      if (activeTab === 'org' && canAdmin) {
        const pub = (await RifaApi.call('public.bootstrap', { orgSlug: org.slug }, { skipAuth: true })).organization;
        const b = pub.brand || {};

        $body.innerHTML = `
          <form id="orgBrandForm" class="row g-4">
            <div class="col-xl-7">
              <section class="panel-card p-4 p-lg-5">
                <h2 class="h4 mb-3">Configuración regional y marca</h2>
                <div class="row g-3">
                  <div class="col-md-6"><label class="form-label">Nombre comercial</label><input class="form-control" name="name" value="${UI.esc(pub.name)}" required /></div>
                  <div class="col-md-6"><label class="form-label">WhatsApp público (con código de país)</label><input class="form-control" name="phone" value="${UI.esc(pub.phone || '')}" placeholder="573001234567" /></div>
                  <div class="col-md-4"><label class="form-label">País</label><select class="form-select" name="country_code" id="orgCountrySel">${countryOptionsHtml(pub.country_code)}</select></div>
                  <div class="col-md-4"><label class="form-label">Moneda</label><input class="form-control" name="currency" id="orgCurrInput" value="${UI.esc(pub.currency)}" required /></div>
                  <div class="col-md-4"><label class="form-label">Idioma tienda</label>
                    <select class="form-select" name="language" id="orgLangSel">
                      <option value="es" ${pub.language === 'es' ? 'selected' : ''}>Español</option>
                      <option value="pt" ${pub.language === 'pt' ? 'selected' : ''}>Português (Brasil)</option>
                    </select>
                  </div>
                  <input type="hidden" name="phone_prefix" id="orgPrefInput" value="${UI.esc(pub.phone_prefix || '+593')}" />
                  <input type="hidden" name="id_validation_mode" id="orgDocMode" value="${UI.esc(pub.id_validation_mode || 'GENERIC_ID')}" />

                  <div class="col-12"><hr /></div>
                  <div class="col-md-4"><label class="form-label small">Color primario / CTA</label><input class="form-control form-control-color w-100" name="primary" type="color" value="${UI.esc(b.primary || '#28d17c')}" /></div>
                  <div class="col-md-4"><label class="form-label small">Secundario</label><input class="form-control form-control-color w-100" name="secondary" type="color" value="${UI.esc(b.secondary || '#0b0f0d')}" /></div>
                  <div class="col-md-4"><label class="form-label small">Fondo página</label><input class="form-control form-control-color w-100" name="background" type="color" value="${UI.esc(b.background || '#08110c')}" /></div>
                  <div class="col-md-4"><label class="form-label small">Tarjetas</label><input class="form-control form-control-color w-100" name="surface" type="color" value="${UI.esc(b.surface || '#132019')}" /></div>
                  <div class="col-md-4"><label class="form-label small">Cabecera</label><input class="form-control form-control-color w-100" name="header" type="color" value="${UI.esc(b.header || '#07100b')}" /></div>
                  <div class="col-md-4"><label class="form-label small">Pie de página</label><input class="form-control form-control-color w-100" name="footer" type="color" value="${UI.esc(b.footer || '#07100b')}" /></div>

                  <div class="col-12"><hr /></div>
                  <div class="col-md-5"><label class="form-label small">Título video tutorial</label><input class="form-control" name="tutorial_title" value="${UI.esc(pub.tutorial?.title || 'Cómo comprar')}" /></div>
                  <div class="col-md-7"><label class="form-label small">URL YouTube / Vimeo</label><input class="form-control" name="tutorial_url" value="${UI.esc(pub.tutorial?.url || '')}" placeholder="https://youtube.com/watch?v=..." /></div>
                  <div class="col-12"><label class="form-check"><input class="form-check-input" type="checkbox" name="tutorial_enabled" ${pub.tutorial?.enabled ? 'checked' : ''} /><span class="form-check-label small">Mostrar botón de video tutorial en la tienda</span></label></div>
                </div>
                <button class="btn btn-success rounded-pill px-4 mt-4" type="submit"><i class="bi bi-save me-1"></i>Guardar configuración</button>
              </section>
            </div>
            <div class="col-xl-5">
              <section class="panel-card p-4 mb-4">
                <h3 class="h5 mb-3">Logo de la organización</h3>
                ${b.logo_url ? `<img src="${UI.esc(b.logo_url)}" class="img-fluid rounded-3 mb-3" style="max-height:70px" />` : ''}
                <input class="form-control" id="orgLogoFile" type="file" accept="image/*" />
                <div class="form-text">Se muestra en la cabecera, pie de página y enlace público.</div>
              </section>
              <section class="panel-card p-4">
                <h3 class="h5 mb-3">Vista previa de paleta</h3>
                <div id="liveBrandPreview" class="brand-preview" style="--preview-primary:${UI.esc(b.primary || '#28d17c')};--preview-bg:${UI.esc(b.background || '#08110c')};--preview-surface:${UI.esc(b.surface || '#132019')};--preview-header:${UI.esc(b.header || '#07100b')};">
                  <div class="brand-preview-header mb-3"><strong>${UI.esc(pub.name)}</strong><span>Boletos · Ganadores</span></div>
                  <div class="brand-preview-body"><div><small>Tienda White-Label</small><div class="brand-preview-accent mt-2"></div></div><span class="brand-preview-button">Comprar</span></div>
                </div>
              </section>
            </div>
          </form>`;

        document.getElementById('orgCountrySel').onchange = (e) => {
          const c = I18n.getCountry(e.target.value);
          document.getElementById('orgCurrInput').value = c.currency;
          document.getElementById('orgPrefInput').value = c.phonePrefix;
          document.getElementById('orgLangSel').value = c.language;
          document.getElementById('orgDocMode').value = c.idMode;
        };

        const preview = document.getElementById('liveBrandPreview');
        document.querySelectorAll('#orgBrandForm input[type="color"]').forEach((inp) => {
          inp.oninput = () => {
            const map = { primary: '--preview-primary', background: '--preview-bg', surface: '--preview-surface', header: '--preview-header' };
            if (map[inp.name]) preview.style.setProperty(map[inp.name], inp.value);
          };
        });

        document.getElementById('orgBrandForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const brand = {
            primary: fd.get('primary'), secondary: fd.get('secondary'),
            background: fd.get('background'), surface: fd.get('surface'),
            header: fd.get('header'), footer: fd.get('footer'),
            language: fd.get('language'),
            tutorial_title: fd.get('tutorial_title'),
            tutorial_url: fd.get('tutorial_url'),
            tutorial_enabled: fd.get('tutorial_enabled') === 'on'
          };
          const f = document.getElementById('orgLogoFile').files[0];
          if (f) {
            const enc = await RifaApi.fileToOptimizedBase64(f);
            brand.logo_file_id = (await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'brand-logo', ...enc })).fileId;
          }
          await RifaApi.call('admin.org.update', {
            orgId: org.org_id, name: fd.get('name'), phone: fd.get('phone'),
            country_code: fd.get('country_code'), currency: fd.get('currency'),
            phone_prefix: fd.get('phone_prefix'), id_validation_mode: fd.get('id_validation_mode'),
            brand
          });
          UI.toast('Marca y configuración regional guardadas.');
          renderAdminPanel(UI, 'org');
        };
      }

      /* ---- TAB 5: EQUIPO ---- */
      if (activeTab === 'team' && canAdmin) {
        const team = await RifaApi.call('admin.team.list', { orgId: org.org_id });
        $body.innerHTML = `
          <div class="row g-4">
            <div class="col-xl-7">
              <section class="panel-card p-4">
                <h2 class="h4 mb-3">Colaboradores (${team.members.length} / ${team.maxTeamMembers})</h2>
                <div class="vstack gap-2">
                  ${team.members.map((m) => `
                    <div class="admin-prize-row">
                      <div><strong>${UI.esc(m.display_name)}</strong><div class="small text-secondary">${UI.esc(m.email)}</div></div>
                      <div class="d-flex align-items-center gap-2">
                        <span class="badge text-bg-${m.role === 'owner' ? 'success' : 'secondary'}">${UI.esc(m.role.toUpperCase())}</span>
                        ${isOwner && m.role !== 'owner' ? `<button class="btn btn-sm btn-outline-danger rounded-pill btn-rm-mem" data-id="${UI.esc(m.membership_id)}"><i class="bi bi-trash"></i></button>` : ''}
                      </div>
                    </div>`).join('')}
                </div>
              </section>
            </div>
            ${isOwner ? `
              <div class="col-xl-5">
                <section class="panel-card p-4">
                  <h2 class="h4 mb-3">Agregar colaborador</h2>
                  <form id="teamAddForm" class="d-grid gap-3">
                    <div><label class="form-label">Nombre</label><input class="form-control" name="displayName" required /></div>
                    <div><label class="form-label">Correo electrónico</label><input class="form-control" name="email" type="email" required /></div>
                    <div><label class="form-label">Rol</label>
                      <select class="form-select" name="role">
                        <option value="operator">Operador (aprueba/cancela pagos)</option>
                        <option value="admin">Admin (crea rifas y edita marca)</option>
                        <option value="viewer">Solo lectura</option>
                      </select>
                    </div>
                    <button class="btn btn-success rounded-pill" type="submit">Agregar colaborador</button>
                  </form>
                </section>
              </div>` : ''}
          </div>`;

        $body.querySelectorAll('.btn-rm-mem').forEach((b) => {
          b.onclick = async () => {
            if (!confirm('¿Quitar colaborador?')) return;
            await RifaApi.call('admin.team.remove', { orgId: org.org_id, membershipId: b.dataset.id });
            renderAdminPanel(UI, 'team');
          };
        });
        const tf = document.getElementById('teamAddForm');
        if (tf) {
          tf.onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData(tf);
            const res = await RifaApi.call('admin.team.add', { orgId: org.org_id, ...Object.fromEntries(fd.entries()) });
            if (res.tempPassword) {
              UI.openModal('Acceso creado', `<p>Entrega esta clave temporal a <strong>${UI.esc(res.email)}</strong>:</p><div class="p-3 rounded-3 border"><code>${UI.esc(res.tempPassword)}</code></div>`);
            } else UI.toast('Colaborador agregado.');
            renderAdminPanel(UI, 'team');
          };
        }
      }
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/login');
    }
  }

  return { renderPlatformPanel, renderAdminPanel };
})();