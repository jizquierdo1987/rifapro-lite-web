window.RifaAdminViews = (function () {
  const I18n = window.RifaI18n;
  let adminRenderSeq = 0;

  function openApprovedOrderModal(UI, org, reviewRes, onGoToInstant) {
    const s = reviewRes && reviewRes.orderSummary;
    if (!s) return;
    const wins = Array.isArray(reviewRes.instantWins) ? reviewRes.instantWins : [];
    const waDigits = String(s.customer_phone || '').replace(/\D/g, '');
    const orderLink = `${window.location.origin}/o/${encodeURIComponent(org.slug)}/pedido/${encodeURIComponent(s.order_code)}`;
    const ticketsStr = (s.ticket_numbers || []).join(', ');

    if (wins.length) {
      const winText = wins.map((w) => `#${w.ticketDisplay} (${w.rewardName})`).join(', ');
      const waMsg = encodeURIComponent(
        `¡Felicidades ${s.customer_name}! 🎉 Tu compra ${s.order_code} en ${org.name} fue aprobada y ¡GANASTE un premio instantáneo con el boleto ${winText}! 🏆\n\nAquí puedes ver y descargar tus boletos:\n${orderLink}\n\nEscríbenos por aquí para coordinar la entrega de tu premio.`
      );
      UI.openModal(
        '🏆 ¡Ganador de Premio Instantáneo!',
        `<div class="instant-win-banner mb-3">
          <div class="fw-bold mb-2" style="color:#fde047">Este pedido acertó ${wins.length} número(s) premiado(s):</div>
          <div class="d-flex flex-wrap gap-2">
            ${wins.map((w) => `<span class="badge ticket-chip-winner fs-6 px-3 py-2">👑 #${UI.esc(w.ticketDisplay)} · ${UI.esc(w.rewardName)}</span>`).join('')}
          </div>
        </div>
        <div class="small mb-3">
          <div><strong>Comprador:</strong> ${UI.esc(s.customer_name)}</div>
          ${s.customer_id_number ? `<div><strong>Documento (verificar antes de pagar):</strong> <code>${UI.esc(s.customer_id_number)}</code></div>` : ''}
          ${s.customer_phone ? `<div><strong>WhatsApp:</strong> ${UI.esc(s.customer_phone)}</div>` : ''}
          ${s.customer_city ? `<div><strong>Ubicación:</strong> ${UI.esc(s.customer_city)}</div>` : ''}
          <div><strong>Pedido:</strong> ${UI.esc(s.order_code)} · <strong>Boletos:</strong> ${UI.esc(ticketsStr)}</div>
        </div>
        <div class="d-flex flex-wrap gap-2">
          ${waDigits ? `<a class="btn btn-success rounded-pill flex-grow-1" href="https://wa.me/${waDigits}?text=${waMsg}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>Felicitar ganador por WhatsApp</a>` : ''}
          <button class="btn btn-outline-warning rounded-pill" id="btnModalGoInstant" type="button"><i class="bi bi-patch-check me-1"></i>Registrar entrega</button>
        </div>`
      );
      const btnGo = document.getElementById('btnModalGoInstant');
      if (btnGo) {
        btnGo.onclick = () => {
          const mEl = document.getElementById('liteModal');
          if (mEl && window.bootstrap) window.bootstrap.Modal.getOrCreateInstance(mEl).hide();
          if (onGoToInstant) onGoToInstant(s.raffle_uid);
        };
      }
      return;
    }

    if (waDigits) {
      const waMsg = encodeURIComponent(
        `¡Hola ${s.customer_name}! ✅ Tu pago en ${org.name} (${s.order_code}) fue aprobado.\nTus boletos asignados son: ${ticketsStr}\n\nDescarga tu boleto digital aquí:\n${orderLink}`
      );
      UI.openModal(
        '✅ Pago aprobado',
        `<p class="small mb-2">Pedido <strong>${UI.esc(s.order_code)}</strong> de <strong>${UI.esc(s.customer_name)}</strong> confirmado.</p>
        <div class="small text-secondary mb-3">Boletos: <strong>${UI.esc(ticketsStr)}</strong></div>
        <a class="btn btn-success rounded-pill w-100" href="https://wa.me/${waDigits}?text=${waMsg}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>Enviar confirmación y boletos por WhatsApp</a>`
      );
    }
  }

  function countryOptionsHtml(selected) {
    return Object.values(I18n.COUNTRIES).map((c) =>
      `<option value="${c.code}" ${String(selected || 'EC').toUpperCase() === c.code ? 'selected' : ''}>${c.name} (${c.currency} · ${c.phonePrefix})</option>`
    ).join('');
  }

  function downloadOrdersCsv(orders, raffleMap, orgSlug) {
    const headers = ['Pedido', 'Fecha', 'Rifa', 'Estado', 'Comprador', 'Documento', 'Correo', 'Telefono', 'Cantidad', 'Boletos', 'Total', 'Moneda', 'Referencia', 'Fecha_Pago'];
    const escCsv = (val) => '"' + String(val ?? '').replace(/"/g, '""') + '"';
    const rows = orders.map((o) => [
      o.order_code,
      String(o.created_at || '').slice(0, 19).replace('T', ' '),
      (raffleMap[o.raffle_uid] && raffleMap[o.raffle_uid].title) || o.raffle_uid,
      o.status,
      o.customer.name,
      o.customer.id_number,
      o.customer.email,
      o.customer.phone,
      o.quantity,
      o.tickets.join(' | '),
      Number(o.subtotal || 0).toFixed(2),
      o.currency,
      o.payment_ref || '',
      String(o.paid_at || '').slice(0, 19).replace('T', ' ')
    ].map(escCsv).join(','));

    const csv = '\uFEFF' + [headers.map(escCsv).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ventas-${orgSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
    const mySeq = ++adminRenderSeq;
    const session = RifaApi.getSession();
    if (!session) return UI.navigate('/login');
    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'admin', isPlatformOwner: session.user?.platform_role === 'owner' });
    UI.renderFooter({ mode: 'platform' });
    UI.showSpinner();

    try {
      const orgId = session.activeOrg?.org_id || session.memberships?.[0]?.org_id || '';
      const dash = await RifaApi.call('admin.dashboard', { orgId });
      if (mySeq !== adminRenderSeq) return;
      const org = dash.organization;
      const role = dash.role;
      const canOperate = ['operator', 'admin', 'owner'].includes(role);
      const canAdmin = ['admin', 'owner'].includes(role);
      const isOwner = role === 'owner';
      const fmt = (v, c) => I18n.formatMoney(v, c || org.currency, org.country_code);
      const raffleMap = {};
      dash.raffles.forEach((r) => { raffleMap[r.raffle_uid] = r; });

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
              ${canAdmin ? `<button class="btn ${activeTab === 'works' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="works"><i class="bi bi-building-check me-1"></i>Obras</button>` : ''}
              ${canOperate ? `<button class="btn ${activeTab === 'contributions' ? 'btn-success' : 'btn-outline-light'} rounded-pill px-4" data-atab="contributions"><i class="bi bi-heart me-1"></i>Aportes</button>` : ''}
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

      /* ---- TAB 1: PEDIDOS, FILTROS, EXPORTACIÓN CSV E INSPECTOR DE BOLETOS ---- */
      if (activeTab === 'orders') {
        const filters = { raffleUid: '', status: '', query: '' };
        const openProofModal = async (orderCode) => {
          try {
            const p = await RifaApi.call('admin.order.proof', { orgId: org.org_id, orderCode });
            if (mySeq !== adminRenderSeq) return;
            UI.openModal(`Comprobante · ${p.orderCode}`, p.mimeType === 'application/pdf'
              ? `<iframe src="${p.dataUrl}" style="width:100%;height:70vh;border:0"></iframe>`
              : `<img src="${p.dataUrl}" class="img-fluid rounded-3" alt="Comprobante" />`);
          } catch (err) { UI.toast(err.message, true); }
        };

        $body.innerHTML = `
          <div class="row g-3 mb-4" id="ordersKpiRow"></div>

          <div class="row g-3 mb-4">
            <div class="col-xl-7">
              <section class="panel-card p-3 p-lg-4 h-100">
                <div class="small text-secondary fw-semibold mb-2"><i class="bi bi-funnel me-1"></i>Filtrar ventas</div>
                <div class="row g-2">
                  <div class="col-md-4">
                    <select id="fltRaffle" class="form-select form-select-sm">
                      <option value="">Todas las rifas</option>
                      ${dash.raffles.map((r) => `<option value="${UI.esc(r.raffle_uid)}">${UI.esc(r.title)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-md-3">
                    <select id="fltStatus" class="form-select form-select-sm">
                      <option value="">Todos los estados</option>
                      <option value="payment_uploaded">Comprobante recibido</option>
                      <option value="pending_payment">Pendiente de pago</option>
                      <option value="paid">Pagado</option>
                      <option value="cancelled">Cancelado</option>
                      <option value="expired">Expirado</option>
                    </select>
                  </div>
                  <div class="col-md-5">
                    <input id="fltQuery" class="form-control form-control-sm" placeholder="Buscar pedido, cliente, correo, ref. o boleto…" />
                  </div>
                </div>
              </section>
            </div>
            <div class="col-xl-5">
              <section class="panel-card p-3 p-lg-4 h-100">
                <div class="small text-secondary fw-semibold mb-2"><i class="bi bi-search me-1"></i>Inspector de boleto (ver propietario)</div>
                <form id="ticketInspectorForm" class="row g-2">
                  <div class="col-5">
                    <select id="inspRaffle" class="form-select form-select-sm" required>
                      ${dash.raffles.length
                        ? dash.raffles.map((r) => `<option value="${UI.esc(r.raffle_uid)}">${UI.esc(r.title)}</option>`).join('')
                        : '<option value="">Sin rifas</option>'}
                    </select>
                  </div>
                  <div class="col-4">
                    <input id="inspNumber" class="form-control form-control-sm" inputmode="numeric" placeholder="Ej. 0476" required />
                  </div>
                  <div class="col-3">
                    <button id="btnInsp" class="btn btn-sm btn-success w-100 rounded-pill" type="submit">Buscar</button>
                  </div>
                </form>
              </section>
            </div>
          </div>

          <section class="panel-card overflow-hidden">
            <div class="p-4 border-bottom border-secondary-subtle d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <h2 class="h4 mb-1">Pedidos <span id="ordersFilteredCount" class="badge text-bg-secondary ms-1"></span></h2>
                <p class="text-secondary small mb-0">Verifica el comprobante acreditado en tu cuenta antes de aprobar.</p>
              </div>
              <div class="d-flex flex-wrap gap-2">
                <button id="btnExportCsv" class="btn btn-outline-light rounded-pill btn-sm" type="button"><i class="bi bi-filetype-csv me-1"></i>Exportar CSV</button>
                <button id="btnRefreshOrders" class="btn btn-outline-success rounded-pill btn-sm" type="button"><i class="bi bi-arrow-clockwise me-1"></i>Actualizar</button>
              </div>
            </div>
            <div class="table-responsive">
              <table class="table table-dark table-hover align-middle admin-table mb-0">
                <thead><tr><th>Pedido</th><th>Rifa</th><th>Comprador</th><th>Boletos</th><th>Total</th><th>Estado</th><th>Pago</th><th class="text-end">Acciones</th></tr></thead>
                <tbody id="ordersTableBody"></tbody>
              </table>
            </div>
          </section>`;

        let currentFiltered = [];

        const paintOrders = () => {
          const q = filters.query.trim().toLowerCase();
          currentFiltered = dash.orders.filter((o) => {
            if (filters.raffleUid && o.raffle_uid !== filters.raffleUid) return false;
            if (filters.status && o.status !== filters.status) return false;
            if (q) {
              const hay = [
                o.order_code, o.payment_ref, o.customer.name, o.customer.email,
                o.customer.phone, o.customer.id_number, o.tickets.join(' ')
              ].join(' ').toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });

          const scopedRaffles = filters.raffleUid
            ? dash.raffles.filter((r) => r.raffle_uid === filters.raffleUid)
            : dash.raffles;
          const totals = scopedRaffles.reduce((acc, r) => ({
            total: acc.total + Number(r.total_tickets || 0),
            sold: acc.sold + Number(r.sold_count || 0),
            res: acc.res + Number(r.reserved_count || 0)
          }), { total: 0, sold: 0, res: 0 });
          const paidSum = currentFiltered.filter((o) => o.status === 'paid').reduce((s, o) => s + Number(o.subtotal || 0), 0);

          document.getElementById('ordersKpiRow').innerHTML = `
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value">${Math.max(0, totals.total - totals.sold - totals.res).toLocaleString()}</span><span class="metric-label">Disponibles</span></div></div>
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value">${totals.res.toLocaleString()}</span><span class="metric-label">Reservados</span></div></div>
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value text-success">${totals.sold.toLocaleString()}</span><span class="metric-label">Vendidos</span></div></div>
            <div class="col-sm-6 col-xl-3"><div class="metric-card admin-metric"><span class="metric-value">${fmt(paidSum)}</span><span class="metric-label">Recaudado (filtro)</span></div></div>`;

          document.getElementById('ordersFilteredCount').textContent = String(currentFiltered.length);
          const $tbody = document.getElementById('ordersTableBody');
          const isPt = I18n.getLang(org) === 'pt';

          $tbody.innerHTML = currentFiltered.length ? currentFiltered.map((o) => {
            const badge = {
              pending_payment: ['warning', 'Pendiente'],
              payment_uploaded: ['info', 'Comprobante'],
              paid: ['success', 'Pagado'],
              cancelled: ['danger', 'Cancelado'],
              expired: ['secondary', 'Expirado']
            }[o.status] || ['secondary', o.status];
            const waPhone = String(o.customer.phone || '').replace(/\D/g, '');
            const rTitle = (raffleMap[o.raffle_uid] && raffleMap[o.raffle_uid].title) || o.raffle_uid;
            const dupOrders = Array.isArray(o.duplicate_ref_orders) ? o.duplicate_ref_orders : [];
            const confirmMsg = encodeURIComponent(
              isPt
                ? `Olá ${o.customer.name}, seu pagamento do pedido ${o.order_code} (${rTitle}) foi APROVADO! Seus números confirmados: ${o.tickets.join(', ')}. Boa sorte!`
                : `Hola ${o.customer.name}, tu pago del pedido ${o.order_code} (${rTitle}) fue APROBADO. Tus boletos confirmados son: ${o.tickets.join(', ')}. ¡Mucha suerte!`
            );
            return `
              <tr>
                <td><strong>${UI.esc(o.order_code)}</strong><small class="d-block text-secondary">${UI.esc(String(o.created_at || '').slice(0, 16).replace('T', ' '))}</small></td>
                <td class="small">${UI.esc(rTitle)}</td>
                <td><strong>${UI.esc(o.customer.name)}</strong><small class="d-block text-secondary">${UI.esc(o.customer.email)}</small>${waPhone ? `<a class="small" href="https://wa.me/${waPhone}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>${UI.esc(o.customer.phone)}</a>` : ''}</td>
                <td><strong>${o.quantity}</strong><small class="d-block text-secondary ticket-cell">${UI.esc(o.tickets.join(', '))}</small></td>
                <td class="fw-bold">${fmt(o.subtotal, o.currency)}</td>
                <td><span class="badge text-bg-${badge[0]}">${badge[1]}</span></td>
                <td>
                  <span class="d-block small">${UI.esc(o.payment_ref || 'Sin ref.')}</span>
                  ${dupOrders.length ? `<span class="badge text-bg-danger mt-1 d-inline-block" title="Misma referencia en: ${UI.esc(dupOrders.join(', '))}"><i class="bi bi-exclamation-triangle-fill me-1"></i>Ref. repetida (${UI.esc(dupOrders.slice(0, 2).join(', '))})</span>` : ''}
                  ${o.has_proof ? `<button class="btn btn-link btn-sm p-0 d-block btn-proof" data-code="${UI.esc(o.order_code)}">Ver comprobante</button>` : ''}
                </td>
                <td class="text-end">
                  ${canOperate && ['pending_payment', 'payment_uploaded'].includes(o.status) ? `
                    <div class="btn-group btn-group-sm">
                      <button class="btn btn-success btn-ord-act" data-code="${UI.esc(o.order_code)}" data-dec="approve"><i class="bi bi-check-lg me-1"></i>Aprobar</button>
                      <button class="btn btn-outline-danger btn-ord-act" data-code="${UI.esc(o.order_code)}" data-dec="cancel" title="Cancelar"><i class="bi bi-x-lg"></i></button>
                    </div>` : (o.status === 'paid' && waPhone ? `
                    <a class="btn btn-sm btn-outline-success rounded-pill" href="https://wa.me/${waPhone}?text=${confirmMsg}" target="_blank" rel="noopener" title="Enviar boletos confirmados por WhatsApp"><i class="bi bi-whatsapp me-1"></i>Confirmar</a>` : '<span class="small text-secondary">—</span>')}
                </td>
              </tr>`;
          }).join('') : '<tr><td colspan="8" class="text-center py-5 text-secondary">No hay pedidos que coincidan con el filtro.</td></tr>';

          $tbody.querySelectorAll('.btn-proof').forEach((b) => { b.onclick = () => openProofModal(b.dataset.code); });
          $tbody.querySelectorAll('.btn-ord-act').forEach((b) => {
            b.onclick = async () => {
              const ordObj = dash.orders.find((x) => x.order_code === b.dataset.code);
              const dupList = (ordObj && Array.isArray(ordObj.duplicate_ref_orders)) ? ordObj.duplicate_ref_orders : [];
              const warnDup = (b.dataset.dec === 'approve' && dupList.length)
                ? `⚠️ ALERTA: El comprobante "${ordObj.payment_ref}" ya fue usado en otro pedido (${dupList.join(', ')}).\n\n`
                : '';
              if (!confirm(`${warnDup}¿Confirmas ${b.dataset.dec === 'approve' ? 'APROBAR' : 'CANCELAR'} el pedido ${b.dataset.code}?`)) return;
              b.disabled = true;
              try {
                const dec = b.dataset.dec;
                const r = await RifaApi.call('admin.order.review', { orgId: org.org_id, orderCode: b.dataset.code, decision: dec });
                if (mySeq !== adminRenderSeq) return;
                const winsCount = (r.instantWins && r.instantWins.length) || (r.instantAwards && r.instantAwards.length) || 0;
                let msg = winsCount
                  ? `Aprobado + ¡${winsCount} premio(s) instantáneo(s)!`
                  : `Pedido actualizado: ${r.status}`;
                if (r.emailStatus === 'sent') msg += ' · Correo enviado.';
                else if (r.emailStatus === 'error') msg += ' · Aviso: falló envío de correo.';
                UI.toast(msg, r.emailStatus === 'error');
                await renderAdminPanel(UI, 'orders');
                if (dec === 'approve' && r.orderSummary) {
                  openApprovedOrderModal(UI, org, r, (rUid) => renderAdminPanel(UI, 'raffle-cfg', rUid));
                }
              } catch (err) { UI.toast(err.message, true); b.disabled = false; }
            };
          });
        };

        document.getElementById('fltRaffle').onchange = (e) => { filters.raffleUid = e.target.value; paintOrders(); };
        document.getElementById('fltStatus').onchange = (e) => { filters.status = e.target.value; paintOrders(); };
        document.getElementById('fltQuery').oninput = (e) => { filters.query = e.target.value; paintOrders(); };
        document.getElementById('btnRefreshOrders').onclick = () => renderAdminPanel(UI, 'orders');
        document.getElementById('btnExportCsv').onclick = () => {
          if (!currentFiltered.length) return UI.toast('No hay pedidos en el filtro para exportar.', true);
          downloadOrdersCsv(currentFiltered, raffleMap, org.slug);
          UI.toast(`Exportados ${currentFiltered.length} pedido(s) a CSV.`);
        };

        document.getElementById('ticketInspectorForm').onsubmit = async (e) => {
          e.preventDefault();
          const rUid = document.getElementById('inspRaffle').value;
          const tNum = document.getElementById('inspNumber').value.trim();
          if (!rUid || !tNum) return;
          const btn = document.getElementById('btnInsp');
          btn.disabled = true;
          try {
            const res = await RifaApi.call('admin.ticket.lookup', { orgId: org.org_id, raffleUid: rUid, ticketNumber: tNum });
            const stColor = { '0': 'secondary', '1': 'warning', '2': 'info', '3': 'success', '4': 'danger' }[res.json_state] || 'secondary';
            const wa = res.customer?.phone ? String(res.customer.phone).replace(/\D/g, '') : '';
            UI.openModal(`Boleto #${res.ticket_display} · ${res.raffle_title}`, `
              <div class="d-flex justify-content-between align-items-center mb-3">
                <div><small class="text-secondary d-block">Estado actual en JSON</small><strong class="fs-5">${UI.esc(res.state_label)}</strong></div>
                <span class="badge text-bg-${stColor} fs-6">#${UI.esc(res.ticket_display)}</span>
              </div>
              ${res.order ? `
                <div class="admin-action-summary mb-3">
                  <div class="admin-action-summary-row"><span>Pedido</span><strong>${UI.esc(res.order.order_code)} (${UI.esc(res.order.status)})</strong></div>
                  <div class="admin-action-summary-row"><span>Titular</span><strong>${UI.esc(res.customer?.name || '—')}</strong></div>
                  <div class="admin-action-summary-row"><span>Documento</span><strong>${UI.esc(res.customer?.id_number || '—')}</strong></div>
                  <div class="admin-action-summary-row"><span>Correo</span><strong>${UI.esc(res.customer?.email || '—')}</strong></div>
                  <div class="admin-action-summary-row"><span>Teléfono</span><strong>${UI.esc(res.customer?.phone || '—')}</strong></div>
                  <div class="admin-action-summary-row"><span>Ubicación</span><strong>${UI.esc([res.customer?.city, res.customer?.province].filter(Boolean).join(', ') || '—')}</strong></div>
                  <div class="admin-action-summary-row"><span>Total / Ref.</span><strong>${fmt(res.order.subtotal, res.order.currency)} · ${UI.esc(res.order.payment_ref || 'Sin ref.')}</strong></div>
                  <div class="admin-action-summary-row"><span>Todos sus boletos</span><strong>${UI.esc(res.order.all_tickets.join(', '))}</strong></div>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  ${wa ? `<a class="btn btn-success rounded-pill btn-sm" href="https://wa.me/${wa}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>Escribir por WhatsApp</a>` : ''}
                  ${res.order.has_proof ? `<button id="btnInspProof" class="btn btn-outline-info rounded-pill btn-sm" type="button"><i class="bi bi-file-earmark-image me-1"></i>Ver comprobante</button>` : ''}
                </div>` : '<div class="alert alert-secondary mb-0">Este número no tiene ningún pedido asociado todavía.</div>'}`);
            const btnP = document.getElementById('btnInspProof');
            if (btnP && res.order) btnP.onclick = () => openProofModal(res.order.order_code);
          } catch (err) { UI.toast(err.message, true); }
          finally { btn.disabled = false; }
        };

        paintOrders();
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
                    <div class="mt-3 small text-secondary">Precio: <strong>${fmt(r.ticket_price)}</strong></div>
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
                <div class="col-md-5"><label class="form-label">Premio principal *</label><input class="form-control" name="prizeName" required /></div>
                <div class="col-md-3"><label class="form-label">Precio (${UI.esc(org.currency)}) *</label><input class="form-control" name="ticketPrice" type="number" step="0.01" min="0.01" required /></div>
                <div class="col-md-2"><label class="form-label">Total boletos *</label><input class="form-control" name="totalTickets" type="number" min="10" max="50000" value="1000" required /></div>
                <div class="col-md-2"><label class="form-label">Compra mínima</label><input class="form-control" name="minTickets" type="number" min="1" max="50" value="1" /></div>
                <div class="col-md-4"><label class="form-label">Asignación</label>
                  <select class="form-select" name="assignmentMode">
                    <option value="mixed_unique">Mixta (elegir o aleatoria)</option>
                    <option value="random_unique">Solo aleatoria</option>
                    <option value="selectable_unique">Solo manual</option>
                  </select>
                </div>
                <div class="col-md-3"><label class="form-label">Fecha sorteo (reloj)</label><input class="form-control" name="drawAt" type="datetime-local" /></div>
                <div class="col-md-3"><label class="form-label">Etiqueta (ej. PREMIUM)</label><input class="form-control" name="badgeLabel" maxlength="24" placeholder="Opcional" /></div>
                <div class="col-md-2"><label class="form-label">Núm. inicial</label><input class="form-control" name="startNumber" type="number" value="0" /></div>
                <div class="col-md-6 d-flex align-items-center gap-4">
                  <label class="form-check mb-0"><input class="form-check-input" type="checkbox" name="setAsFeatured" checked /><span class="form-check-label small">Mostrar como principal</span></label>
                  <label class="form-check mb-0"><input class="form-check-input" type="checkbox" name="showTopBuyers" /><span class="form-check-label small">Activar Top Compradores</span></label>
                </div>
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
              payload.minTickets = Number(fd.get('minTickets') || 1);
              payload.setAsFeatured = fd.get('setAsFeatured') === 'on';
              payload.showTopBuyers = fd.get('showTopBuyers') === 'on';
              const created = await RifaApi.call('admin.raffle.create', payload);
              UI.toast('Rifa creada con inventario JSON.');
              renderAdminPanel(UI, 'raffle-cfg', created.raffle_uid);
            } catch (err) { UI.toast(err.message, true); btn.disabled = false; }
          };
        }
      }

      /* ---- SUBVISTA: CONFIGURADOR COMPLETO DE UNA RIFA ---- */
      /* ---- SUBVISTA: CONFIGURADOR COMPLETO DE UNA RIFA ---- */
      if (activeTab === 'raffle-cfg' && subParam) {
        const det = await RifaApi.call('admin.raffle.details', { orgId: org.org_id, raffleUid: subParam });
        if (mySeq !== adminRenderSeq) return;
        const rf = det.raffle;
        const rfMeta = (() => { try { return JSON.parse(rf.social_json || '{}'); } catch (_) { return {}; } })();
        const rfDrawLocal = rf.draw_at ? (() => {
          const d = new Date(rf.draw_at);
          return isNaN(d.getTime()) ? String(rf.draw_at).slice(0, 16) : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        })() : '';
        const isRand = String(rf.assignment_mode || 'random_unique') === 'random_unique';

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
                  <div class="col-md-4"><label class="form-label">Compra mínima</label><input class="form-control" name="minTickets" type="number" min="1" max="50" value="${Number(rfMeta.min_tickets || 1)}" /></div>
                  <div class="col-md-4"><label class="form-label">Meta (%)</label><input class="form-control" name="drawTriggerPct" type="number" min="1" max="100" value="${Number(rf.draw_trigger_pct || 100)}" /></div>
                  <div class="col-md-5"><label class="form-label">Fecha sorteo (reloj)</label><input class="form-control" name="drawAt" type="datetime-local" value="${UI.esc(rfDrawLocal)}" /></div>
                  <div class="col-md-4"><label class="form-label">Etiqueta (PREMIUM / FLASH)</label><input class="form-control" name="badgeLabel" maxlength="24" value="${UI.esc(rfMeta.badge_label || '')}" /></div>
                  <div class="col-md-3"><label class="form-label">WhatsApp</label><input class="form-control" name="whatsapp" value="${UI.esc(rf.whatsapp || '')}" /></div>
                  <div class="col-12 d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div class="d-flex flex-wrap gap-3">
                      <label class="form-check mb-0"><input class="form-check-input" type="checkbox" name="setAsFeatured" ${org.featured_raffle_uid === rf.raffle_uid ? 'checked' : ''} /><span class="form-check-label small">Principal</span></label>
                      <label class="form-check mb-0"><input class="form-check-input" type="checkbox" name="showTopBuyers" ${rfMeta.show_top_buyers ? 'checked' : ''} /><span class="form-check-label small">Top Compradores</span></label>
                    </div>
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
                  <div class="alert alert-success small mb-2">
                    <strong>Bloqueados (${det.instant.wonItems.length} / ${det.instant.totalCount || det.instant.wonItems.length} salieron).</strong><br />
                    Sello: <code class="text-break">${UI.esc(det.instant.commitment || '')}</code>
                  </div>
                  <form id="instVisForm" class="d-grid gap-2 mt-2">
                    <label class="form-label small mb-0">Visibilidad en la tienda</label>
                    <select class="form-select form-select-sm" name="visibility">
                      ${isRand ? `<option value="all_numbers" ${det.instant.visibility === 'all_numbers' ? 'selected' : ''}>Cuadrícula completa (tachar ¡SALIÓ!)</option>` : ''}
                      <option value="won_only" ${det.instant.visibility === 'won_only' ? 'selected' : ''}>Solo mostrar cuando ya salieron</option>
                      <option value="hidden" ${det.instant.visibility === 'hidden' ? 'selected' : ''}>Ocultar sección</option>
                    </select>
                    ${!isRand ? '<div class="form-text text-warning small">Rifa manual/mixta: la cuadrícula completa está bloqueada por seguridad.</div>' : ''}
                    <button class="btn btn-outline-success btn-sm rounded-pill" type="submit">Actualizar visibilidad</button>
                  </form>
                  ${(det.instant.wonDetailed && det.instant.wonDetailed.length) ? `
                    <div class="border-top border-secondary-subtle mt-3 pt-3">
                      <div class="small fw-bold text-warning mb-2"><i class="bi bi-trophy-fill me-1"></i>Ganadores por entregar / entregados (${det.instant.wonDetailed.length})</div>
                      <div class="vstack gap-2">
                        ${det.instant.wonDetailed.map((w, idx) => {
                          const waD = String(w.customerPhone || '').replace(/\D/g, '');
                          const waM = encodeURIComponent(`¡Felicidades ${w.customerName}! 🎉 Ganaste el premio instantáneo ${w.rewardName} con el boleto #${w.ticketDisplay} en ${org.name} (pedido ${w.orderCode}). Escríbenos para coordinar la entrega.`);
                          return `
                            <div class="p-2 rounded-3 border border-secondary-subtle">
                              <div class="d-flex justify-content-between align-items-center gap-2">
                                <div>
                                  <span class="badge ticket-chip-winner">👑 #${UI.esc(w.ticketDisplay)}</span>
                                  <strong class="small ms-1">${UI.esc(w.rewardName)}</strong>
                                </div>
                                <span class="badge text-bg-${w.delivered ? 'success' : 'warning'}">${w.delivered ? 'Entregado' : 'Pendiente'}</span>
                              </div>
                              <div class="small text-secondary mt-1">
                                <strong>${UI.esc(w.customerName)}</strong>${w.customerIdNumber ? ` · ID: <code>${UI.esc(w.customerIdNumber)}</code>` : ''}${w.customerCity ? ` · ${UI.esc(w.customerCity)}` : ''}
                              </div>
                              <div class="d-flex flex-wrap gap-1 mt-2">
                                ${waD ? `<a class="btn btn-xs btn-sm btn-outline-success rounded-pill py-0 px-2" href="https://wa.me/${waD}?text=${waM}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>WhatsApp</a>` : ''}
                                <button class="btn btn-sm btn-outline-warning rounded-pill py-0 px-2 btn-deliver-inst" data-w-idx="${idx}" type="button">
                                  <i class="bi bi-patch-check me-1"></i>${w.delivered ? 'Editar evidencia' : 'Marcar entregado'}
                                </button>
                                ${w.evidenceUrl ? `<a class="btn btn-sm btn-outline-light rounded-pill py-0 px-2" href="${UI.esc(w.evidenceUrl)}" target="_blank" rel="noopener"><i class="bi bi-eye me-1"></i>Evidencia</a>` : ''}
                              </div>
                            </div>`;
                        }).join('')}
                      </div>
                    </div>` : ''}
                ` : `
                  <p class="small text-secondary mb-2">Genera números premiados al azar antes de tener ventas. Acción irreversible.</p>
                  <form id="instLockForm" class="row g-2">
                    <div class="col-md-6"><input class="form-control form-control-sm" name="name" placeholder="Ej. Premio RD$ 5,000" required /></div>
                    <div class="col-md-3"><input class="form-control form-control-sm" name="rewardValue" type="number" step="0.01" placeholder="Valor" /></div>
                    <div class="col-md-3"><input class="form-control form-control-sm" name="quantity" type="number" min="1" max="100" value="10" required /></div>
                    <div class="col-12">
                      <select class="form-select form-select-sm" name="visibility">
                        ${isRand ? '<option value="all_numbers" selected>Mostrar cuadrícula completa y tachar ¡SALIÓ!</option>' : ''}
                        <option value="won_only" ${!isRand ? 'selected' : ''}>Ocultar pendientes (mostrar solo al salir)</option>
                      </select>
                      ${!isRand ? '<div class="form-text text-warning small">Para mostrar la cuadrícula previa estilo ¡SALIÓ!, crea la rifa en modo "Solo aleatoria".</div>' : ''}
                    </div>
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
          await RifaApi.call('admin.raffle.update', {
            orgId: org.org_id,
            raffleUid: rf.raffle_uid,
            ...Object.fromEntries(fd.entries()),
            minTickets: Number(fd.get('minTickets') || 1),
            setAsFeatured: fd.get('setAsFeatured') === 'on',
            showTopBuyers: fd.get('showTopBuyers') === 'on'
          });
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
              orgId: org.org_id,
              raffleUid: rf.raffle_uid,
              visibility: fd.get('visibility') || 'won_only',
              rewards: [{ reward_id: 'rw_1', name: fd.get('name'), reward_type: 'cash', reward_value: Number(fd.get('rewardValue') || 0), quantity: Number(fd.get('quantity')) }]
            });
            UI.toast('Premios instantáneos sellados con SHA-256.');
            renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
          };
        }

        const instVisForm = document.getElementById('instVisForm');
        if (instVisForm) {
          instVisForm.onsubmit = async (e) => {
            e.preventDefault();
            try {
              await RifaApi.call('admin.instant.visibility', {
                orgId: org.org_id,
                raffleUid: rf.raffle_uid,
                visibility: new FormData(instVisForm).get('visibility')
              });
              UI.toast('Visibilidad actualizada.');
              renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
            } catch (err) { UI.toast(err.message, true); }
          };
        }

        $body.querySelectorAll('.btn-deliver-inst').forEach((btn) => {
          btn.onclick = () => {
            const w = (det.instant.wonDetailed || [])[Number(btn.dataset.wIdx)];
            if (!w) return;
            UI.openModal(
              `Entrega premio #${w.ticketDisplay}`,
              `<div class="small text-secondary mb-3">
                <strong>${UI.esc(w.rewardName)}</strong> · Comprador: <strong>${UI.esc(w.customerName)}</strong>
                ${w.customerIdNumber ? `<br />Verifica documento antes de entregar: <code>${UI.esc(w.customerIdNumber)}</code>` : ''}
              </div>
              <form id="instDeliverForm" class="vstack gap-3">
                <div>
                  <label class="form-label small">Nombre público a mostrar en la tienda *</label>
                  <input class="form-control" name="publicWinnerName" value="${UI.esc(w.winnerName || w.publicNameDefault || '')}" required placeholder="Ej. Jaime I." />
                </div>
                <div>
                  <label class="form-label small">Foto de entrega o comprobante (opcional)</label>
                  <input class="form-control" id="instEvFile" type="file" accept="image/*" />
                </div>
                <div>
                  <label class="form-label small">O enlace a video / publicación (Instagram, TikTok, YouTube)</label>
                  <input class="form-control" name="evidenceUrl" type="url" value="${UI.esc(w.evidenceType === 'link' ? w.evidenceUrl : '')}" placeholder="https://..." />
                </div>
                <div>
                  <label class="form-label small">Nota interna (opcional)</label>
                  <input class="form-control" name="deliveryNote" value="${UI.esc(w.deliveryNote || '')}" placeholder="Ej. Transferido a Banco Popular" />
                </div>
                <button id="btnConfirmDeliver" class="btn btn-success rounded-pill" type="submit"><i class="bi bi-patch-check-fill me-1"></i>Confirmar entrega y publicar</button>
              </form>`
            );

            document.getElementById('instDeliverForm').onsubmit = async (e) => {
              e.preventDefault();
              const subBtn = document.getElementById('btnConfirmDeliver');
              subBtn.disabled = true;
              try {
                const fd = new FormData(e.target);
                let evidenceFileId = '';
                const f = document.getElementById('instEvFile').files[0];
                if (f) {
                  const enc = await RifaApi.fileToOptimizedBase64(f);
                  evidenceFileId = (await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'evidence', ...enc })).fileId;
                }
                await RifaApi.call('admin.instant.deliver', {
                  orgId: org.org_id,
                  raffleUid: rf.raffle_uid,
                  ticketKey: w.ticketKey,
                  publicWinnerName: fd.get('publicWinnerName'),
                  evidenceUrl: fd.get('evidenceUrl') || '',
                  evidenceFileId,
                  deliveryNote: fd.get('deliveryNote') || ''
                });
                const mEl = document.getElementById('liteModal');
                if (mEl && window.bootstrap) window.bootstrap.Modal.getOrCreateInstance(mEl).hide();
                UI.toast('Entrega registrada y publicada en la tienda.');
                renderAdminPanel(UI, 'raffle-cfg', rf.raffle_uid);
              } catch (err) {
                UI.toast(err.message, true);
                subBtn.disabled = false;
              }
            };
          };
        });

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

      /* ---- TAB 3: MÉTODOS DE PAGO ---- */
      /* ---- TAB 3: MÉTODOS DE PAGO ---- */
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
                        <div class="small text-secondary">${UI.esc([m.holder_name, m.holder_id ? 'ID: ' + m.holder_id : '', m.account_email].filter(Boolean).join(' · '))}</div>
                        ${m.payment_url ? `<a class="small" href="${UI.esc(m.payment_url)}" target="_blank" rel="noopener">${UI.esc(m.payment_url)}</a>` : ''}
                      </div>
                      <div class="d-flex gap-2">
                        <button class="btn btn-sm btn-outline-info rounded-pill btn-edit-pm" data-id="${UI.esc(m.method_id)}" title="Editar"><i class="bi bi-pencil"></i></button>
                        <button class="btn btn-sm btn-outline-danger rounded-pill btn-del-pm" data-id="${UI.esc(m.method_id)}" title="Eliminar"><i class="bi bi-trash"></i></button>
                      </div>
                    </div>`).join('') || '<p class="text-secondary">Aún no hay métodos configurados.</p>'}
                </div>
              </section>
            </div>
            <div class="col-xl-5">
              <section class="panel-card p-4">
                <div class="d-flex justify-content-between align-items-center mb-3">
                  <h2 class="h4 mb-0" id="pmFormTitle">Agregar cuenta / PayPal / QR</h2>
                  <button class="btn btn-sm btn-outline-secondary rounded-pill d-none" id="btnCancelPmEdit" type="button">Cancelar</button>
                </div>
                <form id="pmAddForm" class="row g-2">
                  <input type="hidden" name="methodId" id="pmEditId" value="" />
                  <div class="col-md-6"><label class="form-label small">Tipo</label>
                    <select class="form-select form-select-sm" name="type">
                      <option value="bank_transfer">Transferencia bancaria</option>
                      <option value="wallet_qr">Billetera / DeUna / PIX / Yape (QR)</option>
                      <option value="payment_link">PayPal / Tarjeta / Link de pago</option>
                    </select>
                  </div>
                  <div class="col-md-6"><label class="form-label small">Nombre visible *</label><input class="form-control form-control-sm" name="name" placeholder="Ej. Banco Pichincha / PayPal" required /></div>
                  <div class="col-12"><label class="form-label small">Descripción corta (opcional)</label><input class="form-control form-control-sm" name="description" placeholder="Ej. Transferencia o pago internacional" /></div>
                  <div class="col-md-6"><label class="form-label small">Banco / Plataforma</label><input class="form-control form-control-sm" name="bankName" placeholder="Banco Pichincha / PayPal" /></div>
                  <div class="col-md-6"><label class="form-label small">Tipo de cuenta / Llave</label><input class="form-control form-control-sm" name="accountType" placeholder="Ahorros / Corriente / Chave PIX" /></div>
                  <div class="col-12"><label class="form-label small">Número de cuenta o llave</label><input class="form-control form-control-sm" name="accountNumber" /></div>
                  <div class="col-md-7"><label class="form-label small">Titular</label><input class="form-control form-control-sm" name="holderName" /></div>
                  <div class="col-md-5"><label class="form-label small">C.I. / RUC / NIT / CPF</label><input class="form-control form-control-sm" name="holderId" /></div>
                  <div class="col-12"><label class="form-label small">Correo de cuenta / PayPal (opcional)</label><input class="form-control form-control-sm" name="accountEmail" type="email" placeholder="pagos@tudominio.com" /></div>
                  <div class="col-12"><label class="form-label small">URL enlace de pago (PayPal.me / PayPhone / Wompi)</label><input class="form-control form-control-sm" name="paymentUrl" placeholder="https://paypal.me/..." /></div>
                  <div class="col-12"><label class="form-label small">Imagen QR (opcional)</label><input class="form-control form-control-sm" id="pmQrFile" type="file" accept="image/*" /></div>
                  <div class="col-12 mt-3"><button class="btn btn-success rounded-pill w-100" id="btnSavePm" type="submit">Guardar método de pago</button></div>
                </form>
              </section>
            </div>
          </div>`;

        const pmForm = document.getElementById('pmAddForm');
        const btnCancelEdit = document.getElementById('btnCancelPmEdit');
        const resetPmForm = () => {
          pmForm.reset();
          document.getElementById('pmEditId').value = '';
          document.getElementById('pmFormTitle').textContent = 'Agregar cuenta / PayPal / QR';
          document.getElementById('btnSavePm').textContent = 'Guardar método de pago';
          btnCancelEdit.classList.add('d-none');
        };
        btnCancelEdit.onclick = resetPmForm;

        $body.querySelectorAll('.btn-edit-pm').forEach((b) => {
          b.onclick = () => {
            const m = methods.find((x) => x.method_id === b.dataset.id);
            if (!m) return;
            document.getElementById('pmEditId').value = m.method_id;
            pmForm.type.value = m.type || 'bank_transfer';
            pmForm.name.value = m.name || '';
            pmForm.description.value = m.description || '';
            pmForm.bankName.value = m.bank_name || '';
            pmForm.accountType.value = m.account_type || '';
            pmForm.accountNumber.value = m.account_number || '';
            pmForm.holderName.value = m.holder_name || '';
            pmForm.holderId.value = m.holder_id || '';
            pmForm.accountEmail.value = m.account_email || '';
            pmForm.paymentUrl.value = m.payment_url || '';
            document.getElementById('pmFormTitle').textContent = 'Editar método de pago';
            document.getElementById('btnSavePm').textContent = 'Actualizar método de pago';
            btnCancelEdit.classList.remove('d-none');
            pmForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
          };
        });

        $body.querySelectorAll('.btn-del-pm').forEach((b) => {
          b.onclick = async () => {
            if (!confirm('¿Eliminar este método de pago?')) return;
            await RifaApi.call('admin.payment.delete', { orgId: org.org_id, methodId: b.dataset.id });
            if (mySeq === adminRenderSeq) renderAdminPanel(UI, 'payments');
          };
        });

        pmForm.onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(pmForm);
          let qrFileId = '';
          const f = document.getElementById('pmQrFile').files[0];
          if (f) {
            const enc = await RifaApi.fileToOptimizedBase64(f);
            qrFileId = (await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'payment-qr', ...enc })).fileId;
          }
          await RifaApi.call('admin.payment.save', { orgId: org.org_id, ...Object.fromEntries(fd.entries()), qrFileId });
          UI.toast(fd.get('methodId') ? 'Método de pago actualizado.' : 'Método de pago guardado.');
          if (mySeq === adminRenderSeq) renderAdminPanel(UI, 'payments');
        };
      }

      /* ---- TAB 4: ORGANIZACIÓN, MARCA Y CORREO PROPIO (BYOK) ---- */
      if (activeTab === 'org' && canAdmin) {
        const [bootPub, mailCfg] = await Promise.all([
          RifaApi.call('public.bootstrap', { orgSlug: org.slug }, { skipAuth: true }),
          RifaApi.call('admin.email.get', { orgId: org.org_id })
        ]);
        const pub = bootPub.organization;
        const b = pub.brand || {};
        const pp = pub.publicProfile || {};

        $body.innerHTML = `
          <div class="row g-4">
            <div class="col-xl-7">
              <form id="orgBrandForm">
                <section class="panel-card p-4 p-lg-5 mb-4">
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

                    <div class="col-12"><hr /><div class="small fw-bold text-success text-uppercase">Contacto y Redes Sociales (pie de página)</div></div>
                    <div class="col-md-6"><label class="form-label small">Correo público de contacto</label><input class="form-control" name="contact_email" type="email" value="${UI.esc(pp.contact_email || '')}" placeholder="contacto@tumarca.com" /></div>
                    <div class="col-md-6"><label class="form-label small">Horario / nota de atención</label><input class="form-control" name="contact_hours" value="${UI.esc(pp.contact_hours || '')}" placeholder="Ej. Atención de 10:00 a.m. a 11:00 p.m." /></div>
                    <div class="col-12"><label class="form-label small">Subtítulo de "Síguenos"</label><input class="form-control" name="social_tagline" value="${UI.esc(pp.social_tagline || '')}" placeholder="Dinámicas en vivo y resultados oficiales" /></div>
                    <div class="col-md-6"><label class="form-label small">Instagram (@usuario o URL)</label><input class="form-control" name="instagram" value="${UI.esc(pp.instagram || '')}" placeholder="@sorteosrd" /></div>
                    <div class="col-md-6"><label class="form-label small">TikTok (@usuario o URL)</label><input class="form-control" name="tiktok" value="${UI.esc(pp.tiktok || '')}" placeholder="@sorteosrd" /></div>
                    <div class="col-md-6"><label class="form-label small">Facebook (usuario o URL)</label><input class="form-control" name="facebook" value="${UI.esc(pp.facebook || '')}" placeholder="https://facebook.com/..." /></div>
                    <div class="col-md-6"><label class="form-label small">YouTube (canal o URL)</label><input class="form-control" name="youtube" value="${UI.esc(pp.youtube || '')}" placeholder="https://youtube.com/@..." /></div>

                    <div class="col-12"><hr /><div class="small fw-bold text-success text-uppercase">Datos Legales (Términos, Privacidad y Cookies)</div></div>
                    <div class="col-md-6"><label class="form-label small">Responsable legal / Titular</label><input class="form-control" name="legal_responsible" value="${UI.esc(pp.legal_responsible || '')}" placeholder="Nombre completo o razón social" /></div>
                    <div class="col-md-6"><label class="form-label small">Nombre comercial / Registro (ONAPI / RUC / NIT)</label><input class="form-control" name="legal_commercial_name" value="${UI.esc(pp.legal_commercial_name || '')}" placeholder="Ej. Sorteos RD, registrado ante ONAPI" /></div>
                    <div class="col-md-6"><label class="form-label small">Domicilio legal</label><input class="form-control" name="legal_address" value="${UI.esc(pp.legal_address || '')}" placeholder="Ej. Santo Domingo, República Dominicana" /></div>
                    <div class="col-md-4"><label class="form-label small">Sitio web oficial</label><input class="form-control" name="legal_website" value="${UI.esc(pp.legal_website || '')}" placeholder="tudominio.com" /></div>
                    <div class="col-md-2"><label class="form-label small">Edad mín.</label><input class="form-control" name="legal_min_age" type="number" min="13" max="25" value="${Number(pp.legal_min_age || 18)}" /></div>
                    <div class="col-12"><label class="form-check"><input class="form-check-input" type="checkbox" name="show_meta_disclaimer" ${pp.show_meta_disclaimer !== false ? 'checked' : ''} /><span class="form-check-label small">Mostrar aviso legal de Meta / Instagram / WhatsApp (+18) en el pie de página</span></label></div>
                    <div class="col-12"><hr /><div class="small fw-bold text-success text-uppercase">Modo Institucional · Aportes Directos y Muro de Reseñas</div></div>
                    <div class="col-12"><label class="form-check form-switch"><input class="form-check-input" type="checkbox" name="contributions_enabled" ${pp.contributions_enabled ? 'checked' : ''} /><span class="form-check-label small fw-semibold">Activar sección de Aportes Directos y Muro de Reseñas en la tienda</span></label></div>
                    <div class="col-md-6"><label class="form-label small">Título de la sección</label><input class="form-control" name="contributions_title" value="${UI.esc(pp.contributions_title || '')}" placeholder="Aporte Directo y Reseña Institucional" /></div>
                    <div class="col-md-6"><label class="form-label small">Etiqueta de afiliación (opcional)</label><input class="form-control" name="contributions_affiliation_label" value="${UI.esc(pp.contributions_affiliation_label || '')}" placeholder="Ej. Promoción / Curso / Empresa" /></div>
                    <div class="col-12"><label class="form-label small">Descripción corta</label><input class="form-control" name="contributions_subtitle" value="${UI.esc(pp.contributions_subtitle || '')}" placeholder="Realiza tu donación mediante transferencia o PayPal y deja tu reseña pública." /></div>
                    <div class="col-12"><label class="form-check"><input class="form-check-input" type="checkbox" name="contributions_show_amounts" ${pp.contributions_show_amounts !== false ? 'checked' : ''} /><span class="form-check-label small">Mostrar el monto de cada aporte y el total recaudado en el muro público</span></label></div>
                    <div class="col-md-7"><label class="form-label small">URL Portal Institucional externo (opcional, enlace en cabecera)</label><input class="form-control" name="portal_url" value="${UI.esc(pp.portal_url || '')}" placeholder="https://tuinstitucion.org" /></div>
                    <div class="col-md-5"><label class="form-label small">Texto del enlace al portal</label><input class="form-control" name="portal_label" value="${UI.esc(pp.portal_label || '')}" placeholder="Portal Institucional" /></div>
                    <div class="col-12"><hr /><div class="small fw-bold text-success text-uppercase">Widget desplegable de WhatsApp (opcional)</div></div>

                    <div class="col-12"><hr /><div class="small fw-bold text-success text-uppercase">Fase 3 · Compra One-Page y Galería de Obras</div></div>
                    <div class="col-12"><label class="form-check form-switch"><input class="form-check-input" type="checkbox" name="onepage_checkout_enabled" ${pp.onepage_checkout_enabled ? 'checked' : ''} /><span class="form-check-label small fw-semibold">Compra Directa One-Page embebida en portada (paquetes, cuentas y comprobante en una sola pantalla)</span></label></div>
                    <div class="col-12"><label class="form-check form-switch"><input class="form-check-input" type="checkbox" name="works_enabled" ${pp.works_enabled ? 'checked' : ''} /><span class="form-check-label small fw-semibold">Mostrar sección de Galería de Obras y Transparencia en la tienda</span></label></div>
                    <div class="col-md-7"><label class="form-label small">Título de la galería de obras</label><input class="form-control" name="works_title" value="${UI.esc(pp.works_title || '')}" placeholder="Galería de Obras y Entregas Ejecutadas" /></div>
                    <div class="col-md-5"><label class="form-label small">Presupuesto / Meta anual (opcional)</label><input class="form-control" name="works_budget_goal" type="number" step="0.01" min="0" value="${Number(pp.works_budget_goal || 0) || ''}" placeholder="Ej. 84900" /></div>
                    <div class="col-12"><label class="form-label small">Subtítulo de obras</label><input class="form-control" name="works_subtitle" value="${UI.esc(pp.works_subtitle || '')}" placeholder="Haz clic en cualquier obra para ampliar su ficha y evidencia." /></div>
                    <div class="col-12"><label class="form-label small">Nota institucional / directiva responsable (opcional)</label><input class="form-control" name="works_note" value="${UI.esc(pp.works_note || '')}" placeholder="Ej. Periodo 2025-2026 · Comité Central de Padres de Familia" /></div>

                    <div class="col-md-7">
                      <label class="form-label small">Saludo inicial del menú</label>
                      <input class="form-control" name="wa_greeting" maxlength="180" value="${UI.esc(pp.wa_greeting || '')}" placeholder="¡Hola! ¿En qué te podemos ayudar hoy?" />
                    </div>
                    <div class="col-md-5">
                      <label class="form-label small">Estado / horario en cabecera</label>
                      <input class="form-control" name="wa_status_text" maxlength="70" value="${UI.esc(pp.wa_status_text || '')}" placeholder="En línea por WhatsApp" />
                    </div>
                    <div class="col-12">
                      <label class="form-label small">Preguntas rápidas (una por línea, máx. 6)</label>
                      <textarea class="form-control" name="wa_quick_options" rows="4" placeholder="¿Cómo comprar boletos?&#10;Enviar o validar comprobante&#10;Consultar mis boletos&#10;Escribir mensaje directo">${UI.esc(pp.wa_quick_options || '')}</textarea>
                      <div class="form-text">Si lo dejas vacío se usan las opciones predeterminadas. Opcional: usa <code>Botón | Mensaje exacto</code> para definir un texto distinto al enviarlo (admite <code>{rifa}</code> y <code>{marca}</code>).</div>
                    </div>
                  </div>
                  <button class="btn btn-success rounded-pill px-4 mt-4" type="submit"><i class="bi bi-save me-1"></i>Guardar marca</button>
                </section>
              </form>

              <section class="panel-card p-4 p-lg-5">
                <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                  <div>
                    <span class="eyebrow">BYOK · Opcional</span>
                    <h2 class="h4 mt-1 mb-0">Notificaciones por correo propio</h2>
                  </div>
                  <span class="badge text-bg-${mailCfg.provider === 'none' ? 'secondary' : 'success'}">${mailCfg.provider === 'none' ? 'Desactivado' : UI.esc(mailCfg.provider.toUpperCase())}</span>
                </div>
                <p class="small text-secondary">Conecta tu propia API Key de <strong>Brevo</strong> (hasta 300 correos/día gratis sin dominio propio) o <strong>Resend</strong> (3.000/mes). La clave se guarda aislada en el servidor y nunca se expone en el sitio público.</p>

                <form id="orgEmailForm" class="row g-3 mt-1">
                  <div class="col-md-6">
                    <label class="form-label small">Proveedor</label>
                    <select class="form-select" name="provider" id="mailProviderSel">
                      <option value="none" ${mailCfg.provider === 'none' ? 'selected' : ''}>Desactivado (solo confirmación por WhatsApp)</option>
                      <option value="brevo" ${mailCfg.provider === 'brevo' ? 'selected' : ''}>Brevo (300 correos/día gratis)</option>
                      <option value="resend" ${mailCfg.provider === 'resend' ? 'selected' : ''}>Resend (3.000 correos/mes gratis)</option>
                    </select>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small">Nombre remitente</label>
                    <input class="form-control" name="fromName" value="${UI.esc(mailCfg.fromName || pub.name)}" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small">Correo remitente verificado *</label>
                    <input class="form-control" name="fromEmail" type="email" value="${UI.esc(mailCfg.fromEmail || '')}" placeholder="notificaciones@tudominio.com" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small">Correo de respuesta (Reply-To)</label>
                    <input class="form-control" name="replyTo" type="email" value="${UI.esc(mailCfg.replyTo || '')}" placeholder="soporte@tudominio.com" />
                  </div>
                  <div class="col-12">
                    <label class="form-label small">API Key ${mailCfg.hasApiKey ? `(guardada ${UI.esc(mailCfg.apiKeyHint)} — deja vacío para conservarla)` : ''}</label>
                    <input class="form-control" name="apiKey" type="password" autocomplete="new-password" placeholder="${mailCfg.hasApiKey ? 'Dejar vacío para conservar clave actual' : 'Pega aquí tu API Key'}" />
                  </div>
                  <div class="col-12">
                    <label class="form-check">
                      <input class="form-check-input" type="checkbox" name="sendOnApproved" ${mailCfg.sendOnApproved ? 'checked' : ''} />
                      <span class="form-check-label small">Enviar correo automático con los boletos al aprobar un pago</span>
                    </label>
                  </div>
                  <div class="col-12 d-flex flex-wrap gap-2">
                    <button class="btn btn-success rounded-pill px-4" type="submit"><i class="bi bi-save me-1"></i>Guardar correo</button>
                    <button id="btnTestEmail" class="btn btn-outline-info rounded-pill px-4" type="button"><i class="bi bi-send me-1"></i>Enviar correo de prueba</button>
                  </div>
                </form>
              </section>
            </div>

            <div class="col-xl-5">
              <section class="panel-card p-4 mb-4">
                <h3 class="h5 mb-3">Logo de la organización</h3>
                ${b.logo_url ? `<img src="${UI.esc(b.logo_url)}" class="img-fluid rounded-3 mb-3" style="max-height:70px" />` : ''}
                <input class="form-control" id="orgLogoFile" type="file" accept="image/*" />
                <div class="form-text">Se guarda al pulsar "Guardar marca".</div>
              </section>
              <section class="panel-card p-4">
                <h3 class="h5 mb-3">Vista previa de paleta</h3>
                <div id="liveBrandPreview" class="brand-preview" style="--preview-primary:${UI.esc(b.primary || '#28d17c')};--preview-bg:${UI.esc(b.background || '#08110c')};--preview-surface:${UI.esc(b.surface || '#132019')};--preview-header:${UI.esc(b.header || '#07100b')};">
                  <div class="brand-preview-header mb-3"><strong>${UI.esc(pub.name)}</strong><span>Boletos · Ganadores</span></div>
                  <div class="brand-preview-body"><div><small>Tienda White-Label</small><div class="brand-preview-accent mt-2"></div></div><span class="brand-preview-button">Comprar</span></div>
                </div>
              </section>
            </div>
          </div>`;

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
          const publicProfile = {
            contact_email: fd.get('contact_email') || '',
            contact_hours: fd.get('contact_hours') || '',
            social_tagline: fd.get('social_tagline') || '',
            instagram: fd.get('instagram') || '',
            tiktok: fd.get('tiktok') || '',
            facebook: fd.get('facebook') || '',
            youtube: fd.get('youtube') || '',
            legal_responsible: fd.get('legal_responsible') || '',
            legal_commercial_name: fd.get('legal_commercial_name') || '',
            legal_address: fd.get('legal_address') || '',
            legal_website: fd.get('legal_website') || '',
            legal_min_age: Number(fd.get('legal_min_age') || 18),
            show_meta_disclaimer: fd.get('show_meta_disclaimer') === 'on',
            portal_url: fd.get('portal_url') || '',
            portal_label: fd.get('portal_label') || '',
            contributions_enabled: fd.get('contributions_enabled') === 'on',
            contributions_title: fd.get('contributions_title') || '',
            contributions_subtitle: fd.get('contributions_subtitle') || '',
            contributions_affiliation_label: fd.get('contributions_affiliation_label') || '',
            contributions_show_amounts: fd.get('contributions_show_amounts') === 'on',
            wa_greeting: fd.get('wa_greeting') || '',
            wa_status_text: fd.get('wa_status_text') || '',
            wa_quick_options: fd.get('wa_quick_options') || '',
            onepage_checkout_enabled: fd.get('onepage_checkout_enabled') === 'on',
            works_enabled: fd.get('works_enabled') === 'on',
            works_title: fd.get('works_title') || '',
            works_subtitle: fd.get('works_subtitle') || '',
            works_budget_goal: Number(fd.get('works_budget_goal') || 0),
            works_note: fd.get('works_note') || ''
          };
          await RifaApi.call('admin.org.update', {
            orgId: org.org_id, name: fd.get('name'), phone: fd.get('phone'),
            country_code: fd.get('country_code'), currency: fd.get('currency'),
            phone_prefix: fd.get('phone_prefix'), id_validation_mode: fd.get('id_validation_mode'),
            brand,
            publicProfile
          });
          UI.toast('Marca y configuración regional guardadas.');
          renderAdminPanel(UI, 'org');
        };

        document.getElementById('orgEmailForm').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const fd = new FormData(e.target);
            await RifaApi.call('admin.email.save', {
              orgId: org.org_id,
              provider: fd.get('provider'),
              fromName: fd.get('fromName'),
              fromEmail: fd.get('fromEmail'),
              replyTo: fd.get('replyTo'),
              apiKey: fd.get('apiKey'),
              sendOnApproved: fd.get('sendOnApproved') === 'on'
            });
            UI.toast('Configuración de correo guardada.');
            renderAdminPanel(UI, 'org');
          } catch (err) { UI.toast(err.message, true); }
        };

        document.getElementById('btnTestEmail').onclick = async () => {
          const dest = prompt('¿A qué correo deseas enviar la prueba?', session.user?.email || '');
          if (!dest) return;
          try {
            const res = await RifaApi.call('admin.email.test', { orgId: org.org_id, testEmail: dest });
            UI.toast(`Correo de prueba enviado a ${res.to} vía ${res.provider.toUpperCase()}.`);
          } catch (err) { UI.toast(err.message, true); }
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
            if (mySeq === adminRenderSeq) {
              renderAdminPanel(UI, 'team');
            }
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
      /* ---- TAB 6: APORTES DIRECTOS Y RESEÑAS ---- */
      if (activeTab === 'contributions' && canOperate) {
        const res = await RifaApi.call('admin.contributions.list', { orgId: org.org_id });
        if (mySeq !== adminRenderSeq) return;
        const items = res.items || [];
        const st = res.stats || { pending: 0, approved: 0, totalApproved: 0 };

        $body.innerHTML = `
          <div class="row g-3 mb-4">
            <div class="col-sm-4"><div class="metric-card admin-metric"><span class="metric-value text-warning">${st.pending}</span><span class="metric-label">Pendientes por revisar</span></div></div>
            <div class="col-sm-4"><div class="metric-card admin-metric"><span class="metric-value text-success">${st.approved}</span><span class="metric-label">Publicados en el muro</span></div></div>
            <div class="col-sm-4"><div class="metric-card admin-metric"><span class="metric-value">${fmt(st.totalApproved)}</span><span class="metric-label">Total aportes aprobados</span></div></div>
          </div>

          <section class="panel-card overflow-hidden">
            <div class="p-4 border-bottom border-secondary-subtle d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h2 class="h4 mb-1">Aportes directos y reseñas (${items.length})</h2>
                <p class="text-secondary small mb-0">Verifica el comprobante antes de aprobar y publicar en la tienda.</p>
              </div>
              <button id="btnRefreshContrib" class="btn btn-outline-success btn-sm rounded-pill" type="button"><i class="bi bi-arrow-clockwise me-1"></i>Actualizar</button>
            </div>
            <div class="table-responsive">
              <table class="table table-dark table-hover align-middle admin-table mb-0">
                <thead><tr><th>Fecha</th><th>Aportante</th><th>Monto / Pago</th><th>Reseña</th><th>Estado</th><th class="text-end">Acciones</th></tr></thead>
                <tbody>
                  ${items.length ? items.map((c) => {
                    const bMap = { pending: ['warning', 'Pendiente'], approved: ['success', 'Publicado'], rejected: ['danger', 'Oculto'] };
                    const badge = bMap[c.status] || ['secondary', c.status];
                    return `
                      <tr>
                        <td class="small text-secondary">${UI.esc(String(c.created_at || '').slice(0, 16).replace('T', ' '))}</td>
                        <td><strong>${UI.esc(c.donor_name)}</strong>${c.affiliation ? `<small class="d-block text-secondary">${UI.esc(c.affiliation)}</small>` : ''}</td>
                        <td>
                          <strong>${fmt(c.amount, c.currency)}</strong>
                          <small class="d-block text-secondary">${UI.esc([c.payment_method_name, c.payment_ref].filter(Boolean).join(' · ') || 'Sin ref.')}</small>
                          ${c.has_proof ? `<button class="btn btn-link btn-sm p-0 btn-c-proof" data-id="${UI.esc(c.contribution_id)}">Ver comprobante</button>` : ''}
                        </td>
                        <td class="small" style="max-width:20rem;white-space:normal">${UI.esc(c.message)}</td>
                        <td><span class="badge text-bg-${badge[0]}">${badge[1]}</span></td>
                        <td class="text-end">
                          <div class="btn-group btn-group-sm">
                            ${c.status !== 'approved' ? `<button class="btn btn-success btn-c-rev" data-id="${UI.esc(c.contribution_id)}" data-dec="approve"><i class="bi bi-check-lg me-1"></i>Aprobar</button>` : ''}
                            ${c.status !== 'rejected' ? `<button class="btn btn-outline-danger btn-c-rev" data-id="${UI.esc(c.contribution_id)}" data-dec="reject" title="Ocultar / Rechazar"><i class="bi bi-eye-slash"></i></button>` : ''}
                          </div>
                        </td>
                      </tr>`;
                  }).join('') : '<tr><td colspan="6" class="text-center py-5 text-secondary">Todavía no hay aportes registrados. Activa el módulo en "Organización y marca".</td></tr>'}
                </tbody>
              </table>
            </div>
          </section>`;

        document.getElementById('btnRefreshContrib').onclick = () => renderAdminPanel(UI, 'contributions');
        $body.querySelectorAll('.btn-c-proof').forEach((b) => {
          b.onclick = async () => {
            try {
              const p = await RifaApi.call('admin.contribution.proof', { orgId: org.org_id, contributionId: b.dataset.id });
              UI.openModal('Comprobante de aporte', p.mimeType === 'application/pdf'
                ? `<iframe src="${p.dataUrl}" style="width:100%;height:70vh;border:0"></iframe>`
                : `<img src="${p.dataUrl}" class="img-fluid rounded-3" alt="Comprobante" />`);
            } catch (err) { UI.toast(err.message, true); }
          };
        });
        $body.querySelectorAll('.btn-c-rev').forEach((b) => {
          b.onclick = async () => {
            b.disabled = true;
            try {
              const r = await RifaApi.call('admin.contribution.review', { orgId: org.org_id, contributionId: b.dataset.id, decision: b.dataset.dec });
              UI.toast(r.status === 'approved' ? 'Aporte aprobado y publicado en el muro.' : 'Aporte ocultado del muro.');
              renderAdminPanel(UI, 'contributions');
            } catch (err) { UI.toast(err.message, true); b.disabled = false; }
          };
        });
      }
      /* ---- TAB 7: OBRAS Y TRANSPARENCIA ---- */
      if (activeTab === 'works' && canAdmin) {
        const res = await RifaApi.call('admin.works.list', { orgId: org.org_id });
        if (mySeq !== adminRenderSeq) return;
        const items = res.items || [];
        const st = res.stats || { count: 0, activeCount: 0, totalInvested: 0 };

        $body.innerHTML = `
          <div class="row g-3 mb-4">
            <div class="col-sm-4"><div class="metric-card admin-metric"><span class="metric-value">${st.count}</span><span class="metric-label">Obras registradas</span></div></div>
            <div class="col-sm-4"><div class="metric-card admin-metric"><span class="metric-value text-success">${st.activeCount}</span><span class="metric-label">Visibles en tienda</span></div></div>
            <div class="col-sm-4"><div class="metric-card admin-metric"><span class="metric-value">${fmt(st.totalInvested)}</span><span class="metric-label">Total invertido publicado</span></div></div>
          </div>

          <div class="row g-4">
            <div class="col-xl-7">
              <section class="panel-card p-4">
                <h2 class="h4 mb-3">Obras y entregas ejecutadas (${items.length})</h2>
                <div class="vstack gap-3">
                  ${items.map((w) => `
                    <div class="payment-admin-row">
                      <div class="d-flex align-items-center gap-3">
                        ${w.image_url ? `<img src="${UI.esc(w.image_url)}" alt="${UI.esc(w.title)}" style="width:74px;height:56px;object-fit:cover;border-radius:10px;flex:0 0 auto" />` : '<div class="payment-method-logo-placeholder"><i class="bi bi-building-check"></i></div>'}
                        <div>
                          <div class="d-flex flex-wrap align-items-center gap-2">
                            <span class="badge text-bg-secondary">${UI.esc(w.code_label)}</span>
                            <strong>${UI.esc(w.title)}</strong>
                            ${!w.is_active ? '<span class="badge text-bg-warning">Oculta</span>' : ''}
                          </div>
                          <div class="small text-secondary">${UI.esc(w.category)} · <strong>${fmt(w.amount, w.currency)}</strong></div>
                          ${w.description ? `<div class="small text-secondary">${UI.esc(w.description).slice(0, 120)}</div>` : ''}
                        </div>
                      </div>
                      <div class="d-flex gap-2">
                        <button class="btn btn-sm btn-outline-info rounded-pill btn-edit-wk" data-id="${UI.esc(w.work_id)}" title="Editar"><i class="bi bi-pencil"></i></button>
                        <button class="btn btn-sm btn-outline-danger rounded-pill btn-del-wk" data-id="${UI.esc(w.work_id)}" title="Eliminar"><i class="bi bi-trash"></i></button>
                      </div>
                    </div>`).join('') || '<p class="text-secondary mb-0">Aún no has cargado obras. Agrega la primera desde el formulario y activa el módulo en "Organización y marca".</p>'}
                </div>
              </section>
            </div>

            <div class="col-xl-5">
              <section class="panel-card p-4">
                <div class="d-flex justify-content-between align-items-center mb-3">
                  <h2 class="h4 mb-0" id="wkFormTitle">Agregar obra / entrega</h2>
                  <button class="btn btn-sm btn-outline-secondary rounded-pill d-none" id="btnCancelWkEdit" type="button">Cancelar</button>
                </div>
                <form id="wkSaveForm" class="row g-2">
                  <input type="hidden" name="workId" id="wkEditId" value="" />
                  <div class="col-md-5"><label class="form-label small">Código (opcional)</label><input class="form-control form-control-sm" name="codeLabel" placeholder="Ej. Obra #01" /></div>
                  <div class="col-md-4"><label class="form-label small">Categoría</label><input class="form-control form-control-sm" name="category" placeholder="Infraestructura" value="Infraestructura" /></div>
                  <div class="col-md-3"><label class="form-label small">Orden</label><input class="form-control form-control-sm" name="sortOrder" type="number" min="1" value="${items.length + 1}" /></div>
                  <div class="col-12"><label class="form-label small">Título de la obra o entrega *</label><input class="form-control form-control-sm" name="title" placeholder="Ej. Instalación de 36 retroproyectores" required /></div>
                  <div class="col-md-6"><label class="form-label small">Monto invertido (${UI.esc(org.currency)})</label><input class="form-control form-control-sm" name="amount" type="number" step="0.01" min="0" placeholder="970.00" /></div>
                  <div class="col-md-6 d-flex align-items-end pb-1">
                    <label class="form-check"><input class="form-check-input" type="checkbox" name="isActive" checked /><span class="form-check-label small">Visible en la tienda</span></label>
                  </div>
                  <div class="col-12"><label class="form-label small">Descripción / detalle técnico</label><textarea class="form-control form-control-sm" name="description" rows="3" placeholder="Renovación integral de estructura metálica, cielo raso e iluminación LED…"></textarea></div>
                  <div class="col-12"><label class="form-label small">Foto de la obra (recomendado)</label><input class="form-control form-control-sm" id="wkPhotoFile" type="file" accept="image/*" /></div>
                  <div class="col-12"><label class="form-label small">URL video / acta de entrega (opcional)</label><input class="form-control form-control-sm" name="evidenceUrl" type="url" placeholder="https://..." /></div>
                  <div class="col-12 mt-3"><button id="btnSaveWk" class="btn btn-success rounded-pill w-100" type="submit">Guardar obra</button></div>
                </form>
              </section>
            </div>
          </div>`;

        const wkForm = document.getElementById('wkSaveForm');
        const btnCancel = document.getElementById('btnCancelWkEdit');
        btnCancel.onclick = () => {
          wkForm.reset();
          document.getElementById('wkEditId').value = '';
          document.getElementById('wkFormTitle').textContent = 'Agregar obra / entrega';
          document.getElementById('btnSaveWk').textContent = 'Guardar obra';
          btnCancel.classList.add('d-none');
        };

        $body.querySelectorAll('.btn-edit-wk').forEach((b) => {
          b.onclick = () => {
            const w = items.find((x) => x.work_id === b.dataset.id);
            if (!w) return;
            document.getElementById('wkEditId').value = w.work_id;
            wkForm.codeLabel.value = w.code_label || '';
            wkForm.category.value = w.category || '';
            wkForm.sortOrder.value = w.sort_order || 1;
            wkForm.title.value = w.title || '';
            wkForm.amount.value = w.amount || '';
            wkForm.isActive.checked = w.is_active !== false;
            wkForm.description.value = w.description || '';
            wkForm.evidenceUrl.value = w.evidence_url || '';
            document.getElementById('wkFormTitle').textContent = 'Editar obra / entrega';
            document.getElementById('btnSaveWk').textContent = 'Actualizar obra';
            btnCancel.classList.remove('d-none');
            wkForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
          };
        });

        $body.querySelectorAll('.btn-del-wk').forEach((b) => {
          b.onclick = async () => {
            if (!confirm('¿Eliminar esta obra de la galería?')) return;
            await RifaApi.call('admin.work.delete', { orgId: org.org_id, workId: b.dataset.id });
            UI.toast('Obra eliminada.');
            if (mySeq === adminRenderSeq) renderAdminPanel(UI, 'works');
          };
        });

        wkForm.onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnSaveWk');
          btn.disabled = true;
          try {
            const fd = new FormData(wkForm);
            let imageFileId = '';
            const f = document.getElementById('wkPhotoFile').files[0];
            if (f) {
              const enc = await RifaApi.fileToOptimizedBase64(f);
              imageFileId = (await RifaApi.call('admin.media.upload', { orgId: org.org_id, category: 'gallery', ...enc })).fileId;
            }
            await RifaApi.call('admin.work.save', {
              orgId: org.org_id,
              workId: fd.get('workId') || '',
              codeLabel: fd.get('codeLabel') || '',
              category: fd.get('category') || 'Infraestructura',
              sortOrder: Number(fd.get('sortOrder') || 1),
              title: fd.get('title'),
              amount: Number(fd.get('amount') || 0),
              description: fd.get('description') || '',
              evidenceUrl: fd.get('evidenceUrl') || '',
              isActive: fd.get('isActive') === 'on',
              imageFileId
            });
            UI.toast(fd.get('workId') ? 'Obra actualizada.' : 'Obra guardada.');
            if (mySeq === adminRenderSeq) renderAdminPanel(UI, 'works');
          } catch (err) {
            UI.toast(err.message, true);
            btn.disabled = false;
          }
        };
      }
    } catch (err) {
      if (mySeq !== adminRenderSeq) return;
      UI.toast(err.message, true);
        if (err.status === 401) UI.navigate('/login');
      }
  }

  return { renderPlatformPanel, renderAdminPanel };
})();