window.RifaPublicViews = (function () {
  const I18n = window.RifaI18n;

  const memBootCache = {};

  function bootCacheKey(ctx, raffleUid) {
    return `rp_swr_v1_${ctx.orgSlug || ctx.domain || 'root'}_${raffleUid || 'main'}`;
  }

  function readBootCache(ctx, raffleUid) {
    const key = bootCacheKey(ctx, raffleUid);
    if (memBootCache[key]) return memBootCache[key];
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.organization) {
          memBootCache[key] = parsed;
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  }

  function writeBootCache(ctx, raffleUid, data) {
    if (!data || !data.organization) return;
    const keys = [bootCacheKey(ctx, raffleUid)];
    if (data.raffle && data.raffle.raffle_uid) {
      const byUid = bootCacheKey(ctx, data.raffle.raffle_uid);
      if (!keys.includes(byUid)) keys.push(byUid);
    }
    const serialized = JSON.stringify(data);
    keys.forEach((k) => {
      memBootCache[k] = data;
      try { localStorage.setItem(k, serialized); } catch (_) {}
    });
  }

  async function getBootFast(UI, ctx, raffleUid) {
    const cached = readBootCache(ctx, raffleUid);
    if (cached) {
      RifaApi.call('public.bootstrap', {
        orgSlug: ctx.orgSlug, domain: ctx.domain, raffleUid: raffleUid || undefined
      }, { skipAuth: true }).then((fresh) => writeBootCache(ctx, raffleUid, fresh)).catch(() => {});
      return cached;
    }
    UI.showSpinner();
    const fresh = await RifaApi.call('public.bootstrap', {
      orgSlug: ctx.orgSlug, domain: ctx.domain, raffleUid: raffleUid || undefined
    }, { skipAuth: true });
    writeBootCache(ctx, raffleUid, fresh);
    return fresh;
  }

  const memHistCache = {};
  const prefetchedHist = {};

  function histCacheKey(ctx) {
    return `rp_hist_v1_${ctx.orgSlug || ctx.domain || 'root'}`;
  }

  function readHistCache(ctx) {
    const key = histCacheKey(ctx);
    if (memHistCache[key]) return memHistCache[key];
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.winners)) {
          memHistCache[key] = parsed;
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  }

  function writeHistCache(ctx, data) {
    if (!data || !Array.isArray(data.winners)) return;
    const key = histCacheKey(ctx);
    memHistCache[key] = data;
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) {}
  }

  function orgBase(slug, customDomain) {
    return customDomain ? '' : `/o/${encodeURIComponent(slug)}`;
  }

  function normTk(v) {
    const d = String(v || '').replace(/\D/g, '');
    return d ? String(Number(d)) : String(v || '').trim();
  }

  function formatRewardTitle(name, value, fmt) {
    const clean = String(name || 'Premio instantáneo').trim();
    if (!value || Number(value) <= 0) return clean;
    const valDigits = String(Math.round(Number(value)));
    const nameDigits = clean.replace(/[^\d]/g, '');
    if (valDigits && nameDigits.includes(valDigits)) return clean;
    return `${clean} (${fmt(value)})`;
  }

  function renderInstantWinBanner(UI, org, raffle, orderCode, instantWins, fmt) {
    if (!Array.isArray(instantWins) || !instantWins.length) return '';
    const isPt = I18n.getLang(org) === 'pt';
    const waDigits = String((raffle && raffle.whatsapp) || org?.phone || '').replace(/\D/g, '');
    const numsLabel = instantWins.map((w) => `#${w.ticketDisplay}`).join(', ');
    const waMsg = encodeURIComponent(
      isPt
        ? `Olá ${org.name}, ganhei um prêmio instantâneo! Pedido ${orderCode}, bilhete(s): ${numsLabel}. Como combino a entrega?`
        : `Hola ${org.name}, ¡gané un premio instantáneo! Mi pedido es ${orderCode} y mi boleto premiado es ${numsLabel}. ¿Cómo coordino la entrega?`
    );
    const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${waMsg}` : '';
    const allDelivered = instantWins.every((w) => w.delivered);

    return `
      <div class="instant-win-banner mt-3">
        <div class="d-flex align-items-start gap-3">
          <div style="font-size:1.7rem;line-height:1">🏆</div>
          <div class="flex-grow-1">
            <div class="fw-bold" style="color:#fde047">
              ${isPt ? 'PARABÉNS! VOCÊ GANHOU PRÊMIO INSTANTÂNEO' : '¡FELICIDADES! TIENES BOLETO PREMIADO AL INSTANTE'}
            </div>
            <div class="vstack gap-1 mt-2">
              ${instantWins.map((w) => `
                <div class="small">
                  <strong>👑 #${UI.esc(w.ticketDisplay)}</strong> — ${UI.esc(formatRewardTitle(w.rewardName, w.rewardValue, fmt))}
                  ${w.delivered
                    ? `<span class="badge text-bg-success ms-1">${isPt ? 'Entregue' : 'Entregado'}</span>`
                    : `<span class="badge text-bg-warning text-dark ms-1">${isPt ? 'Pendente de entrega' : 'Pendiente de entrega'}</span>`}
                </div>`).join('')}
            </div>
            <div class="d-flex flex-wrap gap-2 mt-3">
              ${waUrl && !allDelivered ? `<a class="btn btn-sm btn-warning text-dark fw-bold rounded-pill px-3" href="${waUrl}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>${isPt ? 'Reclamar prêmio no WhatsApp' : 'Reclamar premio por WhatsApp'}</a>` : ''}
              ${instantWins.filter((w) => w.evidenceUrl).map((w) => `<a class="btn btn-sm btn-outline-warning rounded-pill px-3" href="${UI.esc(w.evidenceUrl)}" target="_blank" rel="noopener"><i class="bi bi-patch-check me-1"></i>${isPt ? 'Ver comprovante' : 'Ver evidencia'} #${UI.esc(w.ticketDisplay)}</a>`).join('')}
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderWaFloat(org, raffle) {
    if (window.RifaUI && window.RifaUI.renderTenantWa) {
      window.RifaUI.renderTenantWa(org, raffle);
    }
  }

  function publicNav(UI, org, customDomain) {
    const base = orgBase(org.slug, customDomain);
    const home = base || '/';
    UI.applyBrand(org);
    UI.renderHeader({
      mode: 'public',
      org,
      homePath: home,
      consultPath: `${base}/consultar`,
      historyPath: `${base}/historial`
    });
    UI.renderFooter({
      mode: 'public',
      org,
      homePath: home,
      consultPath: `${base}/consultar`,
      historyPath: `${base}/historial`
    });
    return { base, home };
  }

  function bindTicketDownloadButtons(container, orders, org) {
    const fmt = (v, c) => I18n.formatMoney(v, c || org.currency, org.country_code);
    container.querySelectorAll('.btn-dl-ticket').forEach((btn) => {
      btn.onclick = () => {
        const o = orders[Number(btn.dataset.ordIdx)];
        if (!o || !window.RifaTicketCard) return;
        window.RifaTicketCard.download({
          orgName: org.name,
          raffleTitle: o.raffle_title,
          orderCode: o.order_code,
          totalLabel: fmt(o.subtotal, o.currency),
          paidAt: o.paid_at,
          tickets: o.tickets || [],
          instantWins: o.instantWins || [],
          primaryColor: org.brand?.primary || '#28d17c',
          lang: I18n.getLang(org)
        });
      };
    });
  }
  /* ==================== HELPERS FASE 3: OBRAS Y ONE-PAGE ==================== */

  function renderWorksSectionHtml(UI, org, works, fmt) {
    const pp = org.publicProfile || {};
    if (!pp.works_enabled) return '';
    const isPt = I18n.getLang(org) === 'pt';
    const items = (works && Array.isArray(works.items)) ? works.items : [];
    const cats = (works && Array.isArray(works.categories)) ? works.categories : [];
    const totalInv = Number(works?.totalInvested || 0);
    const goal = Number(pp.works_budget_goal || 0);
    const title = pp.works_title || (isPt ? 'Galeria de Obras e Transparência' : 'Galería de Obras y Transparencia');
    const sub = pp.works_subtitle || (isPt ? 'Clique em qualquer entrega para ampliar os detalhes e evidências.' : 'Haz clic en cualquier obra o entrega para ampliar su ficha técnica y evidencia.');

    return `
      <section id="obras" class="storefront-section">
        <div class="container py-5">
          <div class="text-center storefront-section-heading mx-auto mb-4">
            <div class="storefront-kicker"><i class="bi bi-building-check me-1"></i>${isPt ? 'PRESTAÇÃO DE CONTAS' : 'RENDICIÓN DE CUENTAS Y TRANSPARENCIA'}</div>
            <h2 class="display-6 fw-bold mt-2">${UI.esc(title)}</h2>
            <p class="storefront-muted mb-0">${UI.esc(sub)}</p>
            ${pp.works_note ? `<p class="small storefront-muted mt-2 mb-0">${UI.esc(pp.works_note)}</p>` : ''}
          </div>

          ${(items.length || goal > 0) ? `
            <div class="works-kpi-grid mb-4">
              <div class="works-kpi-card">
                <small>${isPt ? 'Obras e entregas' : 'Obras y entregas'}</small>
                <strong>${items.length}</strong>
              </div>
              <div class="works-kpi-card">
                <small>${isPt ? 'Total investido' : 'Total invertido'}</small>
                <strong>${fmt(totalInv)}</strong>
              </div>
              ${goal > 0 ? `
                <div class="works-kpi-card">
                  <small>${isPt ? 'Meta / Orçamento' : 'Presupuesto / Meta'}</small>
                  <strong>${fmt(goal)}</strong>
                </div>` : ''}
            </div>` : ''}

          ${cats.length > 1 ? `
            <div class="works-filter-bar mb-4" id="worksFilterBar">
              <button type="button" class="works-filter-pill is-active" data-wcat="">${isPt ? 'Todos' : 'Todos'}</button>
              ${cats.map((c) => `<button type="button" class="works-filter-pill" data-wcat="${UI.esc(c)}">${UI.esc(c)}</button>`).join('')}
            </div>` : ''}

          ${items.length ? `
            <div class="row g-3" id="worksCardsGrid">
              ${items.map((w, idx) => `
                <div class="col-md-6 col-lg-4 work-col" data-wcat="${UI.esc(w.category)}">
                  <article class="work-card h-100 d-flex flex-column" data-widx="${idx}">
                    <div class="work-card-img-wrap">
                      ${w.image_url
                        ? `<img src="${UI.esc(w.image_url)}" alt="${UI.esc(w.title)}" class="work-card-img" loading="lazy" />`
                        : `<div class="w-100 h-100 d-grid place-items-center text-secondary"><i class="bi bi-images fs-1"></i></div>`}
                      <span class="work-card-badge">${UI.esc(w.code_label)}</span>
                    </div>
                    <div class="p-4 d-flex flex-column flex-grow-1">
                      <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                        <span class="small storefront-kicker">${UI.esc(w.category)}</span>
                        ${w.amount > 0 ? `<span class="work-card-amount">${fmt(w.amount)}</span>` : ''}
                      </div>
                      <h3 class="h5 fw-bold mb-2">${UI.esc(w.title)}</h3>
                      <p class="storefront-muted small mb-0">${UI.esc(w.description || '')}</p>
                    </div>
                  </article>
                </div>`).join('')}
            </div>` : `
            <div class="storefront-empty text-center p-4">
              <p class="storefront-muted mb-0">${isPt ? 'Em breve publicaremos as evidências das obras executadas.' : 'Próximamente publicaremos el detalle fotográfico de las obras ejecutadas.'}</p>
            </div>`}
        </div>
      </section>`;
  }

  function bindWorksSection(UI, works, fmt) {
    const items = (works && Array.isArray(works.items)) ? works.items : [];
    if (!items.length) return;

    const filterBar = document.getElementById('worksFilterBar');
    if (filterBar) {
      filterBar.querySelectorAll('.works-filter-pill').forEach((btn) => {
        btn.onclick = () => {
          filterBar.querySelectorAll('.works-filter-pill').forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          const cat = btn.dataset.wcat || '';
          document.querySelectorAll('#worksCardsGrid .work-col').forEach((col) => {
            col.classList.toggle('d-none', Boolean(cat && col.dataset.wcat !== cat));
          });
        };
      });
    }

    document.querySelectorAll('#worksCardsGrid .work-card').forEach((card) => {
      card.onclick = () => {
        const w = items[Number(card.dataset.widx)];
        if (!w) return;
        UI.openModal(
          `${w.code_label} · ${w.title}`,
          `${w.image_url ? `<img src="${UI.esc(w.image_url)}" alt="${UI.esc(w.title)}" class="img-fluid rounded-4 w-100 mb-3" />` : ''}
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <span class="badge text-bg-secondary">${UI.esc(w.category)}</span>
            ${w.amount > 0 ? `<strong class="fs-5 text-success">${fmt(w.amount)}</strong>` : ''}
          </div>
          ${w.description ? `<p class="mb-3">${UI.esc(w.description)}</p>` : ''}
          ${w.evidence_url ? `<a class="btn btn-success rounded-pill" href="${UI.esc(w.evidence_url)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>Ver evidencia / acta</a>` : ''}`
        );
      };
    });
  }

  function renderOnePageCheckoutHtml(UI, org, raffle, paymentMethods, packages, minTickets, remaining, base, fmt, t, country) {
    const isPt = I18n.getLang(org) === 'pt';
    const maxQty = Math.max(minTickets, Math.min(1000, remaining));
    const availPkgs = packages.filter((p) => Number(p.quantity) >= minTickets && Number(p.quantity) <= maxQty);
    const mode = raffle.assignment_mode || 'random_unique';
    const allowManual = mode !== 'random_unique';
    const initQty = availPkgs[0] ? Number(availPkgs[0].quantity) : minTickets;
    const initSubtotal = availPkgs[0] ? Number(availPkgs[0].price) : (initQty * Number(raffle.ticket_price));
    const startNum = Number(raffle.start_number || 0);
    const endNum = startNum + Number(raffle.total_tickets || 1000) - 1;
    const width = Number(raffle.number_width || 4);

    return `
      <div class="op-checkout-shell p-4 p-lg-5 mt-3">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <span class="storefront-kicker">${isPt ? 'COMPRA DIRETA EM 1 TELA' : 'COMPRA DIRECTA EN UNA SOLA PANTALLA'}</span>
            <h3 class="h4 fw-bold mt-1 mb-0">${isPt ? 'Escolha seu pacote de bilhetes' : 'Elige tu paquete de boletos'}</h3>
          </div>
          <span class="storefront-chip">${fmt(raffle.ticket_price)} / ${t('ticketSing').toLowerCase()}</span>
        </div>

        <form id="opCheckoutForm">
          ${availPkgs.length ? `
            <div class="ck-pkg-grid mb-3" id="opPkgGrid">
              ${availPkgs.map((p, idx) => `
                <button type="button" class="ck-pkg-pill ${idx === 0 ? 'is-active' : ''}" data-pkg-id="${UI.esc(p.package_id)}" data-pkg-qty="${Number(p.quantity)}">
                  <strong>×${Number(p.quantity)} ${Number(p.quantity) === 1 ? t('ticketSing') : t('ticketPlur')}</strong>
                  <small>${fmt(p.price)}</small>
                </button>`).join('')}
            </div>` : ''}

          <div class="ck-qty-bar mb-3">
            <div>
              <div class="small storefront-muted mb-2">${isPt ? 'Quantidade' : 'Cantidad'} (mín. ${minTickets} · máx. ${maxQty})</div>
              <div class="ck-qty-stepper">
                <button type="button" id="opQtyMinus" aria-label="Restar">−</button>
                <input type="number" class="form-control" id="opQtyInput" min="${minTickets}" max="${maxQty}" value="${initQty}" />
                <button type="button" id="opQtyPlus" aria-label="Sumar">+</button>
              </div>
            </div>
            <div class="text-md-end">
              <div class="small storefront-muted" id="opQtyFormula">${initQty} × ${fmt(raffle.ticket_price)}</div>
              <div class="fs-3 fw-bold" style="color:var(--brand-primary)" id="opTotalDisplay">${fmt(initSubtotal)}</div>
            </div>
          </div>

          ${allowManual ? `
            <div class="p-3 rounded-4 border border-secondary-subtle mb-4">
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div class="small fw-bold"><i class="bi bi-hash me-1"></i>${isPt ? 'Procura um número exato?' : '¿Buscas un número exacto?'} (${String(startNum).padStart(width, '0')} – ${String(endNum).padStart(width, '0')})</div>
                <div class="small storefront-muted"><span id="opHoldCount">0</span> / <span id="opHoldTarget">${initQty}</span> · <i class="bi bi-hourglass-split"></i> <span id="opHoldCd">—</span></div>
              </div>
              <div class="row g-2 align-items-center">
                <div class="col-sm-6">
                  <div class="input-group">
                    <input class="form-control" id="opExactInput" inputmode="numeric" placeholder="Ej. ${String(startNum + 7).padStart(width, '0')}" />
                    <button type="button" class="btn btn-brand-primary" id="opExactAdd">${isPt ? 'Adicionar' : 'Agregar'}</button>
                  </div>
                </div>
                <div class="col-sm-6 d-flex flex-wrap gap-2 justify-content-sm-end">
                  <button type="button" class="btn btn-sm btn-brand-outline rounded-pill" id="opRandFill"><i class="bi bi-shuffle me-1"></i>${t('randomFill')}</button>
                  <button type="button" class="btn btn-sm btn-outline-secondary rounded-pill" id="opClearHolds">${t('clearSel')}</button>
                </div>
              </div>
              <div id="opSelectedPills" class="ticket-selection-summary mt-2"></div>
            </div>` : ''}

          <div class="mb-4">
            <div class="small fw-bold text-uppercase storefront-kicker mb-2"><i class="bi bi-bank me-1"></i>${isPt ? 'Contas oficiais para pagamento' : 'Cuentas oficiales de recaudación'}</div>
            <div class="op-pm-grid" id="opPmGrid">
              ${paymentMethods.map((pm, idx) => {
                const isPaypal = /paypal/i.test(`${pm.name || ''} ${pm.bank_name || ''} ${pm.payment_url || ''}`);
                return `
                  <label class="op-pm-card ${idx === 0 ? 'is-selected' : ''}" data-pm-id="${UI.esc(pm.method_id)}">
                    <input type="radio" name="paymentMethodId" value="${UI.esc(pm.method_id)}" ${idx === 0 ? 'checked' : ''} />
                    <div class="d-flex justify-content-between align-items-center gap-2">
                      <strong>${UI.esc(pm.name)}</strong>
                      <i class="bi bi-check-circle-fill" style="color:var(--brand-primary)"></i>
                    </div>
                    ${pm.bank_name || pm.account_type ? `<div class="small storefront-muted">${UI.esc([pm.bank_name, pm.account_type].filter(Boolean).join(' · '))}</div>` : ''}
                    ${pm.account_number ? `<div class="op-pm-row"><span>Cuenta: <strong>${UI.esc(pm.account_number)}</strong></span><button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_number)}">Copiar</button></div>` : ''}
                    ${pm.holder_name ? `<div class="small storefront-muted mt-1">Titular: ${UI.esc(pm.holder_name)}</div>` : ''}
                    ${pm.holder_id ? `<div class="op-pm-row"><span>C.I./RUC: <strong>${UI.esc(pm.holder_id)}</strong></span><button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.holder_id)}">Copiar C.I.</button></div>` : ''}
                    ${pm.account_email ? `<div class="op-pm-row"><span>Correo: <strong>${UI.esc(pm.account_email)}</strong></span><button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_email)}">Copiar</button></div>` : ''}
                    ${pm.payment_url ? `<a class="btn btn-sm btn-brand-primary rounded-pill mt-2" href="${UI.esc(pm.payment_url)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>${isPaypal ? 'Abrir PayPal' : 'Abrir enlace de pago'}</a>` : ''}
                    ${pm.qr_url ? `<div class="mt-2"><img src="${UI.esc(pm.qr_url)}" alt="QR" class="img-fluid rounded-3" style="max-width:120px" /></div>` : ''}
                  </label>`;
              }).join('')}
            </div>
          </div>

          <div class="border-top border-secondary-subtle pt-4">
            <h4 class="h5 fw-bold mb-3"><i class="bi bi-person-vcard me-2" style="color:var(--brand-primary)"></i>${isPt ? 'Seus dados e comprovante' : 'Datos y comprobante'}</h4>
            <div id="opAlert" class="alert alert-danger d-none small"></div>
            <div class="row g-3">
              <div class="col-md-6"><label class="form-label small">${t('firstName')} *</label><input class="form-control" name="firstName" required minlength="2" /></div>
              <div class="col-md-6"><label class="form-label small">${t('lastName')} *</label><input class="form-control" name="lastName" required minlength="2" /></div>
              <div class="col-md-6"><label class="form-label small">${UI.esc(country.docLabel)} *</label><input class="form-control" name="idNumber" placeholder="${UI.esc(country.docPlaceholder)}" required /></div>
              <div class="col-md-6"><label class="form-label small">${t('whatsapp')} (${UI.esc(org.phone_prefix || country.phonePrefix)}) *</label><input class="form-control" name="phone" required /></div>
              <div class="col-12"><label class="form-label small">${t('emailLabel')} *</label><input class="form-control" name="email" type="email" required /></div>
              <div class="col-md-6"><label class="form-label small">${UI.esc(country.regionLabel)} *</label><input class="form-control" name="province" required /></div>
              <div class="col-md-6"><label class="form-label small">${UI.esc(country.cityLabel)} *</label><input class="form-control" name="city" required /></div>
            </div>

            <div class="ck-proof-dropzone mt-3">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small">${t('uploadRef')} / ID PayPal</label>
                  <input class="form-control" name="proofReference" placeholder="Ej. 482910" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small">${t('uploadFile')}</label>
                  <input class="form-control" id="opProofFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
                </div>
              </div>
              <div id="opProofName" class="small mt-2 fw-semibold" style="color:var(--brand-primary)"></div>
            </div>

            <div class="form-check mt-3">
              <input class="form-check-input" type="checkbox" id="opAcceptTerms" required />
              <label class="form-check-label small" for="opAcceptTerms">
                ${t('termsText')}
                <a href="${base}/terminos" target="_blank" rel="noopener">Términos</a> ·
                <a href="${base}/privacidad" target="_blank" rel="noopener">Privacidad</a>
              </label>
            </div>

            <button id="opSubmitBtn" class="btn btn-brand-primary btn-lg rounded-pill w-100 mt-3" type="submit">
              <i class="bi bi-qr-code-scan me-1"></i>${isPt ? 'Confirmar compra e gerar bilhete' : 'Confirmar compra y generar boleto'} · <span id="opSubmitTotal">${fmt(initSubtotal)}</span>
            </button>
          </div>
        </form>
      </div>`;
  }

  function bindOnePageCheckout(UI, org, raffle, packages, minTickets, remaining, base, fmt, t) {
    const form = document.getElementById('opCheckoutForm');
    if (!form) return;

    const maxQty = Math.max(minTickets, Math.min(1000, remaining));
    const availPkgs = packages.filter((p) => Number(p.quantity) >= minTickets && Number(p.quantity) <= maxQty);
    const mode = raffle.assignment_mode || 'random_unique';
    const allowManual = mode !== 'random_unique';
    const requireManual = mode === 'selectable_unique';
    const startNum = Number(raffle.start_number || 0);
    const endNum = startNum + Number(raffle.total_tickets || 1000) - 1;
    const width = Number(raffle.number_width || 4);

    const state = {
      quantity: availPkgs[0] ? Number(availPkgs[0].quantity) : minTickets,
      packageId: availPkgs[0] ? availPkgs[0].package_id : null,
      holdToken: sessionStorage.getItem(`hold_${raffle.raffle_uid}`) || '',
      selectedNumbers: [],
      holdExpiresAt: null
    };

    const getPricing = () => {
      const matched = state.packageId
        ? availPkgs.find((p) => p.package_id === state.packageId && Number(p.quantity) === state.quantity)
        : availPkgs.find((p) => Number(p.quantity) === state.quantity);
      const subtotal = matched ? Number(matched.price) : state.quantity * Number(raffle.ticket_price);
      return { packageId: matched ? matched.package_id : null, subtotal };
    };

    const syncQty = (nextVal, explicitPkgId = null) => {
      const clamped = Math.max(minTickets, Math.min(maxQty, Math.floor(Number(nextVal) || minTickets)));
      state.quantity = clamped;
      state.packageId = explicitPkgId || (availPkgs.find((p) => Number(p.quantity) === clamped)?.package_id || null);
      const pr = getPricing();
      document.getElementById('opQtyInput').value = clamped;
      document.getElementById('opQtyFormula').textContent = `${clamped} × ${fmt(raffle.ticket_price)}`;
      document.getElementById('opTotalDisplay').textContent = fmt(pr.subtotal);
      document.getElementById('opSubmitTotal').textContent = fmt(pr.subtotal);
      const $ht = document.getElementById('opHoldTarget');
      if ($ht) $ht.textContent = String(clamped);
      document.querySelectorAll('#opPkgGrid .ck-pkg-pill').forEach((b) => {
        b.classList.toggle('is-active', Boolean(pr.packageId && b.dataset.pkgId === pr.packageId));
      });
    };

    document.getElementById('opQtyMinus').onclick = () => syncQty(state.quantity - 1);
    document.getElementById('opQtyPlus').onclick = () => syncQty(state.quantity + 1);
    document.getElementById('opQtyInput').oninput = (e) => syncQty(e.target.value);
    document.querySelectorAll('#opPkgGrid .ck-pkg-pill').forEach((b) => {
      b.onclick = () => syncQty(Number(b.dataset.pkgQty), b.dataset.pkgId);
    });

    const pmGrid = document.getElementById('opPmGrid');
    if (pmGrid) {
      pmGrid.onclick = (e) => {
        const copyBtn = e.target.closest('[data-copy]');
        if (copyBtn) {
          e.preventDefault();
          e.stopPropagation();
          UI.copyText(copyBtn.dataset.copy, t('copied'));
          return;
        }
        const card = e.target.closest('.op-pm-card');
        if (card) {
          pmGrid.querySelectorAll('.op-pm-card').forEach((c) => c.classList.remove('is-selected'));
          card.classList.add('is-selected');
          const rad = card.querySelector('input[type="radio"]');
          if (rad) rad.checked = true;
        }
      };
    }

    document.getElementById('opProofFile').onchange = (e) => {
      const f = e.target.files[0];
      document.getElementById('opProofName').textContent = f ? `✓ Comprobante listo: ${f.name}` : '';
    };

    if (allowManual) {
      let holdInterval = null;
      const $pills = document.getElementById('opSelectedPills');
      const $cnt = document.getElementById('opHoldCount');
      const $cd = document.getElementById('opHoldCd');

      const paintHolds = () => {
        $cnt.textContent = String(state.selectedNumbers.length);
        $pills.innerHTML = state.selectedNumbers.map((n) =>
          `<button type="button" class="ticket-selection-chip" data-rm-num="${n}" title="Quitar">${String(n).padStart(width, '0')} <i class="bi bi-x"></i></button>`
        ).join('');
        $pills.querySelectorAll('[data-rm-num]').forEach((chip) => {
          chip.onclick = async () => {
            const next = state.selectedNumbers.filter((x) => x !== Number(chip.dataset.rmNum));
            try {
              const r = await RifaApi.call('public.hold.replace', {
                orgSlug: org.slug, raffleUid: raffle.raffle_uid, numbers: next, holdToken: state.holdToken || undefined
              }, { skipAuth: true });
              state.holdToken = r.holdToken || state.holdToken;
              state.selectedNumbers = r.heldNumbers || next;
              state.holdExpiresAt = r.expiresAt || null;
              paintHolds();
            } catch (err) { UI.toast(err.message, true); }
          };
        });
        if (holdInterval) clearInterval(holdInterval);
        if (!state.holdExpiresAt || !state.selectedNumbers.length) { $cd.textContent = '—'; return; }
        holdInterval = setInterval(() => {
          const sec = Math.max(0, Math.floor((new Date(state.holdExpiresAt).getTime() - Date.now()) / 1000));
          if (sec <= 0) {
            clearInterval(holdInterval);
            state.selectedNumbers = [];
            state.holdExpiresAt = null;
            paintHolds();
          } else {
            $cd.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
          }
        }, 1000);
      };

      document.getElementById('opExactAdd').onclick = async () => {
        const inp = document.getElementById('opExactInput');
        const raw = String(inp.value || '').trim();
        if (!/^\d+$/.test(raw)) return UI.toast('Escribe un número válido.', true);
        const num = Number(raw);
        if (num < startNum || num > endNum) return UI.toast(`El número debe estar entre ${startNum} y ${endNum}.`, true);
        if (state.selectedNumbers.includes(num)) return UI.toast('Ese número ya está en tu selección.');
        const next = [...state.selectedNumbers, num];
        try {
          const r = await RifaApi.call('public.hold.replace', {
            orgSlug: org.slug, raffleUid: raffle.raffle_uid, numbers: next, holdToken: state.holdToken || undefined
          }, { skipAuth: true });
          state.holdToken = r.holdToken;
          sessionStorage.setItem(`hold_${raffle.raffle_uid}`, r.holdToken);
          state.selectedNumbers = r.heldNumbers || next;
          state.holdExpiresAt = r.expiresAt || null;
          if (state.selectedNumbers.length > state.quantity) syncQty(state.selectedNumbers.length);
          inp.value = '';
          paintHolds();
        } catch (err) { UI.toast(err.message, true); }
      };

      document.getElementById('opRandFill').onclick = async () => {
        try {
          const r = await RifaApi.call('public.hold.randomFill', {
            orgSlug: org.slug, raffleUid: raffle.raffle_uid, numbers: state.selectedNumbers, targetCount: state.quantity, holdToken: state.holdToken || undefined
          }, { skipAuth: true });
          state.holdToken = r.holdToken;
          sessionStorage.setItem(`hold_${raffle.raffle_uid}`, r.holdToken);
          state.selectedNumbers = r.heldNumbers || [];
          state.holdExpiresAt = r.expiresAt || null;
          paintHolds();
        } catch (err) { UI.toast(err.message, true); }
      };

      document.getElementById('opClearHolds').onclick = async () => {
        if (state.holdToken) {
          await RifaApi.call('public.hold.release', { orgSlug: org.slug, raffleUid: raffle.raffle_uid, holdToken: state.holdToken }, { skipAuth: true }).catch(() => {});
        }
        state.selectedNumbers = [];
        state.holdExpiresAt = null;
        paintHolds();
      };
    }

    form.onsubmit = async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('opAlert');
      alertBox.classList.add('d-none');
      const btn = document.getElementById('opSubmitBtn');
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${t('processing')}`;

      try {
        if (allowManual) {
          if (requireManual && state.selectedNumbers.length !== state.quantity) {
            throw new Error(`Selecciona ${state.quantity} boleto(s) o pulsa "${t('randomFill')}".`);
          }
          if (!requireManual && state.selectedNumbers.length > 0 && state.selectedNumbers.length < state.quantity) {
            const filled = await RifaApi.call('public.hold.randomFill', {
              orgSlug: org.slug, raffleUid: raffle.raffle_uid, numbers: state.selectedNumbers, targetCount: state.quantity, holdToken: state.holdToken || undefined
            }, { skipAuth: true });
            state.holdToken = filled.holdToken;
            state.selectedNumbers = filled.heldNumbers || state.selectedNumbers;
          }
        }

        const fd = new FormData(form);
        let proofObj = null;
        const proofFile = document.getElementById('opProofFile').files[0];
        if (proofFile) {
          const enc = await RifaApi.fileToOptimizedBase64(proofFile);
          const rawRef = String(fd.get('proofReference') || '').trim();
          proofObj = {
            reference: rawRef.length >= 3 ? rawRef : ('CAPT-' + Date.now().toString().slice(-6)),
            fileBase64: enc.fileBase64,
            mimeType: enc.mimeType
          };
        }

        const pr = getPricing();
        const useManual = allowManual && state.selectedNumbers.length === state.quantity;
        const created = await RifaApi.call('public.order.create', {
          orgSlug: org.slug,
          raffleUid: raffle.raffle_uid,
          packageId: pr.packageId,
          quantity: state.quantity,
          selectedTicketNumbers: useManual ? state.selectedNumbers : [],
          ticketHoldToken: useManual ? (state.holdToken || null) : null,
          paymentMethodId: fd.get('paymentMethodId'),
          proof: proofObj,
          customer: {
            firstName: fd.get('firstName'), lastName: fd.get('lastName'),
            idNumber: fd.get('idNumber'), phone: fd.get('phone'),
            email: fd.get('email'), province: fd.get('province'),
            city: fd.get('city'), address: ''
          }
        }, { skipAuth: true });

        sessionStorage.removeItem(`hold_${raffle.raffle_uid}`);
        if (created.proofUploaded) UI.toast('¡Pedido y comprobante recibidos correctamente!');
        UI.navigate(`${base}/pedido/${encodeURIComponent(created.orderCode)}`);
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.classList.remove('d-none');
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    };
  }
  /* ==================== 1. LANDING DE PLATAFORMA ==================== */

  /* ==================== 1. LANDING COMERCIAL DE PLATAFORMA ==================== */

  function renderPlatformHome(UI) {
    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'platform' });
    UI.renderFooter({ mode: 'platform' });

    const waPhone = String(window.RIFAPRO_CONFIG?.PLATFORM_WHATSAPP || '').replace(/\D/g, '');
    const waHref = (msg) => waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
      : '/login';

    const features = [
      ['bi-lightning-charge', 'Velocidad en milisegundos', 'Caché perimetral en Cloudflare y carga instantánea preparada para picos de tráfico desde anuncios de Instagram, TikTok y WhatsApp.'],
      ['bi-ticket-perforated', 'Boletos en JSON atómico', 'Selección manual, aleatoria o mixta con reserva temporal anti-sobreventa y asignación única garantizada.'],
      ['bi-palette2', 'White-label real y dominio propio', 'Tu logo, paleta con contraste automático, páginas legales propias y conexión a tu dominio (ej. rifa.tuinstitucion.org).'],
      ['bi-shield-check', 'Antifraude y MFA obligatorio', 'Detector automático de comprobantes repetidos, bóveda privada en Drive y autenticación TOTP con confirmación Step-Up.'],
      ['bi-stars', 'Premios instantáneos SHA-256', 'Números premiados sellados criptográficamente antes de abrir ventas, tachado automático ¡SALIÓ! y evidencia pública.'],
      ['bi-globe-americas', 'Multipaís, multimoneda y WhatsApp', 'Listo para 8+ países (USD, DOP, COP, PEN, MXN, BRL/PIX, CLP), boleto PNG con QR y menú de WhatsApp personalizable.']
    ];

    // Puedes ajustar precios o textos aquí en cualquier momento
    const plans = [
      {
        code: 'COMERCIAL',
        name: 'Plan Comercial',
        price: 'Mensual o por evento',
        sub: 'Para organizadores de sorteos de vehículos, tecnología y efectivo.',
        featured: false,
        waMsg: 'Hola AppNexo, quiero cotizar el Plan Comercial de RifaPro Lite.',
        bullets: [
          'Tienda white-label con tu marca y paleta',
          'Checkout ágil 1-2-3 con copia de cuenta y C.I.',
          'Premios instantáneos SHA-256 + Top Compradores',
          'Boleto digital PNG con código QR verificable',
          'Detector de comprobantes duplicados y panel MFA'
        ]
      },
      {
        code: 'RECOMENDADO · ECUADOR Y LATAM',
        name: 'Plan Institucional',
        price: 'Tarifa preferencial',
        sub: 'Diseñado para colegios, comités de padres, fundaciones y clubes.',
        featured: true,
        waMsg: 'Hola AppNexo, me interesa el Plan Institucional de RifaPro Lite para un colegio o fundación.',
        bullets: [
          'Compra directa One-Page embebida en la portada',
          'Galería de Obras, inversión y presupuesto anual',
          'Módulo de Aportes Directos y Muro de Reseñas',
          'Roles separados: Presidente, Tesorería y Secretaría',
          'Exportación CSV lista para rendición de cuentas'
        ]
      },
      {
        code: 'PRO / AGENCIA',
        name: 'Plan Multi-Evento',
        price: 'A medida',
        sub: 'Para marcas de alto volumen con varias actividades simultáneas.',
        featured: false,
        waMsg: 'Hola AppNexo, quiero información sobre el Plan Pro / Multi-Evento de RifaPro Lite.',
        bullets: [
          'Múltiples rifas activas y catálogo en portada',
          'Dominio propio incluido + correo BYOK (Brevo/Resend)',
          'Colaboradores ampliados con control por rol',
          'Soporte prioritario y acompañamiento de lanzamiento',
          '0% comisiones por boleto vendido'
        ]
      }
    ];

    const faqs = [
      [
        '¿RifaPro Lite cobra comisión por cada boleto vendido?',
        'No. Cobras el 100% directamente en tus cuentas bancarias, billeteras digitales (DeUna, PIX, Nequi, Yape) o PayPal. Nosotros no intermediamos ni retenemos tu dinero.'
      ],
      [
        '¿Pueden repetirse números si varias personas compran al mismo tiempo?',
        'No. Cada organización utiliza un inventario JSON atómico con bloqueo exclusivo al reservar y aprobar, evitando ventas duplicadas incluso en lanzamientos con alto tráfico.'
      ],
      [
        '¿Sirve para rifas pro-mejoras de colegios, parroquias o fundaciones?',
        'Sí. Incluye Modo Institucional activable con compra One-Page, Galería de Obras y Transparencia, Aportes Directos de exalumnos o auspiciantes y reportes CSV para rendición de cuentas.'
      ],
      [
        '¿Puedo conectar mi propio dominio y personalizar los colores?',
        'Sí. Puedes operar en rifas.appnexo.dev/o/tu-marca o conectar tu propio dominio o subdominio (por ejemplo, rifa.tuinstitucion.org) con certificado SSL y tu paleta de marca.'
      ],
      [
        '¿Cuánto tiempo toma activar mi tienda?',
        'El aprovisionamiento es automático: el mismo día dejamos creada tu organización aislada, tu base de datos en Google Sheets, carpetas privadas de comprobantes y accesos del equipo.'
      ]
    ];

    UI.$app.innerHTML = `
      <main class="platform-home">
        <!-- HERO COMERCIAL -->
        <section class="platform-hero py-5 py-lg-6">
          <div class="container py-lg-3">
            <div class="row align-items-center g-5">
              <div class="col-lg-7">
                <span class="platform-kicker">RIFAPRO LITE · PLATAFORMA MULTI-SAAS · APPNEXO</span>
                <h1 class="platform-title mt-3">Tu plataforma de rifas con marca propia y 0% comisiones.</h1>
                <p class="platform-lead mt-4">
                  Un solo sistema white-label para <strong>sorteos comerciales de alto impacto</strong> y
                  <strong>rifas institucionales pro-mejoras</strong> en colegios, fundaciones y clubes.
                  Recibe pagos directo en tus cuentas y valida todo desde un panel seguro.
                </p>
                <div class="d-flex flex-wrap gap-3 mt-4">
                  <a class="btn btn-success btn-lg rounded-pill px-4" href="${waHref('Hola AppNexo, quiero activar mi tienda en RifaPro Lite y conocer los planes.')}" target="_blank" rel="noopener">
                    <i class="bi bi-whatsapp me-2"></i>Solicitar activación
                  </a>
                  <a class="btn btn-outline-light btn-lg rounded-pill px-4" href="#demos">
                    <i class="bi bi-eye me-2"></i>Probar tiendas demo
                  </a>
                  <a class="btn btn-outline-success btn-lg rounded-pill px-4" href="/login" data-link>
                    <i class="bi bi-box-arrow-in-right me-2"></i>Ingresar
                  </a>
                </div>
                <div class="platform-trust-row mt-4">
                  <span><i class="bi bi-percent"></i> 0% comisión por venta</span>
                  <span><i class="bi bi-lightning-charge-fill"></i> Carga ~45 ms (Cloudflare)</span>
                  <span><i class="bi bi-globe2"></i> 8+ países · ES / PT-BR</span>
                  <span><i class="bi bi-shield-lock-fill"></i> MFA + datos aislados</span>
                </div>
              </div>

              <div class="col-lg-5">
                <div class="platform-hero-card">
                  <div class="platform-window-bar">
                    <span></span><span></span><span></span>
                    <small>rifas.appnexo.dev</small>
                  </div>
                  <div class="platform-metric-grid mb-3">
                    <div><small>Respuesta Edge</small><strong class="text-success">~45 ms</strong></div>
                    <div><small>Comisión / boleto</small><strong>0%</strong></div>
                    <div><small>Países listos</small><strong>8+</strong></div>
                    <div><small>Aislamiento</small><strong>100%</strong></div>
                  </div>
                  <div class="platform-demo-order mb-3">
                    <small><i class="bi bi-patch-check-fill text-success me-1"></i>Listo para vender hoy</small>
                    <strong>Dos modos activables: Comercial e Institucional</strong>
                    <div class="d-flex flex-wrap gap-2 mt-2">
                      <a class="btn btn-sm btn-success rounded-pill px-3" href="/o/demo-sorteos-rd" data-link>Demo Comercial</a>
                      <a class="btn btn-sm btn-outline-light rounded-pill px-3" href="/o/demo-appnexo" data-link>Demo Institucional</a>
                    </div>
                  </div>
                  <form id="go-org-form" class="pt-1">
                    <label class="form-label small mb-1">¿Ya tienes organización? Abre tu tienda</label>
                    <div class="input-group">
                      <span class="input-group-text bg-transparent text-secondary">/o/</span>
                      <input class="form-control" id="go-org-slug" placeholder="tu-organizacion" required />
                      <button class="btn btn-success" type="submit">Abrir</button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- DOS MODOS DE OPERACIÓN -->
        <section id="modos" class="platform-section py-5">
          <div class="container py-lg-4">
            <div class="platform-section-heading text-center mx-auto">
              <span class="platform-kicker">UN SOLO MOTOR · DOS ENFOQUES</span>
              <h2>Elige el formato ideal para tu campaña</h2>
              <p>Activa o desactiva módulos por organización sin pagar desarrollos a medida.</p>
            </div>

            <div class="row g-4 mt-4">
              <div class="col-lg-6">
                <article class="platform-mode-card h-100 d-flex flex-column">
                  <div class="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <span class="platform-badge-pill"><i class="bi bi-rocket-takeoff me-1"></i>MODO COMERCIAL</span>
                    <span class="small text-secondary">Emprendedores y marcas</span>
                  </div>
                  <h3 class="h3 fw-bold">Sorteos dinámicos de alta conversión</h3>
                  <p class="platform-copy small mb-3">Pensado para rifas de autos, motos, tecnología o efectivo con tráfico desde redes sociales.</p>
                  <ul class="platform-check-list mb-4">
                    <li><i class="bi bi-check-circle-fill"></i>Cuenta regresiva, barra de avance en vivo y catálogo multi-rifa</li>
                    <li><i class="bi bi-check-circle-fill"></i>Premios instantáneos SHA-256 con tablero interactivo ¡SALIÓ!</li>
                    <li><i class="bi bi-check-circle-fill"></i>Checkout ágil en pasos 1-2-3 y ranking de Top Compradores</li>
                    <li><i class="bi bi-check-circle-fill"></i>Boleto digital PNG descargable con QR y aviso por WhatsApp</li>
                  </ul>
                  <div class="mt-auto d-flex flex-wrap gap-2">
                    <a class="btn btn-success rounded-pill px-4" href="/o/demo-sorteos-rd" data-link><i class="bi bi-eye me-1"></i>Ver demo comercial</a>
                    <a class="btn btn-outline-light rounded-pill px-4" href="${waHref('Hola AppNexo, quiero activar una tienda en Modo Comercial con RifaPro Lite.')}" target="_blank" rel="noopener">Cotizar</a>
                  </div>
                </article>
              </div>

              <div class="col-lg-6">
                <article class="platform-mode-card is-featured h-100 d-flex flex-column">
                  <div class="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <span class="platform-badge-pill is-gold"><i class="bi bi-building-check me-1"></i>MODO INSTITUCIONAL</span>
                    <span class="small text-secondary">Colegios, fundaciones y clubes</span>
                  </div>
                  <h3 class="h3 fw-bold">Rifas pro-mejoras y transparencia total</h3>
                  <p class="platform-copy small mb-3">Diseñado para comités de padres de familia, instituciones educativas y campañas solidarias.</p>
                  <ul class="platform-check-list mb-4">
                    <li><i class="bi bi-check-circle-fill"></i>Compra directa <strong>One-Page</strong>: paquetes, cuentas y comprobante en una sola pantalla</li>
                    <li><i class="bi bi-check-circle-fill"></i><strong>Galería de Obras y Transparencia</strong> con inversión acumulada y filtros</li>
                    <li><i class="bi bi-check-circle-fill"></i><strong>Aportes Directos y Muro de Reseñas</strong> para exalumnos y auspiciantes</li>
                    <li><i class="bi bi-check-circle-fill"></i>Roles separados (Presidente, Tesorería, Secretaría) + exportación CSV</li>
                  </ul>
                  <div class="mt-auto d-flex flex-wrap gap-2">
                    <a class="btn btn-success rounded-pill px-4" href="/o/demo-appnexo" data-link><i class="bi bi-eye me-1"></i>Ver demo institucional</a>
                    <a class="btn btn-outline-light rounded-pill px-4" href="${waHref('Hola AppNexo, quiero activar RifaPro Lite en Modo Institucional para un colegio o fundación.')}" target="_blank" rel="noopener">Solicitar propuesta</a>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <!-- DEMOS INTERACTIVAS EN VIVO -->
        <section id="demos" class="platform-section-alt py-5">
          <div class="container py-lg-4">
            <div class="platform-section-heading text-center mx-auto">
              <span class="platform-kicker">PRUÉBALO TÚ MISMO</span>
              <h2>Tiendas reales operando ahora mismo</h2>
              <p>Explora la velocidad de carga, el proceso de compra móvil y el verificador oficial en ambos modos.</p>
            </div>

            <div class="row g-4 mt-4 justify-content-center">
              <div class="col-md-6 col-lg-5">
                <article class="platform-demo-card h-100 d-flex flex-column">
                  <div class="platform-demo-top">
                    <span class="badge text-bg-success rounded-pill">Comercial · Tema Oscuro</span>
                    <span class="small text-secondary">/o/demo-sorteos-rd</span>
                  </div>
                  <h3 class="h4 fw-bold mt-3 mb-2">Demo Sorteos Comerciales</h3>
                  <p class="platform-copy small mb-4">Ejemplo con vehículo principal, compra mínima, premios instantáneos tachados al salir y checkout en pasos.</p>
                  <a class="btn btn-success rounded-pill w-100 mt-auto" href="/o/demo-sorteos-rd" data-link>
                    <i class="bi bi-box-arrow-up-right me-1"></i>Abrir demo comercial
                  </a>
                </article>
              </div>

              <div class="col-md-6 col-lg-5">
                <article class="platform-demo-card h-100 d-flex flex-column">
                  <div class="platform-demo-top">
                    <span class="badge text-bg-warning text-dark rounded-pill">Institucional · Tema Claro</span>
                    <span class="small text-secondary">/o/demo-appnexo</span>
                  </div>
                  <h3 class="h4 fw-bold mt-3 mb-2">Demo Institucional Pro-Mejoras</h3>
                  <p class="platform-copy small mb-4">Ejemplo en USD con compra One-Page embebida, Galería de Obras ejecutadas y Muro de Aportes Directos.</p>
                  <a class="btn btn-success rounded-pill w-100 mt-auto" href="/o/demo-appnexo" data-link>
                    <i class="bi bi-box-arrow-up-right me-1"></i>Abrir demo institucional
                  </a>
                </article>
              </div>
            </div>
          </div>
        </section>

        <!-- FUNCIONALIDADES PRINCIPALES -->
        <section id="funciones" class="platform-section py-5">
          <div class="container py-lg-4">
            <div class="platform-section-heading text-center mx-auto">
              <span class="platform-kicker">UNA SOLA OPERACIÓN</span>
              <h2>Todo el flujo de venta en un mismo sistema</h2>
              <p>El organizador controla su negocio desde el celular o computador; el comprador solo ve la marca y moneda de quien organiza.</p>
            </div>
            <div class="row g-4 mt-4">
              ${features.map((f) => `
                <div class="col-md-6 col-xl-4">
                  <article class="platform-feature-card h-100">
                    <i class="bi ${f[0]}"></i>
                    <h3>${f[1]}</h3>
                    <p>${f[2]}</p>
                  </article>
                </div>`).join('')}
            </div>
          </div>
        </section>

        <!-- SEGURIDAD Y ARQUITECTURA -->
        <section id="seguridad" class="platform-section-alt py-5">
          <div class="container py-lg-4">
            <div class="row align-items-center g-5">
              <div class="col-lg-6">
                <span class="platform-kicker">ARQUITECTURA AISLADA Y SEGURA</span>
                <h2 class="mt-2">Control financiero real, sin exponer datos de tus compradores</h2>
                <p class="platform-copy mt-3">
                  A diferencia de formularios improvisados donde cualquiera ve cédulas o comprobantes, RifaPro Lite separa la tienda pública de la bóveda privada del organizador.
                </p>
                <div class="platform-security-list">
                  <div><i class="bi bi-check-circle-fill"></i><span><strong>Base de datos propia por cliente:</strong> cada organización opera sobre su propio Google Sheet y carpeta privada de comprobantes.</span></div>
                  <div><i class="bi bi-check-circle-fill"></i><span><strong>Alerta de referencias duplicadas:</strong> el panel avisa en rojo si alguien intenta reutilizar el mismo número de transferencia.</span></div>
                  <div><i class="bi bi-check-circle-fill"></i><span><strong>Verificador protegido:</strong> el comprador consulta sus boletos con doble dato, manteniendo siempre los vouchers en privado.</span></div>
                  <div><i class="bi bi-check-circle-fill"></i><span><strong>Correo propio opcional (BYOK):</strong> conecta Brevo o Resend para enviar boletos automáticos desde tu marca.</span></div>
                </div>
              </div>
              <div class="col-lg-6">
                <div class="platform-architecture-card">
                  <div class="platform-node platform-node-owner">
                    <strong><i class="bi bi-lightning-charge-fill text-success me-1"></i>Tienda White-Label + Cloudflare Edge</strong>
                    <span>Carga instantánea (~45 ms) · Dominio propio SSL · ES / PT-BR</span>
                  </div>
                  <div class="platform-line"></div>
                  <div class="platform-node">
                    <strong><i class="bi bi-cpu me-1"></i>Motor Transaccional + Inventario JSON</strong>
                    <span>Reservas atómicas · Anti-duplicados · Hash SHA-256</span>
                  </div>
                  <div class="platform-line"></div>
                  <div class="platform-node-row">
                    <div class="platform-node">
                      <strong><i class="bi bi-shield-lock me-1"></i>Panel /admin MFA</strong>
                      <span>Owner · Admin · Tesorería · Viewer</span>
                    </div>
                    <div class="platform-node">
                      <strong><i class="bi bi-file-earmark-spreadsheet me-1"></i>Sheet + Drive Privado</strong>
                      <span>Exportación CSV · Comprobantes cifrados</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- PLANES -->
        <section id="planes" class="platform-section py-5">
          <div class="container py-lg-4">
            <div class="platform-section-heading text-center mx-auto">
              <span class="platform-kicker">PLANES FLEXIBLES</span>
              <h2>Sin comisiones ocultas ni porcentajes sobre tu recaudación</h2>
              <p>Elige modalidad por evento o suscripción mensual según la frecuencia de tus actividades.</p>
            </div>

            <div class="row g-4 mt-4 align-items-stretch">
              ${plans.map((pl) => `
                <div class="col-lg-4">
                  <article class="platform-tier-card h-100 d-flex flex-column ${pl.featured ? 'is-featured' : ''}">
                    <span class="platform-badge-pill ${pl.featured ? 'is-gold' : ''} mb-3">${UI.esc(pl.code)}</span>
                    <h3 class="h4 fw-bold mb-1">${UI.esc(pl.name)}</h3>
                    <div class="platform-tier-price my-2">${UI.esc(pl.price)}</div>
                    <p class="platform-copy small mb-4">${UI.esc(pl.sub)}</p>
                    <ul class="platform-check-list mb-4">
                      ${pl.bullets.map((b) => `<li><i class="bi bi-check-circle-fill"></i>${UI.esc(b)}</li>`).join('')}
                    </ul>
                    <a class="btn ${pl.featured ? 'btn-success' : 'btn-outline-light'} rounded-pill w-100 mt-auto py-2" href="${waHref(pl.waMsg)}" target="_blank" rel="noopener">
                      <i class="bi bi-whatsapp me-1"></i>Consultar este plan
                    </a>
                  </article>
                </div>`).join('')}
            </div>
          </div>
        </section>

        <!-- PREGUNTAS FRECUENTES -->
        <section id="faq" class="platform-section-alt py-5">
          <div class="container py-lg-4">
            <div class="platform-section-heading text-center mx-auto mb-4">
              <span class="platform-kicker">PREGUNTAS FRECUENTES</span>
              <h2>Resolvemos tus dudas antes de lanzar</h2>
            </div>
            <div class="vstack gap-3 mx-auto" style="max-width:820px">
              ${faqs.map((q, idx) => `
                <details class="platform-faq-item" ${idx === 0 ? 'open' : ''}>
                  <summary>
                    <span>${UI.esc(q[0])}</span>
                    <i class="bi bi-chevron-down"></i>
                  </summary>
                  <p>${UI.esc(q[1])}</p>
                </details>`).join('')}
            </div>
          </div>
        </section>

        <!-- CTA FINAL -->
        <section class="platform-cta py-5">
          <div class="container py-lg-4">
            <div class="platform-cta-card text-center">
              <span class="platform-kicker">ACTIVACIÓN RÁPIDA CON APPNEXO</span>
              <h2 class="mt-2">¿Listo para profesionalizar tu próxima rifa?</h2>
              <p class="mt-3 mb-4">
                Escríbenos por WhatsApp, te mostramos una demo personalizada con el logo de tu marca o institución y dejamos tu tienda lista para vender el mismo día.
              </p>
              <div class="d-flex flex-wrap justify-content-center gap-3">
                <a class="btn btn-success btn-lg rounded-pill px-5" href="${waHref('Hola AppNexo, quiero agendar una demo personalizada de RifaPro Lite.')}" target="_blank" rel="noopener">
                  <i class="bi bi-whatsapp me-2"></i>Hablar por WhatsApp
                </a>
                <a class="btn btn-outline-light btn-lg rounded-pill px-4" href="mailto:${UI.esc(window.RIFAPRO_CONFIG?.PLATFORM_EMAIL || 'contact@appnexo.dev')}?subject=${encodeURIComponent('Cotización RifaPro Lite')}">
                  <i class="bi bi-envelope me-2"></i>Cotizar por correo
                </a>
                <a class="btn btn-outline-light btn-lg rounded-pill px-4" href="https://appnexo.dev" target="_blank" rel="noopener">
                  Conocer AppNexo <i class="bi bi-arrow-up-right ms-1"></i>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>`;

    document.getElementById('go-org-form').onsubmit = (e) => {
      e.preventDefault();
      const slug = document.getElementById('go-org-slug').value.trim().toLowerCase().replace(/^\/?o\//, '');
      if (slug) UI.navigate(`/o/${encodeURIComponent(slug)}`);
    };
  }

  /* ==================== 2. LOGIN (CON MFA TOTP) ==================== */

  function renderLogin(UI) {
    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'platform' });
    UI.renderFooter({ mode: 'platform' });

    UI.$app.innerHTML = `
      <main class="simple-page py-5 flex-grow-1 d-flex align-items-center">
        <div class="container">
          <div class="narrow-panel panel-card p-4 p-lg-5 mx-auto">
            <div class="section-icon mb-4"><i class="bi bi-person-lock"></i></div>
            <span class="eyebrow">RifaPro Lite · Acceso seguro</span>
            <h1 class="display-6 fw-bold mt-2">Iniciar sesión</h1>
            <p class="text-secondary">Accede como propietario de plataforma, organizador o colaborador.</p>
            <div id="loginError" class="alert alert-danger d-none mt-3"></div>
            <form id="login-form" class="mt-4">
              <div class="mb-3">
                <label class="form-label" for="loginEmail">Correo electrónico</label>
                <input class="form-control form-control-lg" id="loginEmail" name="email" type="email" required autocomplete="username" />
              </div>
              <div class="mb-4">
                <label class="form-label" for="loginPass">Contraseña</label>
                <input class="form-control form-control-lg" id="loginPass" name="password" type="password" required autocomplete="current-password" />
              </div>
              <button id="btn-login" class="btn btn-success btn-lg rounded-pill w-100" type="submit">
                <i class="bi bi-box-arrow-in-right me-1"></i> Ingresar
              </button>
            </form>
          </div>
        </div>
      </main>`;

    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-login');
      const errBox = document.getElementById('loginError');
      errBox.classList.add('d-none');
      btn.disabled = true;
      try {
        const fd = new FormData(e.target);
        const res = await RifaApi.call('auth.login', { email: fd.get('email'), password: fd.get('password') }, { skipAuth: true });
        if (res.mfaRequired) {
          RifaApi.setPendingMfa(res);
          UI.navigate(res.mfaMode === 'setup' ? '/mfa/configurar' : '/mfa/verificar');
          return;
        }
        RifaApi.setSession(res);
        UI.toast(`Bienvenido, ${res.user.display_name}`);
        if (res.user.platform_role === 'owner' && !res.activeOrg) UI.navigate('/platform');
        else UI.navigate('/admin');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
        btn.disabled = false;
      }
    };
  }

  /* ==================== 3. STOREFRONT WHITE-LABEL V3.2 ==================== */

  async function renderStorefront(UI, ctx, preloadedData) {
    const qs = new URLSearchParams(window.location.search);
    const reqRaffleUid = qs.get('raffle') || '';
    const startPath = window.location.pathname + window.location.search;

    if (!preloadedData) {
      const cachedObj = readBootCache(ctx, reqRaffleUid);
      if (cachedObj) {
        writeBootCache(ctx, reqRaffleUid, cachedObj);
        const cachedRaw = JSON.stringify(cachedObj);
        renderStorefront(UI, ctx, cachedObj);
        RifaApi.call('public.bootstrap', {
          orgSlug: ctx.orgSlug,
          domain: ctx.domain,
          raffleUid: reqRaffleUid || undefined
        }, { skipAuth: true }).then((fresh) => {
          writeBootCache(ctx, reqRaffleUid, fresh);
          const freshRaw = JSON.stringify(fresh);
          const stillHere = (window.location.pathname + window.location.search) === startPath;
          const activeEl = document.activeElement;
          const typing = activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName);
          if (stillHere && !typing && freshRaw !== cachedRaw) {
            const y = window.scrollY;
            if (UI.clearTimers) UI.clearTimers();
            renderStorefront(UI, ctx, fresh);
            window.scrollTo(0, y);
          }
        }).catch(() => {});
        return;
      }
      UI.showSpinner();
    }

    try {
      const data = preloadedData || await RifaApi.call('public.bootstrap', {
        orgSlug: ctx.orgSlug,
        domain: ctx.domain,
        raffleUid: reqRaffleUid || undefined
      }, { skipAuth: true });
      if (!preloadedData) writeBootCache(ctx, reqRaffleUid, data);
      const { organization: org, raffle, recentWinners = [], catalogRaffles = [], paymentMethods = [], contributions = null, works = null } = data;
      const pp = org.publicProfile || {};
      RifaApi.registerOrgShard(org.slug, org.api_shard_url);
      const { base, home } = publicNav(UI, org, ctx.customDomainMode);
      renderWaFloat(org, raffle);

      const hKey = histCacheKey(ctx);
      if (!prefetchedHist[hKey] && !readHistCache(ctx)) {
        prefetchedHist[hKey] = true;
        setTimeout(() => {
          RifaApi.call('public.history', { orgSlug: org.slug, domain: ctx.domain }, { skipAuth: true })
            .then((h) => writeHistCache(ctx, h))
            .catch(() => {});
        }, 1200);
      }

      const t = (k) => I18n.t(org, k);
      const fmt = (v) => I18n.formatMoney(v, org.currency, org.country_code);
      const country = I18n.getCountry(org.country_code);
      const checkoutBase = `${base}/checkout`;

      if (!raffle) {
        UI.$app.innerHTML = `
          <main class="storefront-shell theme-custom py-5">
            <section class="container py-5">
              <div class="storefront-empty text-center mx-auto p-5" style="max-width:680px">
                <div class="storefront-icon mx-auto mb-3"><i class="bi bi-calendar2-event"></i></div>
                <h1 class="h2">${UI.esc(org.name)}</h1>
                <p class="storefront-muted mb-4">Próxima actividad en preparación.</p>
                <a class="btn btn-brand-outline rounded-pill px-4" href="${base}/historial" data-link>${t('fullHistory')}</a>
              </div>
            </section>
          </main>`;
        return;
      }

      const sold = Number(raffle.counts?.s || 0);
      const total = Number(raffle.total_tickets || 1);
      const target = Number(raffle.targetLimit || total);
      const progress = target > 0 ? Math.min(100, Math.max(0, (sold / target) * 100)) : 0;
      const progressLabel = progress.toLocaleString(country.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const remaining = Math.max(0, Number(raffle.remainingTargetCapacity || 0));
      const minTickets = Math.max(1, Number(raffle.min_tickets || 1));
      const salesOpen = raffle.status === 'active' && remaining >= minTickets;
      const allPackages = raffle.packages || [];
      const eligiblePackages = allPackages.filter((p) => Number(p.quantity) >= minTickets);
      const packages = eligiblePackages.length ? eligiblePackages : allPackages;
      const prizes = raffle.prizes || [];
      const gallery = raffle.gallery || [];
      const topBuyers = raffle.topBuyers || [];
      const mainPrize = prizes[0] || { name: raffle.title, description: raffle.description, image_url: '' };
      const heroImg = mainPrize.image_url || gallery[0]?.image_url || '';
      const maxCustom = Math.max(minTickets, Math.min(100, remaining));
      const tutorial = org.tutorial?.enabled ? I18n.getEmbeddableVideo(org.tutorial.url) : null;
      const raffleParam = `&raffle=${encodeURIComponent(raffle.raffle_uid)}`;

      const drawMs = raffle.draw_at ? new Date(raffle.draw_at).getTime() : NaN;
      const hasCountdown = salesOpen && !isNaN(drawMs) && drawMs > Date.now();

      const btnPkgLabel = raffle.assignment_mode === 'selectable_unique'
        ? t('btnChoose') : (raffle.assignment_mode === 'mixed_unique' ? t('btnMix') : t('btnBuy'));

      const instantItems = (raffle.instantPrizes && Array.isArray(raffle.instantPrizes.items)) ? raffle.instantPrizes.items : [];

      if (salesOpen) document.body.classList.add('has-mobile-cta');

      UI.$app.innerHTML = `
        <main class="storefront-shell theme-custom">
          ${!salesOpen ? `
            <section class="container pt-4">
              <div class="storefront-notice">
                <div><i class="bi bi-lock-fill me-2"></i><strong>${raffle.status === 'closed' || remaining < minTickets ? t('soldOutLabel') : UI.esc(raffle.status.toUpperCase())}.</strong> Las compras nuevas están deshabilitadas.</div>
                <a class="btn btn-sm btn-brand-outline rounded-pill" href="${base}/historial" data-link>${t('fullHistory')}</a>
              </div>
            </section>` : ''}

          <section class="storefront-hero">
            <div class="container py-5 py-lg-6">
              <div class="row align-items-center g-5">
                <div class="col-lg-6">
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <div class="storefront-kicker">${UI.esc(org.event_label || 'Actividad')} #${raffle.event_number} · ${UI.esc(raffle.title)}</div>
                    ${raffle.badge_label ? `<span class="storefront-chip">${UI.esc(raffle.badge_label)}</span>` : ''}
                  </div>
                  <h1 class="storefront-title mt-3">${UI.esc(raffle.subtitle || mainPrize.name)}</h1>
                  <p class="storefront-lead mt-3">${UI.esc(raffle.description || mainPrize.description || t('choosePkgSub'))}</p>

                  ${hasCountdown ? `
                    <div class="mt-3">
                      <div class="small fw-bold storefront-kicker"><i class="bi bi-clock-history me-1"></i>${t('drawInLabel')}</div>
                      <div class="draw-countdown-box" id="sfDrawCountdown">
                        <div><strong id="cdD">00</strong><span>${t('days')}</span></div>
                        <div><strong id="cdH">00</strong><span>${t('hours')}</span></div>
                        <div><strong id="cdM">00</strong><span>${t('mins')}</span></div>
                        <div><strong id="cdS">00</strong><span>${t('secs')}</span></div>
                      </div>
                    </div>` : ''}

                  <div class="d-flex flex-wrap gap-2 mt-4">
                    ${salesOpen ? `<a class="btn btn-brand-primary btn-lg rounded-pill px-4" href="#paquetes"><i class="bi bi-ticket-perforated me-1"></i>${t('buyTickets')} · ${fmt(raffle.ticket_price)}</a>` : ''}
                    <a class="btn btn-brand-outline btn-lg rounded-pill px-4" href="${base}/consultar" data-link><i class="bi bi-search me-1"></i>${t('lookupBtn')}</a>
                    ${tutorial?.url ? (tutorial.embeddable
                      ? `<button id="btn-open-tutorial" class="btn btn-outline-warning btn-lg rounded-pill px-4" type="button"><i class="bi bi-play-circle me-1"></i>${UI.esc(org.tutorial.title)}</button>`
                      : `<a class="btn btn-outline-warning btn-lg rounded-pill px-4" href="${UI.esc(tutorial.url)}" target="_blank" rel="noopener"><i class="bi bi-play-circle me-1"></i>${UI.esc(org.tutorial.title)}</a>`) : ''}
                  </div>

                  <div class="storefront-trust-row mt-4">
                    ${minTickets > 1 ? `<span><i class="bi bi-bag-check"></i> ${t('minBuyLabel')}: ${minTickets}</span>` : ''}
                    <span><i class="bi bi-shield-check"></i> ${t('trustVerified')}</span>
                    <span><i class="bi bi-ticket-perforated"></i> ${t('trustUnique')}</span>
                    <span><i class="bi bi-clock-history"></i> ${t('trustHistory')}</span>
                  </div>
                </div>

                <div class="col-lg-6">
                  <div class="storefront-prize-card">
                    ${heroImg
                      ? `<img src="${UI.esc(heroImg)}" alt="${UI.esc(mainPrize.name)}" class="storefront-hero-image" />`
                      : `<div class="storefront-hero-placeholder"><i class="bi bi-gift"></i></div>`}
                    <div class="p-4 p-lg-5">
                      <span class="storefront-chip">${t('mainPrize')}</span>
                      <h2 class="h2 mt-3 mb-2">${UI.esc(mainPrize.name)}</h2>
                      <p class="storefront-muted mb-0">${UI.esc(mainPrize.description || raffle.description || '')}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section class="container pb-5">
            <div class="storefront-progress-card">
              <div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
                <div>
                  <div class="storefront-kicker">${t('progressKicker')}</div>
                  <h2 class="h3 mt-2 mb-0">${progressLabel}% ${t('soldLabel')}</h2>
                </div>
                <div class="small storefront-muted"><strong>${sold.toLocaleString(country.locale)}</strong> / ${target.toLocaleString(country.locale)}</div>
              </div>
              <div class="storefront-progress"><span style="width:${progress.toFixed(2)}%"></span></div>
              <p class="storefront-muted small mt-3 mb-0">${t('progressNote')}</p>
            </div>
          </section>

          ${catalogRaffles.length > 1 ? `
            <section class="storefront-section storefront-section-alt">
              <div class="container py-5">
                <div class="text-center storefront-section-heading mx-auto mb-4">
                  <div class="storefront-kicker">${t('otherRafflesKicker')}</div>
                  <h2 class="display-6 fw-bold mt-2">${t('otherRafflesTitle')}</h2>
                </div>
                <div class="row g-3 justify-content-center">
                  ${catalogRaffles.map((cr) => {
                    const isCurrent = cr.raffle_uid === raffle.raffle_uid;
                    const isSoldOut = cr.status !== 'active' || cr.progress_pct >= 100;
                    return `
                      <div class="col-sm-6 col-lg-4">
                        <article class="catalog-raffle-card h-100 d-flex flex-column ${isCurrent ? 'border-2' : ''}" style="${isCurrent ? 'border-color:var(--brand-primary)' : ''}">
                          ${cr.cover_image_url
                            ? `<img src="${UI.esc(cr.cover_image_url)}" alt="${UI.esc(cr.title)}" class="catalog-raffle-img" loading="lazy" />`
                            : `<div class="catalog-raffle-img d-grid place-items-center text-secondary"><i class="bi bi-gift fs-1 m-auto"></i></div>`}
                          ${isSoldOut ? `<span class="catalog-soldout-stamp">${t('soldOutLabel')}</span>` : (cr.badge_label ? `<span class="catalog-soldout-stamp" style="background:var(--brand-primary);color:var(--brand-primary-contrast)">${UI.esc(cr.badge_label)}</span>` : '')}
                          <div class="p-3 d-flex flex-column flex-grow-1">
                            <div class="small storefront-kicker">${UI.esc(org.event_label || 'Actividad')} #${cr.event_number}</div>
                            <h3 class="h5 mt-1 mb-1">${UI.esc(cr.title)}</h3>
                            ${cr.min_tickets > 1 ? `<div class="small storefront-muted mb-2">${t('minBuyLabel')}: ${cr.min_tickets}</div>` : ''}
                            <div class="mt-auto pt-2">
                              <div class="d-flex justify-content-between small mb-1"><span>Progreso</span><strong>${cr.progress_pct}%</strong></div>
                              <div class="storefront-progress" style="height:10px"><span style="width:${cr.progress_pct}%"></span></div>
                              <div class="d-flex justify-content-between align-items-center mt-3">
                                <strong class="fs-5">${fmt(cr.ticket_price)}</strong>
                                ${isCurrent
                                  ? `<a class="btn btn-sm btn-brand-primary rounded-pill px-3" href="#paquetes">${isSoldOut ? 'Viendo' : t('btnBuy')}</a>`
                                  : `<a class="btn btn-sm btn-brand-outline rounded-pill px-3" href="${home}?raffle=${encodeURIComponent(cr.raffle_uid)}" data-link>${isSoldOut ? 'Ver' : t('btnBuy')}</a>`}
                              </div>
                            </div>
                          </div>
                        </article>
                      </div>`;
                  }).join('')}
                </div>
              </div>
            </section>` : ''}

          <section id="paquetes" class="storefront-section">
            <div class="container py-5">
              ${pp.onepage_checkout_enabled && salesOpen
                ? renderOnePageCheckoutHtml(UI, org, raffle, paymentMethods, packages, minTickets, remaining, base, fmt, t, country)
                : `
              <div class="text-center storefront-section-heading mx-auto">
                <div class="storefront-kicker">${t('quickBuy')}</div>
                <h2 class="display-6 fw-bold mt-2">${t('choosePkg')}</h2>
                <p class="storefront-muted">${t('choosePkgSub')}${minTickets > 1 ? ` · <strong>${t('minBuyLabel')}: ${minTickets}</strong>` : ''}</p>
              </div>
              <div class="row g-3 justify-content-center mt-3">
                ${packages.map((pkg) => {
                  const qty = Number(pkg.quantity);
                  const meetsMin = qty >= minTickets;
                  const canBuy = salesOpen && qty <= remaining && meetsMin;
                  return `
                    <div class="col-sm-6 col-lg-3">
                      <article class="storefront-package-card h-100 ${pkg.badge ? 'featured' : ''}">
                        ${pkg.badge ? `<span class="storefront-package-badge">${UI.esc(pkg.badge)}</span>` : ''}
                        <i class="bi bi-ticket-perforated storefront-package-icon"></i>
                        <div class="fw-bold mt-3">×${qty} ${qty === 1 ? t('ticketSing') : t('ticketPlur')}</div>
                        <div class="storefront-package-price mt-3">${fmt(pkg.price)}</div>
                        <div class="storefront-muted small">${fmt(Number(pkg.price) / qty)} ${t('perNumber')}</div>
                        ${canBuy
                          ? `<a class="btn btn-brand-primary rounded-pill w-100 mt-4" href="${checkoutBase}?packageId=${encodeURIComponent(pkg.package_id)}&quantity=${qty}${raffleParam}" data-link>${btnPkgLabel}</a>`
                          : `<button class="btn btn-outline-secondary rounded-pill w-100 mt-4" disabled>${!meetsMin ? `Mín. ${minTickets}` : (salesOpen ? `Max ${remaining}` : t('soldOutLabel'))}</button>`}
                      </article>
                    </div>`;
                }).join('')}
              </div>

              ${salesOpen ? `
                <div class="storefront-custom-quantity mx-auto mt-4">
                  <div class="row g-3 align-items-center">
                    <div class="col-md-5">
                      <div class="fw-bold">${t('customQty')}</div>
                      <div class="storefront-muted small" id="sf-custom-total">${fmt(minTickets * Number(raffle.ticket_price))}</div>
                      ${minTickets > 1 ? `<div class="small storefront-muted">${t('minBuyLabel')}: ${minTickets}</div>` : ''}
                    </div>
                    <div class="col-md-4">
                      <div class="quantity-control">
                        <button type="button" class="btn-qty" id="sf-qty-minus">−</button>
                        <input id="sf-custom-qty" type="number" min="${minTickets}" max="${maxCustom}" value="${minTickets}" />
                        <button type="button" class="btn-qty" id="sf-qty-plus">+</button>
                      </div>
                    </div>
                    <div class="col-md-3">
                      <button type="button" id="sf-custom-go" class="btn btn-brand-primary rounded-pill w-100">${t('continueBtn')}</button>
                    </div>
                  </div>
                </div>` : ''}`}
            </div>
          </section>

          ${raffle.show_top_buyers && topBuyers.length ? `
            <section class="storefront-section storefront-section-alt" id="top-compradores">
              <div class="container py-5">
                <div class="text-center storefront-section-heading mx-auto mb-4">
                  <div class="storefront-kicker"><i class="bi bi-trophy-fill me-1"></i>${t('topBuyersKicker')}</div>
                  <h2 class="display-6 fw-bold mt-2">${t('topBuyersTitle')}</h2>
                  <p class="storefront-muted">${t('topBuyersSub')}</p>
                </div>
                <div class="vstack gap-2 mx-auto" style="max-width:640px">
                  ${topBuyers.map((tb, idx) => `
                    <div class="top-buyer-row">
                      <div class="d-flex align-items-center gap-3">
                        <div class="top-buyer-rank">${idx === 0 ? '👑' : (idx + 1)}</div>
                        <div>
                          <strong>${UI.esc(tb.display_name)}</strong>
                          ${tb.city ? `<div class="small storefront-muted">${UI.esc(tb.city)}</div>` : ''}
                        </div>
                      </div>
                      <span class="storefront-chip">${tb.tickets_count} ${tb.tickets_count === 1 ? t('ticketSing') : t('ticketPlur')}</span>
                    </div>`).join('')}
                </div>
              </div>
            </section>` : ''}

          ${(prizes.length || gallery.length) ? `
            <section class="storefront-section ${raffle.show_top_buyers && topBuyers.length ? '' : 'storefront-section-alt'}">
              <div class="container py-5">
                <div class="text-center storefront-section-heading mx-auto">
                  <div class="storefront-kicker">${t('prizesKicker')}</div>
                  <h2 class="display-6 fw-bold mt-2">${t('prizesTitle')}</h2>
                </div>
                ${prizes.length ? `
                  <div class="row g-3 mt-3 justify-content-center">
                    ${prizes.map((pr, idx) => `
                      <div class="col-md-6 col-lg-4">
                        <article class="storefront-info-card h-100">
                          ${pr.image_url ? `<img src="${UI.esc(pr.image_url)}" alt="${UI.esc(pr.name)}" class="storefront-card-image" loading="lazy" />` : ''}
                          <div class="p-4">
                            <span class="storefront-chip">${idx === 0 ? t('mainPrize') : UI.esc(String(pr.prize_type || 'PREMIO').toUpperCase())}</span>
                            <h3 class="h4 mt-3">${UI.esc(pr.name)}</h3>
                            <p class="storefront-muted mb-0">${UI.esc(pr.description || '')}</p>
                          </div>
                        </article>
                      </div>`).join('')}
                  </div>` : ''}
                ${gallery.length ? `
                  <div id="storefrontPrizeCarousel" class="carousel slide storefront-prize-carousel mt-4" data-bs-ride="carousel" data-bs-interval="5000">
                    ${gallery.length > 1 ? `<div class="carousel-indicators">${gallery.map((_, i) => `<button type="button" data-bs-target="#storefrontPrizeCarousel" data-bs-slide-to="${i}" class="${i === 0 ? 'active' : ''}"></button>`).join('')}</div>` : ''}
                    <div class="carousel-inner">
                      ${gallery.map((g, i) => `
                        <div class="carousel-item ${i === 0 ? 'active' : ''}">
                          <img src="${UI.esc(g.image_url)}" class="d-block w-100 storefront-prize-carousel-image" alt="${UI.esc(g.alt_text || raffle.title)}" loading="${i === 0 ? 'eager' : 'lazy'}" />
                          <div class="carousel-caption storefront-prize-carousel-caption">
                            <span>${i === 0 ? t('mainPrize') : `#${i + 1}`}</span>
                            <h3>${UI.esc(g.caption || mainPrize.name)}</h3>
                          </div>
                        </div>`).join('')}
                    </div>
                    ${gallery.length > 1 ? `
                      <button class="carousel-control-prev" type="button" data-bs-target="#storefrontPrizeCarousel" data-bs-slide="prev"><span class="carousel-control-prev-icon"></span></button>
                      <button class="carousel-control-next" type="button" data-bs-target="#storefrontPrizeCarousel" data-bs-slide="next"><span class="carousel-control-next-icon"></span></button>` : ''}
                  </div>` : ''}
              </div>
            </section>` : ''}

          ${raffle.instantPrizes?.visible && raffle.instantPrizes.totalCount > 0 ? (() => {
            const ip = raffle.instantPrizes;
            const isPt = I18n.getLang(org) === 'pt';
            const rem = ip.remainingCount !== undefined ? ip.remainingCount : Math.max(0, ip.totalCount - ip.wonCount);
            const groups = {};
            instantItems.forEach((it, idx) => {
              const gKey = `${it.rewardName}__${it.rewardValue ?? ''}`;
              if (!groups[gKey]) groups[gKey] = { name: it.rewardName, value: it.rewardValue, items: [] };
              groups[gKey].items.push(Object.assign({}, it, { _idx: idx }));
            });
            const groupList = Object.values(groups);
            const hasAnyEvidence = instantItems.some((it) => it.won && (it.evidenceUrl || it.delivered));
            return `
            <section class="storefront-section instant-prize-public-section" id="premios-instantaneos">
              <div class="container py-5">
                <details class="instant-board-details" open>
                  <summary class="instant-board-summary">
                    <div class="d-flex align-items-center gap-3">
                      <span style="font-size:1.55rem">👑</span>
                      <div>
                        <div class="fw-bold">${t('instantKicker')}</div>
                        <div class="small" style="color:#fde047">
                          ${isPt ? `Restam ${rem} de ${ip.totalCount}` : `Quedan ${rem} de ${ip.totalCount}`}
                        </div>
                      </div>
                    </div>
                    <i class="bi bi-chevron-down instant-chevron"></i>
                  </summary>
                  <div class="instant-board-body">
                    ${groupList.length ? groupList.map((gr) => `
                      <div class="mb-4">
                        <div class="instant-tier-title">
                          ${isPt ? 'SE SAIR UM DESTES NÚMEROS VOCÊ GANHA' : 'SI TE SALE UNO DE ESTOS NÚMEROS GANAS'}:
                          ${UI.esc(formatRewardTitle(gr.name, gr.value, fmt))}
                        </div>
                        <div class="instant-chips-grid">
                          ${gr.items.map((it) => {
                            const clickable = it.won && (it.delivered || it.evidenceUrl);
                            return `
                              <div class="instant-chip ${it.won ? 'is-won' : ''} ${clickable ? 'has-evidence' : ''}" ${clickable ? `data-ev-idx="${it._idx}" title="Ver entrega"` : ''}>
                                <span class="instant-chip-num">${UI.esc(it.ticketDisplay)}</span>
                                <span class="instant-chip-tag">${it.won ? (isPt ? '👑 SAIU!' : '👑 ¡SALIÓ!') : (isPt ? 'DISPONÍVEL' : 'ACTIVO')}</span>
                                ${it.delivered ? `<span class="instant-chip-sub">✅ ${UI.esc(it.winnerName || (isPt ? 'Entregue' : 'Entregado'))}${it.evidenceUrl ? ' · Ver' : ''}</span>` : ''}
                              </div>`;
                          }).join('')}
                        </div>
                      </div>`).join('') : `
                      <div class="alert alert-warning small mb-0 text-center">
                        <i class="bi bi-shield-lock me-1"></i>
                        ${!ip.isRandomOnly
                          ? (isPt ? 'Números ocultos por segurança porque esta campanha permite escolha manual. Aparecem aqui assim que saírem.' : 'Los números pendientes permanecen ocultos por seguridad porque esta rifa permite elegir boletos. Aparecerán aquí apenas salgan.')
                          : (isPt ? 'Nenhum número premiado saiu ainda.' : 'Todavía no ha salido ningún número premiado.')}
                      </div>`}
                    <div class="instant-board-foot">
                      <strong>${isPt ? `Restam ${rem} de ${ip.totalCount}` : `Quedan ${rem} de ${ip.totalCount}`}</strong> ·
                      ${ip.isRandomOnly
                        ? (isPt ? 'sorteados aleatoriamente ao comprar' : 'se asignan al azar al comprar')
                        : (isPt ? 'verificados automaticamente ao aprovar o pagamento' : 'se validan automáticamente al aprobar el pago')}
                      ${hasAnyEvidence ? `<div class="mt-1 small" style="color:#fde047"><i class="bi bi-hand-index-thumb me-1"></i>${isPt ? 'Toque em um número entregue para ver a evidência.' : 'Toca cualquier número marcado con ✅ para ver el ganador y la evidencia.'}</div>` : ''}
                      ${ip.commitment ? `<div class="mt-2 small opacity-75"><i class="bi bi-shield-lock me-1"></i>SHA-256: <code>${UI.esc(ip.commitment.slice(0, 14))}…</code></div>` : ''}
                    </div>
                  </div>
                </details>
              </div>
            </section>`;
          })() : ''}

          <section id="como-funciona" class="storefront-section">
            <div class="container py-5">
              <div class="text-center storefront-section-heading mx-auto">
                <div class="storefront-kicker">${t('howKicker')}</div>
                <h2 class="display-6 fw-bold mt-2">${t('howTitle')}</h2>
              </div>
              <div class="row g-3 mt-3">
                ${[
                  ['1', t('step1Title'), t('step1Copy'), 'bi-ticket-perforated'],
                  ['2', t('step2Title'), t('step2Copy'), 'bi-wallet2'],
                  ['3', t('step3Title'), t('step3Copy'), 'bi-patch-check']
                ].map((s) => `
                  <div class="col-md-4">
                    <article class="storefront-step-card h-100">
                      <span class="storefront-step-number">${s[0]}</span><i class="bi ${s[3]}"></i>
                      <h3 class="h5 mt-3">${s[1]}</h3>
                      <p class="storefront-muted mb-0">${s[2]}</p>
                    </article>
                  </div>`).join('')}
              </div>
            </div>
          </section>

          <section class="storefront-section storefront-section-alt">
            <div class="container py-5">
              <div class="row g-4 align-items-center">
                <div class="col-lg-5">
                  <div class="storefront-kicker">${t('lookupKicker')}</div>
                  <h2 class="display-6 fw-bold mt-2">${t('lookupTitle')}</h2>
                  <p class="storefront-muted">${t('lookupCopy')}</p>
                </div>
                <div class="col-lg-7">
                  <form id="sf-lookup-form" class="storefront-lookup-card">
                    <div class="row g-3">
                      <div class="col-md-7"><label class="form-label">${t('emailLabel')}</label><input class="form-control" name="email" type="email" required /></div>
                      <div class="col-md-5"><label class="form-label">${t('last4Label')}</label><input class="form-control" name="documentLast4" maxlength="4" minlength="4" required /></div>
                      <div class="col-12"><button class="btn btn-brand-primary rounded-pill px-4" type="submit"><i class="bi bi-search me-1"></i>${t('lookupBtn')}</button></div>
                    </div>
                    <div id="sf-lookup-out" class="mt-3"></div>
                  </form>
                </div>
              </div>
            </div>
          </section>
          
          ${renderWorksSectionHtml(UI, org, works, fmt)}
          ${pp.contributions_enabled ? (() => {
            const isPt = I18n.getLang(org) === 'pt';
            const cItems = (contributions && Array.isArray(contributions.items)) ? contributions.items : [];
            const cCount = Number(contributions?.count || 0);
            const cTotal = Number(contributions?.totalAmount || 0);
            const showAmounts = pp.contributions_show_amounts !== false;
            const cTitle = pp.contributions_title || (isPt ? 'Apoio Direto e Mural de Mensagens' : 'Aporte Directo y Reseña Institucional');
            const cSub = pp.contributions_subtitle || (isPt ? 'Faça sua doação por transferência ou PayPal, anexe seu comprovante e deixe sua mensagem pública de apoio.' : 'Realiza tu donación mediante transferencia bancaria o PayPal, adjunta tu comprobante y deja tu reseña pública de apoyo.');
            const affLabel = pp.contributions_affiliation_label || (isPt ? 'Turma / Empresa (opcional)' : 'Promoción / Curso / Empresa (opcional)');
            return `
            <section id="aportes" class="storefront-section storefront-section-alt">
              <div class="container py-5">
                <div class="row g-4 align-items-start">
                  <div class="col-lg-5">
                    <div class="contrib-card p-4 p-lg-5">
                      <span class="storefront-kicker"><i class="bi bi-heart-fill me-1"></i>${isPt ? 'APOIADORES E EX-ALUNOS' : 'EXALUMNOS Y BENEFACTORES'}</span>
                      <h2 class="h3 fw-bold mt-2 mb-2">${UI.esc(cTitle)}</h2>
                      <p class="storefront-muted small mb-4">${UI.esc(cSub)}</p>

                      <div id="contribAlert" class="alert d-none small"></div>

                      <form id="contribForm" class="row g-3">
                        <div class="col-12">
                          <label class="form-label small">${isPt ? 'Nome e sobrenome' : 'Tu Nombre y Apellido'} *</label>
                          <input class="form-control" name="donorName" required minlength="2" placeholder="Ej. Promoción 2008 / Juan Pérez" />
                        </div>
                        <div class="col-md-7">
                          <label class="form-label small">${UI.esc(affLabel)}</label>
                          <input class="form-control" name="affiliation" placeholder="Ej. Promoción 2010" />
                        </div>
                        <div class="col-md-5">
                          <label class="form-label small">${isPt ? 'Valor' : 'Monto'} (${UI.esc(org.currency)}) *</label>
                          <input class="form-control" name="amount" type="number" step="0.01" min="1" required placeholder="25.00" />
                        </div>
                        <div class="col-md-6">
                          <label class="form-label small">${isPt ? 'Meio de pagamento' : 'Método de pago'}</label>
                          <select class="form-select" name="paymentMethodId" id="contribPmSel">
                            ${paymentMethods.length
                              ? paymentMethods.map((m) => `<option value="${UI.esc(m.method_id)}">${UI.esc(m.name)}</option>`).join('')
                              : '<option value="">Transferencia / Depósito</option>'}
                          </select>
                        </div>
                        <div class="col-md-6">
                          <label class="form-label small">${isPt ? 'N.º Comprovante / ID' : 'N.° Comprobante / ID'}</label>
                          <input class="form-control" name="paymentRef" placeholder="Ej. 482910" />
                        </div>
                        <div class="col-12" id="contribBankPreview"></div>
                        <div class="col-12">
                          <label class="form-label small">${isPt ? 'Anexar comprovante (opcional)' : 'Adjuntar comprobante de aporte (opcional/recomendado)'}</label>
                          <input class="form-control form-control-sm" id="contribProofFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
                        </div>
                        <div class="col-12">
                          <label class="form-label small">${isPt ? 'Sua mensagem ou homenagem' : 'Escribe tu reseña, recuerdo o mensaje de apoyo'} *</label>
                          <textarea class="form-control" name="message" rows="3" required minlength="3" maxlength="500" placeholder="Deja tu mensaje para la comunidad…"></textarea>
                        </div>
                        <div class="col-12">
                          <button id="btnSubmitContrib" class="btn btn-brand-primary rounded-pill w-100 py-2" type="submit">
                            <i class="bi bi-send-heart me-1"></i>${isPt ? 'Registrar apoio e enviar mensagem' : 'Registrar Aporte y Publicar Reseña'}
                          </button>
                          <div class="small storefront-muted text-center mt-2">
                            ${isPt ? 'Seu apoio será publicado no mural após validação da diretoria.' : 'Tu reseña se publicará en el muro apenas sea verificada por la directiva.'}
                          </div>
                        </div>
                      </form>
                    </div>
                  </div>

                  <div class="col-lg-7">
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                      <div>
                        <span class="storefront-kicker"><i class="bi bi-chat-quote-fill me-1"></i>${isPt ? 'MURAL OFICIAL' : 'RESEÑAS Y MENSAJES'}</span>
                        <h2 class="h3 fw-bold mt-1 mb-0">${isPt ? 'Mensagens de Nossos Apoiadores' : 'Mensajes de Nuestros Aportantes'}</h2>
                      </div>
                      <div class="d-flex flex-wrap gap-2">
                        <span class="storefront-chip">${cCount} ${cCount === 1 ? 'aporte' : 'aportes'}</span>
                        ${showAmounts && cTotal > 0 ? `<span class="contrib-amount-pill">${isPt ? 'Total' : 'Recaudado'}: ${fmt(cTotal)}</span>` : ''}
                      </div>
                    </div>

                    ${cItems.length ? `
                      <div class="contrib-wall-list">
                        ${cItems.map((it) => `
                          <article class="contrib-review-item">
                            <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                              <div>
                                <strong class="d-block">${UI.esc(it.donor_name)}</strong>
                                <div class="small storefront-muted">
                                  ${[it.affiliation, it.payment_method_name ? `Vía ${it.payment_method_name}` : ''].filter(Boolean).map((x) => UI.esc(x)).join(' · ')}
                                </div>
                              </div>
                              ${showAmounts && it.amount > 0 ? `<span class="contrib-amount-pill">Aporte ${fmt(it.amount)}</span>` : ''}
                            </div>
                            <p class="contrib-quote">“${UI.esc(it.message)}”</p>
                          </article>`).join('')}
                      </div>` : `
                      <div class="storefront-empty text-center p-5">
                        <i class="bi bi-chat-heart fs-1 mb-2 d-block" style="color:var(--brand-primary)"></i>
                        <p class="storefront-muted mb-0">${isPt ? 'Seja o primeiro a deixar um apoio e mensagem para a instituição.' : 'Sé el primero en registrar un aporte y dejar tu mensaje de apoyo.'}</p>
                      </div>`}
                  </div>
                </div>
              </div>
            </section>`;
          })() : ''}

          <section class="storefront-section">
            <div class="container py-5">
              <div class="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
                <div><div class="storefront-kicker">${t('recentWinnersKicker')}</div><h2 class="display-6 fw-bold mt-2 mb-0">${t('recentWinnersTitle')}</h2></div>
                <a class="btn btn-brand-outline rounded-pill px-4" href="${base}/historial" data-link>${t('fullHistory')}</a>
              </div>
              ${recentWinners.length ? `
                <div class="row g-3">
                  ${recentWinners.map((w) => `
                    <div class="col-md-6 col-lg-4">
                      <article class="storefront-winner-card h-100">
                        ${w.prize_image_url ? `<img src="${UI.esc(w.prize_image_url)}" alt="${UI.esc(w.prize_name)}" class="storefront-card-image" />` : ''}
                        <div class="p-4">
                          <div class="storefront-kicker">${UI.esc(org.event_label || 'Actividad')} #${w.event_number}</div>
                          <h3 class="h5 mt-2">${UI.esc(w.prize_name)}</h3>
                          <p class="mb-1"><strong>${UI.esc(w.public_name)}</strong></p>
                          <p class="storefront-muted small">#${UI.esc(w.ticket_number)} · ${UI.esc([w.city, w.province].filter(Boolean).join(', ') || w.raffle_title)}</p>
                          ${w.evidence_url ? `<a class="btn btn-sm btn-brand-primary rounded-pill mt-2" href="${UI.esc(w.evidence_url)}" target="_blank" rel="noopener"><i class="bi bi-play-circle me-1"></i>Ver entrega</a>` : ''}
                        </div>
                      </article>
                    </div>`).join('')}
                </div>` : `<div class="storefront-empty text-center p-4"><p class="storefront-muted mb-0">${t('noWinnersYet')}</p></div>`}
            </div>
          </section>

          ${salesOpen ? `
            <div class="mobile-sticky-cta d-lg-none">
              <div>
                <div class="small opacity-75">${minTickets > 1 ? `${t('minBuyLabel')}: ${minTickets}` : UI.esc(raffle.title).slice(0, 22)}</div>
                <strong>${fmt(raffle.ticket_price)} / ${t('ticketSing').toLowerCase()}</strong>
              </div>
              <a class="btn btn-brand-primary rounded-pill px-4" href="#paquetes"><i class="bi bi-ticket-perforated me-1"></i>${t('buyTickets')}</a>
            </div>` : ''}
        </main>`;

      document.querySelectorAll('.instant-chip.has-evidence').forEach((chip) => {
        chip.onclick = () => {
          const it = instantItems[Number(chip.dataset.evIdx)];
          if (!it) return;
          const vid = it.evidenceUrl && it.evidenceType !== 'image' ? I18n.getEmbeddableVideo(it.evidenceUrl) : null;
          let mediaHtml = '';
          if (it.evidenceUrl && it.evidenceType === 'image') {
            mediaHtml = `<img src="${UI.esc(it.evidenceUrl)}" alt="Evidencia de entrega" class="img-fluid rounded-4 w-100 mt-3" />`;
          } else if (vid && vid.embeddable) {
            mediaHtml = `<div class="ratio ratio-16x9 bg-black rounded-4 overflow-hidden mt-3"><iframe src="${UI.esc(vid.embedUrl)}" allowfullscreen></iframe></div>`;
          } else if (it.evidenceUrl) {
            mediaHtml = `<a class="btn btn-success rounded-pill mt-3" href="${UI.esc(it.evidenceUrl)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>Abrir video / evidencia</a>`;
          }
          UI.openModal(
            `👑 Premio instantáneo #${it.ticketDisplay}`,
            `<div class="text-center">
              <span class="badge text-bg-success rounded-pill px-3 py-2 mb-2"><i class="bi bi-patch-check-fill me-1"></i>Premio entregado</span>
              <h4 class="fw-bold mb-1">${UI.esc(formatRewardTitle(it.rewardName, it.rewardValue, fmt))}</h4>
              ${it.winnerName ? `<p class="mb-1">Ganador: <strong>${UI.esc(it.winnerName)}</strong></p>` : ''}
              ${it.deliveredAt ? `<div class="small text-secondary">${new Date(it.deliveredAt).toLocaleString()}</div>` : ''}
              ${mediaHtml}
            </div>`
          );
        };
      });

      if (hasCountdown) {
        const tick = () => {
          const diff = Math.max(0, Math.floor((drawMs - Date.now()) / 1000));
          const d = Math.floor(diff / 86400);
          const h = Math.floor((diff % 86400) / 3600);
          const m = Math.floor((diff % 3600) / 60);
          const s = diff % 60;
          const elD = document.getElementById('cdD');
          if (!elD) return;
          elD.textContent = String(d).padStart(2, '0');
          document.getElementById('cdH').textContent = String(h).padStart(2, '0');
          document.getElementById('cdM').textContent = String(m).padStart(2, '0');
          document.getElementById('cdS').textContent = String(s).padStart(2, '0');
        };
        tick();
        UI.setTimer(tick, 1000);
      }

      if (tutorial?.embeddable) {
        const btnTut = document.getElementById('btn-open-tutorial');
        if (btnTut) {
          btnTut.onclick = () => UI.openModal(org.tutorial.title, `<div class="ratio ratio-16x9 bg-black rounded-3 overflow-hidden"><iframe src="${UI.esc(tutorial.embedUrl)}" allowfullscreen></iframe></div>`);
        }
      }

      if (salesOpen && document.getElementById('sf-custom-qty')) {
        const $qty = document.getElementById('sf-custom-qty');
        const $tot = document.getElementById('sf-custom-total');
        const syncCustom = (val) => {
          const n = Math.max(minTickets, Math.min(maxCustom, Number(val || minTickets)));
          $qty.value = n;
          $tot.textContent = fmt(n * Number(raffle.ticket_price));
        };
        document.getElementById('sf-qty-minus').onclick = () => syncCustom(Number($qty.value) - 1);
        document.getElementById('sf-qty-plus').onclick = () => syncCustom(Number($qty.value) + 1);
        $qty.oninput = () => syncCustom($qty.value);
        document.getElementById('sf-custom-go').onclick = () => {
          UI.navigate(`${checkoutBase}?quantity=${encodeURIComponent($qty.value)}${raffleParam}`);
        };
      }

      if (pp.onepage_checkout_enabled && salesOpen) {
        bindOnePageCheckout(UI, org, raffle, packages, minTickets, remaining, base, fmt, t);
      }
      if (pp.works_enabled) {
        bindWorksSection(UI, works, fmt);
      }

      document.getElementById('sf-lookup-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const $out = document.getElementById('sf-lookup-out');
        $out.innerHTML = '<div class="small storefront-muted">Buscando…</div>';
        try {
          const res = await RifaApi.call('public.lookup', {
            orgSlug: org.slug, email: fd.get('email'), documentLast4: fd.get('documentLast4')
          }, { skipAuth: true });
          if (!res.orders.length) { $out.innerHTML = '<div class="alert alert-secondary mb-0">Sin boletos confirmados con esos datos.</div>'; return; }
          $out.innerHTML = res.orders.map((o, i) => {
            const winSet = new Set((o.instantWins || []).map((w) => normTk(w.ticketDisplay)));
            return `
              <div class="p-3 rounded-3 border mt-2">
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div><strong>${UI.esc(o.raffle_title)}</strong> · <span class="small storefront-muted">${UI.esc(o.order_code)}</span></div>
                  <button class="btn btn-sm btn-brand-outline rounded-pill btn-dl-ticket" data-ord-idx="${i}" type="button"><i class="bi bi-download me-1"></i>${t('downloadTicket')}</button>
                </div>
                <div class="d-flex flex-wrap gap-2 mt-2">${o.tickets.map((tk) => {
                  const isWin = winSet.has(normTk(tk));
                  return `<span class="ticket-number-chip ${isWin ? 'ticket-chip-winner' : ''}">${isWin ? '👑 ' : ''}${UI.esc(tk)}</span>`;
                }).join('')}</div>
                ${renderInstantWinBanner(UI, org, raffle, o.order_code, o.instantWins, fmt)}
              </div>`;
          }).join('');
          bindTicketDownloadButtons($out, res.orders, org);
        } catch (err) {
          $out.innerHTML = `<div class="alert alert-danger mb-0">${UI.esc(err.message)}</div>`;
        }
      };
      const contribForm = document.getElementById('contribForm');
      if (contribForm) {
        const $pmSel = document.getElementById('contribPmSel');
        const $pmBox = document.getElementById('contribBankPreview');
        const paintContribBank = () => {
          const pm = paymentMethods.find((m) => m.method_id === $pmSel?.value) || paymentMethods[0];
          if (!pm || !$pmBox) { if ($pmBox) $pmBox.innerHTML = ''; return; }
          const parts = [
            pm.bank_name ? `<strong>${UI.esc(pm.bank_name)}</strong>` : '',
            pm.account_type ? UI.esc(pm.account_type) : '',
            pm.account_number ? `Cuenta: <code>${UI.esc(pm.account_number)}</code> <button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_number)}">Copiar</button>` : '',
            pm.holder_name ? `Titular: ${UI.esc(pm.holder_name)}` : '',
            pm.holder_id ? `C.I./RUC: <code>${UI.esc(pm.holder_id)}</code> <button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.holder_id)}">Copiar C.I.</button>` : '',
            pm.account_email ? `Correo: <code>${UI.esc(pm.account_email)}</code> <button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_email)}">Copiar</button>` : ''
          ].filter(Boolean);
          $pmBox.innerHTML = parts.length || pm.payment_url ? `
            <div class="contrib-bank-mini">
              <div class="vstack gap-1">${parts.map((x) => `<div>${x}</div>`).join('')}</div>
              ${pm.payment_url ? `<a class="btn btn-sm btn-brand-outline rounded-pill mt-2" href="${UI.esc(pm.payment_url)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>Abrir enlace de pago</a>` : ''}
            </div>` : '';
          $pmBox.querySelectorAll('[data-copy]').forEach((b) => {
            b.onclick = () => UI.copyText(b.dataset.copy, t('copied'));
          });
        };
        if ($pmSel) $pmSel.onchange = paintContribBank;
        paintContribBank();

        contribForm.onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnSubmitContrib');
          const alertEl = document.getElementById('contribAlert');
          alertEl.className = 'alert d-none small';
          btn.disabled = true;
          btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${t('processing')}`;
          try {
            const fd = new FormData(contribForm);
            const selPm = paymentMethods.find((m) => m.method_id === fd.get('paymentMethodId'));
            let proofObj = null;
            const pFile = document.getElementById('contribProofFile').files[0];
            if (pFile) {
              const enc = await RifaApi.fileToOptimizedBase64(pFile);
              proofObj = { fileBase64: enc.fileBase64, mimeType: enc.mimeType };
            }
            await RifaApi.call('public.contribution.create', {
              orgSlug: org.slug,
              donorName: fd.get('donorName'),
              affiliation: fd.get('affiliation') || '',
              amount: Number(fd.get('amount')),
              paymentMethodName: selPm ? selPm.name : '',
              paymentRef: fd.get('paymentRef') || '',
              message: fd.get('message'),
              proof: proofObj
            }, { skipAuth: true });
            contribForm.reset();
            paintContribBank();
            alertEl.textContent = '¡Gracias por tu aporte! Fue recibido correctamente y aparecerá en el muro apenas sea validado por la directiva.';
            alertEl.className = 'alert alert-success small';
            UI.toast('Aporte enviado para validación.');
          } catch (err) {
            alertEl.textContent = err.message;
            alertEl.className = 'alert alert-danger small';
          } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-send-heart me-1"></i>Registrar Aporte y Publicar Reseña';
          }
        };
      }
    } catch (err) {
      UI.applyPlatformShell();
      UI.renderHeader({ mode: 'platform' });
      UI.$app.innerHTML = `<main class="simple-page py-5"><div class="container"><div class="panel-card p-5 text-center"><h2>No disponible</h2><p class="text-secondary">${UI.esc(err.message)}</p></div></div></main>`;
    }
  }

  /* ==================== 4. CHECKOUT WHITE-LABEL ÁGIL (V3.8) ==================== */

  async function renderCheckout(UI, ctx) {
    try {
      const qs = new URLSearchParams(window.location.search);
      const reqRaffleUid = qs.get('raffle') || '';
      const data = await getBootFast(UI, ctx, reqRaffleUid);

      const { organization: org, raffle, paymentMethods } = data;
      RifaApi.registerOrgShard(org.slug, org.api_shard_url);
      const { base, home } = publicNav(UI, org, ctx.customDomainMode);
      renderWaFloat(org, raffle);

      const minTickets = Math.max(1, Number(raffle?.min_tickets || 1));
      const remaining = Math.max(0, Number(raffle?.remainingTargetCapacity || 0));
      if (!raffle || raffle.status !== 'active' || remaining < minTickets) {
        UI.toast('Esta actividad no acepta nuevas compras.', true);
        return UI.navigate(home);
      }

      const t = (k) => I18n.t(org, k);
      const fmt = (v) => I18n.formatMoney(v, org.currency, org.country_code);
      const country = I18n.getCountry(org.country_code);
      const isPt = I18n.getLang(org) === 'pt';
      const maxQty = Math.max(minTickets, Math.min(1000, remaining));
      const availPkgs = (raffle.packages || []).filter((p) => Number(p.quantity) >= minTickets && Number(p.quantity) <= maxQty);

      const reqPkgId = qs.get('packageId') || '';
      const initPkg = availPkgs.find((p) => p.package_id === reqPkgId) || null;
      const initQty = initPkg
        ? Number(initPkg.quantity)
        : Math.max(minTickets, Math.min(maxQty, Number(qs.get('quantity') || minTickets)));

      const mode = raffle.assignment_mode || 'random_unique';
      const allowManual = mode !== 'random_unique';
      const requireManual = mode === 'selectable_unique';

      const state = {
        quantity: initQty,
        packageId: initPkg ? initPkg.package_id : (availPkgs.find((p) => Number(p.quantity) === initQty)?.package_id || null),
        allocation: requireManual ? 'manual' : 'automatic',
        holdToken: sessionStorage.getItem(`hold_${raffle.raffle_uid}`) || '',
        selectedNumbers: [],
        holdExpiresAt: null,
        gridFrom: Number(raffle.start_number || 0),
        gridLimit: 100
      };

      const getPricing = () => {
        const matched = state.packageId
          ? availPkgs.find((p) => p.package_id === state.packageId && Number(p.quantity) === state.quantity)
          : availPkgs.find((p) => Number(p.quantity) === state.quantity);
        const subtotal = matched ? Number(matched.price) : state.quantity * Number(raffle.ticket_price);
        const label = matched ? matched.name : `${state.quantity} ${state.quantity === 1 ? t('ticketSing') : t('ticketPlur')}`;
        return { packageId: matched ? matched.package_id : null, subtotal, label };
      };

      const renderSelectedBankHtml = (pm) => {
        if (!pm) return '';
        const isPaypal = /paypal/i.test(`${pm.name || ''} ${pm.bank_name || ''} ${pm.payment_url || ''}`);
        return `
          <div class="bank-details mt-3">
            ${pm.bank_name ? `<div><span>Banco / Entidad</span><strong>${UI.esc(pm.bank_name)}</strong></div>` : ''}
            ${pm.account_type ? `<div><span>Tipo</span><strong>${UI.esc(pm.account_type)}</strong></div>` : ''}
            ${pm.account_number ? `<div><span>Cuenta / Llave</span><strong>${UI.esc(pm.account_number)}<button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_number)}"><i class="bi bi-copy me-1"></i>Copiar</button></strong></div>` : ''}
            ${pm.holder_name ? `<div><span>Titular</span><strong>${UI.esc(pm.holder_name)}</strong></div>` : ''}
            ${pm.holder_id ? `<div><span>C.I. / RUC / ID</span><strong>${UI.esc(pm.holder_id)}<button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.holder_id)}"><i class="bi bi-copy me-1"></i>Copiar C.I.</button></strong></div>` : ''}
            ${pm.account_email ? `<div><span>Correo${isPaypal ? ' PayPal' : ''}</span><strong>${UI.esc(pm.account_email)}<button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_email)}"><i class="bi bi-copy me-1"></i>Copiar</button></strong></div>` : ''}
          </div>
          ${pm.payment_url ? `<a class="btn btn-brand-primary rounded-pill px-4 mt-3" href="${UI.esc(pm.payment_url)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>${isPaypal ? 'Abrir PayPal' : (isPt ? 'Abrir link de pagamento' : 'Abrir enlace de pago')}</a>` : ''}
          ${pm.qr_url ? `<div class="text-center mt-3"><img src="${UI.esc(pm.qr_url)}" alt="QR de pago" class="img-fluid rounded-4" style="max-width:190px" /></div>` : ''}`;
      };

      const initPrice = getPricing();

      UI.$app.innerHTML = `
        <main class="checkout-page py-4 py-lg-5">
          <div class="container">
            <div class="mb-4">
              <a href="${home}?raffle=${encodeURIComponent(raffle.raffle_uid)}#paquetes" data-link class="back-link"><i class="bi bi-arrow-left"></i> ${t('backToPackages')}</a>
              <h1 class="display-6 fw-bold mt-2 mb-1">${t('checkoutTitle')}</h1>
              <p class="text-secondary mb-3">${t('checkoutSub')}</p>
              <div class="ck-steps-bar">
                <a class="ck-step-pill" href="#ck-step-1"><span class="ck-step-num">1</span><span>${isPt ? 'Bilhetes' : 'Boletos'}</span></a>
                <a class="ck-step-pill" href="#ck-step-2"><span class="ck-step-num">2</span><span>${isPt ? 'Seus dados' : 'Tus datos'}</span></a>
                <a class="ck-step-pill" href="#ck-step-3"><span class="ck-step-num">3</span><span>${isPt ? 'Pagamento' : 'Pago'}</span></a>
              </div>
            </div>

            <div id="checkoutAlert" class="alert alert-danger d-none"></div>

            <form id="checkoutForm">
              <div class="row g-4 align-items-start">
                <div class="col-lg-7">
                  <section id="ck-step-1" class="panel-card p-4 p-lg-5 mb-4">
                    <div class="d-flex align-items-center gap-3 mb-3">
                      <div class="section-icon"><i class="bi bi-ticket-perforated"></i></div>
                      <div>
                        <span class="eyebrow">${isPt ? 'Passo 1' : 'Paso 1'} · ${UI.esc(raffle.title)}</span>
                        <h2 class="h4 mb-0">${isPt ? 'Escolha seus bilhetes' : 'Elige tus boletos'}</h2>
                      </div>
                    </div>

                    ${availPkgs.length ? `
                      <div class="ck-pkg-grid mb-3" id="ckPkgGrid">
                        ${availPkgs.map((p) => `
                          <button type="button" class="ck-pkg-pill ${p.package_id === initPrice.packageId ? 'is-active' : ''}" data-pkg-id="${UI.esc(p.package_id)}" data-pkg-qty="${Number(p.quantity)}">
                            <strong>×${Number(p.quantity)} ${Number(p.quantity) === 1 ? t('ticketSing') : t('ticketPlur')}</strong>
                            <small>${fmt(p.price)}</small>
                          </button>`).join('')}
                      </div>` : ''}

                    <div class="ck-qty-bar">
                      <div>
                        <div class="small text-secondary mb-2">${isPt ? 'Quantidade de bilhetes' : 'Cantidad de boletos'} (mín. ${minTickets} · máx. ${maxQty})</div>
                        <div class="ck-qty-stepper">
                          <button type="button" id="ckQtyMinus" aria-label="Restar">−</button>
                          <input type="number" class="form-control" id="ckQtyInput" min="${minTickets}" max="${maxQty}" value="${state.quantity}" />
                          <button type="button" id="ckQtyPlus" aria-label="Sumar">+</button>
                        </div>
                      </div>
                      <div class="text-md-end">
                        <div class="small text-secondary" id="ckQtyFormula">${state.quantity} × ${fmt(raffle.ticket_price)}</div>
                        <div class="fs-3 fw-bold" style="color:var(--brand-primary)" id="ckQtySubtotal">${fmt(initPrice.subtotal)}</div>
                      </div>
                    </div>

                    ${allowManual ? `
                      <div class="border-top border-secondary-subtle mt-4 pt-4">
                        <div class="small fw-bold mb-2">${t('yourNumbers')}</div>
                        ${mode === 'mixed_unique' ? `
                          <div class="ticket-allocation-choice mb-3">
                            <label class="ticket-allocation-option"><input type="radio" name="allocationChoice" value="automatic" checked /><span><i class="bi bi-shuffle me-1"></i>${t('autoMode')}</span></label>
                            <label class="ticket-allocation-option"><input type="radio" name="allocationChoice" value="manual" /><span><i class="bi bi-hand-index-thumb me-1"></i>${t('manualMode')}</span></label>
                          </div>` : ''}
                        <div id="manualTicketBox" class="${mode === 'mixed_unique' ? 'd-none' : ''}">
                          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                            <div><strong id="tkCount">0</strong> / <strong id="tkMaxCount">${state.quantity}</strong></div>
                            <div class="small text-secondary"><i class="bi bi-hourglass-split me-1"></i><span id="tkCountdown">—</span></div>
                          </div>
                          <div class="ticket-selection-actions mb-3">
                            <button class="btn btn-sm btn-outline-success rounded-pill" type="button" id="btnRandomFill"><i class="bi bi-shuffle me-1"></i>${t('randomFill')}</button>
                            <button class="btn btn-sm btn-outline-secondary rounded-pill" type="button" id="btnClearHolds"><i class="bi bi-x-circle me-1"></i>${t('clearSel')}</button>
                          </div>
                          <div class="ticket-selector-toolbar mb-3">
                            <button class="btn btn-sm btn-outline-secondary rounded-pill" type="button" id="tkPrev"><i class="bi bi-chevron-left"></i> ${t('prev')}</button>
                            <div class="input-group ticket-search-group">
                              <input class="form-control" id="tkJump" inputmode="numeric" placeholder="${t('searchNum')}" />
                              <button class="btn btn-outline-secondary" type="button" id="tkJumpBtn">${t('go')}</button>
                            </div>
                            <button class="btn btn-sm btn-outline-secondary rounded-pill" type="button" id="tkNext">${t('next')} <i class="bi bi-chevron-right"></i></button>
                          </div>
                          <div id="tkGrid" class="ticket-selection-grid"></div>
                          <div id="tkPills" class="ticket-selection-summary mt-3"></div>
                        </div>
                      </div>` : ''}
                  </section>

                  <section id="ck-step-2" class="panel-card p-4 p-lg-5 mb-4">
                    <div class="d-flex align-items-center gap-3 mb-4">
                      <div class="section-icon"><i class="bi bi-person-vcard"></i></div>
                      <div>
                        <span class="eyebrow">${isPt ? 'Passo 2' : 'Paso 2'}</span>
                        <h2 class="h4 mb-0">${t('buyerData')}</h2>
                      </div>
                    </div>
                    <div class="row g-3">
                      <div class="col-md-6"><label class="form-label">${t('firstName')} *</label><input class="form-control form-control-lg" name="firstName" required minlength="2" /></div>
                      <div class="col-md-6"><label class="form-label">${t('lastName')} *</label><input class="form-control form-control-lg" name="lastName" required minlength="2" /></div>
                      <div class="col-md-6"><label class="form-label">${UI.esc(country.docLabel)} *</label><input class="form-control form-control-lg" name="idNumber" placeholder="${UI.esc(country.docPlaceholder)}" required /></div>
                      <div class="col-md-6"><label class="form-label">${t('whatsapp')} (${UI.esc(org.phone_prefix || country.phonePrefix)}) *</label><input class="form-control form-control-lg" name="phone" placeholder="${UI.esc(org.phone_prefix || country.phonePrefix)}..." required /></div>
                      <div class="col-12"><label class="form-label">${t('emailLabel')} *</label><input class="form-control form-control-lg" name="email" type="email" required /></div>
                      <div class="col-md-6"><label class="form-label">${UI.esc(country.regionLabel)} *</label><input class="form-control form-control-lg" name="province" required /></div>
                      <div class="col-md-6"><label class="form-label">${UI.esc(country.cityLabel)} *</label><input class="form-control form-control-lg" name="city" required /></div>
                      <div class="col-12">
                        <details>
                          <summary class="small text-secondary" style="cursor:pointer">+ ${t('address')} (${isPt ? 'opcional' : 'opcional'})</summary>
                          <input class="form-control mt-2" name="address" placeholder="${t('address')}" />
                        </details>
                      </div>
                    </div>
                  </section>

                  <section id="ck-step-3" class="panel-card p-4 p-lg-5">
                    <div class="d-flex align-items-center gap-3 mb-4">
                      <div class="section-icon"><i class="bi bi-wallet2"></i></div>
                      <div>
                        <span class="eyebrow">${isPt ? 'Passo 3' : 'Paso 3'}</span>
                        <h2 class="h4 mb-0">${t('paymentMethod')}</h2>
                      </div>
                    </div>
                    <div class="vstack gap-2" id="pmOptions">
                      ${paymentMethods.map((pm, idx) => `
                        <label class="payment-option ${idx === 0 ? 'selected' : ''}" data-pm-card="${UI.esc(pm.method_id)}">
                          <input type="radio" name="paymentMethodId" value="${UI.esc(pm.method_id)}" ${idx === 0 ? 'checked' : ''} />
                          <span class="payment-radio"></span>
                          <span class="payment-method-logo-placeholder"><i class="bi bi-${pm.type === 'wallet_qr' ? 'qr-code' : (pm.type === 'payment_link' ? 'link-45deg' : 'bank')}"></i></span>
                          <span class="flex-grow-1">
                            <strong>${UI.esc(pm.name)}</strong>
                            ${pm.description ? `<small>${UI.esc(pm.description)}</small>` : ''}
                            ${pm.bank_name ? `<small>${UI.esc(pm.bank_name)} ${pm.account_type ? '· ' + UI.esc(pm.account_type) : ''}</small>` : ''}
                          </span>
                          <i class="bi bi-check-circle-fill"></i>
                        </label>`).join('')}
                    </div>

                    <div id="instantBankBox">${renderSelectedBankHtml(paymentMethods[0])}</div>

                    <div class="ck-proof-dropzone mt-4">
                      <h3 class="h6 fw-bold mb-1"><i class="bi bi-cloud-arrow-up me-1"></i>${t('instantProofTitle')}</h3>
                      <p class="small text-secondary mb-3">${t('instantProofHint')}</p>
                      <div class="row g-3">
                        <div class="col-md-6">
                          <label class="form-label small">${t('uploadRef')} / ID PayPal</label>
                          <input class="form-control" name="proofReference" placeholder="Ej. 482910" />
                        </div>
                        <div class="col-md-6">
                          <label class="form-label small">${t('uploadFile')}</label>
                          <input class="form-control" id="instantProofFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
                        </div>
                      </div>
                      <div id="instantProofName" class="small mt-2 fw-semibold" style="color:var(--brand-primary)"></div>
                    </div>
                  </section>
                </div>

                <div class="col-lg-5">
                  <aside class="panel-card order-summary p-4 p-lg-5 sticky-lg-top">
                    <h2 class="h3 mb-4">${t('yourOrder')}</h2>
                    <div class="summary-prize">
                      <i class="bi bi-gift-fill"></i>
                      <div><small>${UI.esc(org.name)}</small><strong>${UI.esc(raffle.title)}</strong></div>
                    </div>
                    <div class="summary-row mt-4"><span>${t('pkgLabel')}</span><strong id="ckSumPkg">${UI.esc(initPrice.label)}</strong></div>
                    <div class="summary-row"><span>${t('qtyLabel')}</span><strong id="ckSumQty">${state.quantity}</strong></div>
                    <div class="summary-row total"><span>${t('totalLabel')}</span><strong id="ckSumTotal">${fmt(initPrice.subtotal)}</strong></div>
                    <div class="bank-preview mt-4" id="pmPreview">
                      <small>${t('paymentMethod')}</small>
                      <strong id="pmPrevName">${UI.esc(paymentMethods[0]?.name || '—')}</strong>
                      <span id="pmPrevDetail">${UI.esc(paymentMethods[0]?.bank_name || paymentMethods[0]?.description || '')}</span>
                    </div>
                    <div class="form-check mt-4">
                      <input class="form-check-input" type="checkbox" id="acceptTerms" required />
                      <label class="form-check-label small" for="acceptTerms">
                        ${t('termsText')}
                        <a href="${base}/terminos" target="_blank" rel="noopener">Términos y Condiciones</a> ·
                        <a href="${base}/privacidad" target="_blank" rel="noopener">Política de Privacidad</a>
                      </label>
                    </div>
                    <button id="btnSubmitOrder" class="btn btn-success btn-lg w-100 rounded-pill mt-4" type="submit">
                      <i class="bi bi-lock-fill me-1"></i> ${t('ctaReserve')}
                    </button>
                    <div class="secure-note mt-3">
                      <i class="bi bi-shield-lock-fill"></i>
                      <span>${isPt ? 'O comprovante é armazenado de forma privada e só pode ser visto pelo organizador.' : 'El comprobante se almacena de forma privada y solo puede verlo el organizador.'}</span>
                    </div>
                  </aside>
                </div>
              </div>
            </form>
          </div>
        </main>`;

      const syncQtyUI = (nextVal, explicitPkgId = null) => {
        const clamped = Math.max(minTickets, Math.min(maxQty, Math.floor(Number(nextVal) || minTickets)));
        state.quantity = clamped;
        state.packageId = explicitPkgId || (availPkgs.find((p) => Number(p.quantity) === clamped)?.package_id || null);
        const pr = getPricing();
        document.getElementById('ckQtyInput').value = clamped;
        document.getElementById('ckQtyFormula').textContent = `${clamped} × ${fmt(raffle.ticket_price)}`;
        document.getElementById('ckQtySubtotal').textContent = fmt(pr.subtotal);
        document.getElementById('ckSumPkg').textContent = pr.label;
        document.getElementById('ckSumQty').textContent = String(clamped);
        document.getElementById('ckSumTotal').textContent = fmt(pr.subtotal);
        const $tkMax = document.getElementById('tkMaxCount');
        if ($tkMax) $tkMax.textContent = String(clamped);
        document.querySelectorAll('#ckPkgGrid .ck-pkg-pill').forEach((b) => {
          b.classList.toggle('is-active', Boolean(pr.packageId && b.dataset.pkgId === pr.packageId));
        });
      };

      document.getElementById('ckQtyMinus').onclick = () => syncQtyUI(state.quantity - 1);
      document.getElementById('ckQtyPlus').onclick = () => syncQtyUI(state.quantity + 1);
      document.getElementById('ckQtyInput').oninput = (e) => syncQtyUI(e.target.value);
      document.querySelectorAll('#ckPkgGrid .ck-pkg-pill').forEach((btn) => {
        btn.onclick = () => syncQtyUI(Number(btn.dataset.pkgQty), btn.dataset.pkgId);
      });

      const $bankBox = document.getElementById('instantBankBox');
      $bankBox.onclick = (e) => {
        const btn = e.target.closest('[data-copy]');
        if (btn) UI.copyText(btn.dataset.copy, t('copied'));
      };

      document.getElementById('instantProofFile').onchange = (e) => {
        const f = e.target.files[0];
        document.getElementById('instantProofName').textContent = f ? `✓ Comprobante listo: ${f.name}` : '';
      };

      document.querySelectorAll('#pmOptions .payment-option').forEach((label) => {
        label.onclick = () => {
          document.querySelectorAll('#pmOptions .payment-option').forEach((l) => l.classList.remove('selected'));
          label.classList.add('selected');
          const pm = paymentMethods.find((m) => m.method_id === label.dataset.pmCard);
          if (pm) {
            document.getElementById('pmPrevName').textContent = pm.name;
            document.getElementById('pmPrevDetail').textContent = pm.bank_name || pm.description || '';
            $bankBox.innerHTML = renderSelectedBankHtml(pm);
          }
        };
      });

      if (allowManual) {
        const $grid = document.getElementById('tkGrid');
        const $pills = document.getElementById('tkPills');
        const $count = document.getElementById('tkCount');
        const $cd = document.getElementById('tkCountdown');

        const paintPills = () => {
          $count.textContent = String(state.selectedNumbers.length);
          $pills.innerHTML = state.selectedNumbers.map((n) => `<span class="ticket-selection-chip">${String(n).padStart(raffle.number_width, '0')}</span>`).join('');
        };

        const runCountdown = () => {
          UI.clearTimers();
          if (!state.holdExpiresAt || !state.selectedNumbers.length) { $cd.textContent = '—'; return; }
          UI.setTimer(() => {
            const sec = Math.max(0, Math.floor((new Date(state.holdExpiresAt).getTime() - Date.now()) / 1000));
            if (sec <= 0) {
              UI.clearTimers();
              state.selectedNumbers = [];
              state.holdExpiresAt = null;
              paintPills();
              $cd.textContent = 'Expirado';
              loadGrid();
            } else {
              $cd.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
            }
          }, 1000);
        };

        const loadGrid = async () => {
          $grid.innerHTML = '<div class="small text-secondary">Cargando…</div>';
          const av = await RifaApi.call('public.tickets', {
            orgSlug: org.slug, raffleUid: raffle.raffle_uid, from: state.gridFrom, limit: state.gridLimit, holdToken: state.holdToken || undefined
          }, { skipAuth: true });
          state.selectedNumbers = av.myHeldNumbers || [];
          state.holdExpiresAt = av.myHoldExpiresAt || null;
          paintPills();
          runCountdown();
          document.getElementById('tkPrev').disabled = state.gridFrom <= av.start;
          document.getElementById('tkNext').disabled = !av.hasMore;

          $grid.innerHTML = av.items.map((it) => {
            const cls = it.s === 'mine' ? 'selected' : (it.s === '0' ? '' : (it.s === '1' ? 'held' : 'unavailable'));
            const dis = it.s !== '0' && it.s !== 'mine' ? 'disabled' : '';
            return `<button type="button" class="ticket-select-button ${cls}" data-num="${it.n}" ${dis}>${UI.esc(it.d)}</button>`;
          }).join('');

          $grid.querySelectorAll('.ticket-select-button:not(:disabled)').forEach((btn) => {
            btn.onclick = async () => {
              const num = Number(btn.dataset.num);
              let next = [...state.selectedNumbers];
              if (next.includes(num)) next = next.filter((x) => x !== num);
              else {
                if (next.length >= state.quantity) return UI.toast(`Máximo ${state.quantity} boleto(s) para este pedido.`, true);
                next.push(num);
              }
              try {
                const r = await RifaApi.call('public.hold.replace', {
                  orgSlug: org.slug, raffleUid: raffle.raffle_uid, numbers: next, holdToken: state.holdToken || undefined
                }, { skipAuth: true });
                state.holdToken = r.holdToken;
                sessionStorage.setItem(`hold_${raffle.raffle_uid}`, r.holdToken);
                loadGrid();
              } catch (err) { UI.toast(err.message, true); }
            };
          });
        };

        document.querySelectorAll('input[name="allocationChoice"]').forEach((rad) => {
          rad.onchange = () => {
            state.allocation = rad.value;
            document.getElementById('manualTicketBox').classList.toggle('d-none', rad.value !== 'manual');
            if (rad.value === 'manual') loadGrid();
          };
        });

        document.getElementById('tkPrev').onclick = () => { state.gridFrom = Math.max(Number(raffle.start_number || 0), state.gridFrom - state.gridLimit); loadGrid(); };
        document.getElementById('tkNext').onclick = () => { state.gridFrom += state.gridLimit; loadGrid(); };
        document.getElementById('tkJumpBtn').onclick = () => {
          const n = Number(document.getElementById('tkJump').value);
          if (!isNaN(n)) { state.gridFrom = Math.max(Number(raffle.start_number || 0), Math.floor(n / state.gridLimit) * state.gridLimit); loadGrid(); }
        };
        document.getElementById('btnRandomFill').onclick = async () => {
          try {
            const r = await RifaApi.call('public.hold.randomFill', {
              orgSlug: org.slug, raffleUid: raffle.raffle_uid, numbers: state.selectedNumbers, targetCount: state.quantity, holdToken: state.holdToken || undefined
            }, { skipAuth: true });
            state.holdToken = r.holdToken;
            sessionStorage.setItem(`hold_${raffle.raffle_uid}`, r.holdToken);
            loadGrid();
          } catch (err) { UI.toast(err.message, true); }
        };
        document.getElementById('btnClearHolds').onclick = async () => {
          if (state.holdToken) await RifaApi.call('public.hold.release', { orgSlug: org.slug, raffleUid: raffle.raffle_uid, holdToken: state.holdToken }, { skipAuth: true }).catch(() => {});
          state.selectedNumbers = [];
          loadGrid();
        };

        if (requireManual) loadGrid();
      }

      document.getElementById('checkoutForm').onsubmit = async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('checkoutAlert');
        alertBox.classList.add('d-none');
        const useManual = allowManual && (requireManual || state.allocation === 'manual');
        if (useManual && state.selectedNumbers.length !== state.quantity) {
          alertBox.textContent = `Selecciona exactamente ${state.quantity} boleto(s) o cambia a modo automático.`;
          alertBox.classList.remove('d-none');
          return;
        }
        const btn = document.getElementById('btnSubmitOrder');
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${t('processing')}`;
        try {
          const fd = new FormData(e.target);
          let proofObj = null;
          const proofFile = document.getElementById('instantProofFile').files[0];
          if (proofFile) {
            const enc = await RifaApi.fileToOptimizedBase64(proofFile);
            const rawRef = String(fd.get('proofReference') || '').trim();
            proofObj = {
              reference: rawRef.length >= 3 ? rawRef : ('CAPT-' + Date.now().toString().slice(-6)),
              fileBase64: enc.fileBase64,
              mimeType: enc.mimeType
            };
          }

          const pr = getPricing();
          const created = await RifaApi.call('public.order.create', {
            orgSlug: org.slug,
            raffleUid: raffle.raffle_uid,
            packageId: pr.packageId,
            quantity: state.quantity,
            selectedTicketNumbers: useManual ? state.selectedNumbers : [],
            ticketHoldToken: useManual ? (state.holdToken || null) : null,
            paymentMethodId: fd.get('paymentMethodId'),
            proof: proofObj,
            customer: {
              firstName: fd.get('firstName'), lastName: fd.get('lastName'),
              idNumber: fd.get('idNumber'), phone: fd.get('phone'),
              email: fd.get('email'), province: fd.get('province'),
              city: fd.get('city'), address: fd.get('address') || ''
            }
          }, { skipAuth: true });

          sessionStorage.removeItem(`hold_${raffle.raffle_uid}`);
          if (created.proofUploaded) UI.toast('¡Pedido y comprobante recibidos correctamente!');
          UI.navigate(`${base}/pedido/${encodeURIComponent(created.orderCode)}`);
        } catch (err) {
          alertBox.textContent = err.message;
          alertBox.classList.remove('d-none');
          btn.disabled = false;
          btn.innerHTML = `<i class="bi bi-lock-fill me-1"></i> ${t('ctaReserve')}`;
        }
      };
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/');
    }
  }


  /* ==================== 5. PEDIDO + BOLETO DORADO + PNG + WHATSAPP ==================== */

  async function renderOrder(UI, ctx) {
    UI.showSpinner();
    try {
      const [boot, order] = await Promise.all([
        getBootFast(UI, ctx, ''),
        RifaApi.call('public.order.get', { orgSlug: ctx.orgSlug, domain: ctx.domain, orderCode: ctx.orderCode }, { skipAuth: true })
      ]);
      const org = boot.organization;
      const { base } = publicNav(UI, org, ctx.customDomainMode);
      renderWaFloat(org, boot.raffle);

      const t = (k) => I18n.t(org, k);
      const fmt = (v) => I18n.formatMoney(v, order.currency || org.currency, org.country_code);
      const isPt = I18n.getLang(org) === 'pt';
      const stMap = {
        pending_payment: [t('stPending'), 'warning', 'clock-history'],
        payment_uploaded: [t('stUploaded'), 'info', 'hourglass-split'],
        paid: [t('stPaid'), 'success', 'patch-check-fill'],
        cancelled: [t('stCancelled'), 'danger', 'x-circle-fill'],
        expired: [t('stExpired'), 'secondary', 'clock-fill']
      };
      const [stTitle, stColor, stIcon] = stMap[order.status] || [order.status, 'secondary', 'info-circle'];
      const pm = order.paymentMethod;
      const isPaypal = pm && /paypal/i.test(`${pm.name || ''} ${pm.bank_name || ''} ${pm.payment_url || ''}`);
      const waDigits = String(order.whatsapp || org.phone || '').replace(/\D/g, '');
      const waText = encodeURIComponent(`Hola ${org.name}, envío mi pedido ${order.order_code} (${order.quantity} boletos: ${order.ticket_numbers.join(', ')}) por ${fmt(order.subtotal)}.`);
      const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${waText}` : '';
      const instantWins = order.status === 'paid' ? (order.instantWins || []) : [];
      const winSet = new Set(instantWins.map((w) => normTk(w.ticketDisplay)));

      UI.$app.innerHTML = `
        <main class="order-page py-5">
          <div class="container">
            <div class="order-status-header text-center mx-auto">
              <div class="status-icon text-bg-${stColor}"><i class="bi bi-${stIcon}"></i></div>
              <span class="eyebrow">${t('orderStatusKicker')} · ${UI.esc(order.order_code)}</span>
              <h1 class="display-5 fw-bold mt-2">${UI.esc(stTitle)}</h1>
              <p class="text-secondary">${UI.esc(order.raffle_title)}</p>
            </div>

            <div class="row g-4 mt-3 align-items-start">
              <div class="col-lg-7">
                <section class="panel-card p-4 p-lg-5">
                  <div class="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                    <div>
                      <span class="eyebrow">${t('yourNumbers')}</span>
                      <h2 class="h3 mt-2 mb-0">${order.quantity} ${order.quantity === 1 ? t('ticketSing') : t('ticketPlur')}</h2>
                    </div>
                    <div class="d-flex flex-wrap gap-2">
                      ${order.status === 'paid' ? `<button class="btn btn-success rounded-pill btn-sm" id="btnDownloadTicket" type="button"><i class="bi bi-download me-1"></i>${t('downloadTicket')}</button>` : ''}
                      <button class="btn btn-outline-light rounded-pill btn-sm" id="btnCopyTickets" type="button"><i class="bi bi-copy me-1"></i>${t('copyNumbers')}</button>
                    </div>
                  </div>
                  <div class="ticket-number-grid mt-4">${order.ticket_numbers.map((tk) => {
                    const isWin = winSet.has(normTk(tk));
                    return `<span class="${isWin ? 'ticket-chip-winner' : ''}">${isWin ? '👑 ' : ''}${UI.esc(tk)}</span>`;
                  }).join('')}</div>
                  ${renderInstantWinBanner(UI, org, boot.raffle, order.order_code, instantWins, fmt)}
                  <div class="summary-row total mt-4"><span>${t('totalLabel')}</span><strong>${fmt(order.subtotal)}</strong></div>
                </section>

                ${['pending_payment', 'payment_uploaded'].includes(order.status) ? `
                  <section class="panel-card p-4 p-lg-5 mt-4">
                    <div class="d-flex align-items-center gap-3 mb-4">
                      <div class="section-icon"><i class="bi bi-receipt"></i></div>
                      <div><h2 class="h3 mb-1">${order.has_proof ? 'Actualizar comprobante' : t('uploadTitle')}</h2></div>
                    </div>
                    <form id="proofForm">
                      <div class="mb-3"><label class="form-label">${t('uploadRef')} *</label><input class="form-control form-control-lg" name="reference" value="${UI.esc(order.payment_ref || '')}" required minlength="3" /></div>
                      <div class="mb-4"><label class="form-label">${t('uploadFile')} *</label><input class="form-control form-control-lg" name="proofFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required /></div>
                      <div class="d-flex flex-wrap gap-2">
                        <button id="btnUploadProof" class="btn btn-success btn-lg rounded-pill px-4" type="submit"><i class="bi bi-cloud-arrow-up me-1"></i>${t('uploadBtn')}</button>
                        ${waUrl ? `<a class="btn btn-outline-success btn-lg rounded-pill px-4" href="${waUrl}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>${t('notifyWa')}</a>` : ''}
                      </div>
                    </form>
                  </section>` : ''}
              </div>

              <div class="col-lg-5">
                <aside class="panel-card p-4 p-lg-5 sticky-lg-top order-sidebar">
                  <span class="eyebrow">${t('paymentMethod')}</span>
                  <h2 class="h3 mt-2">${UI.esc(pm?.name || 'Pago')}</h2>
                  ${pm ? `
                    <div class="bank-details mt-4">
                      ${pm.bank_name ? `<div><span>Banco / Entidad</span><strong>${UI.esc(pm.bank_name)}</strong></div>` : ''}
                      ${pm.account_type ? `<div><span>Tipo</span><strong>${UI.esc(pm.account_type)}</strong></div>` : ''}
                      ${pm.account_number ? `<div><span>Cuenta / Llave</span><strong>${UI.esc(pm.account_number)}<button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_number)}"><i class="bi bi-copy me-1"></i>Copiar</button></strong></div>` : ''}
                      ${pm.holder_name ? `<div><span>Titular</span><strong>${UI.esc(pm.holder_name)}</strong></div>` : ''}
                      ${pm.holder_id ? `<div><span>C.I. / RUC / ID</span><strong>${UI.esc(pm.holder_id)}<button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.holder_id)}"><i class="bi bi-copy me-1"></i>Copiar C.I.</button></strong></div>` : ''}
                      ${pm.account_email ? `<div><span>Correo${isPaypal ? ' PayPal' : ''}</span><strong>${UI.esc(pm.account_email)}<button type="button" class="btn-copy-inline" data-copy="${UI.esc(pm.account_email)}"><i class="bi bi-copy me-1"></i>Copiar</button></strong></div>` : ''}
                    </div>
                    ${pm.payment_url ? `<a class="btn btn-success w-100 rounded-pill mt-3" href="${UI.esc(pm.payment_url)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right me-1"></i>${isPaypal ? 'Abrir PayPal' : (isPt ? 'Abrir link de pagamento' : 'Abrir enlace de pago')}</a>` : ''}
                    ${pm.qr_url ? `<div class="text-center mt-3"><img src="${UI.esc(pm.qr_url)}" alt="QR" class="img-fluid rounded-4" style="max-width:220px" /></div>` : ''}
                  ` : ''}

                  ${order.status === 'pending_payment' && order.expires_at ? `
                    <div class="reservation-timer mt-4">
                      <small>${t('timeRemaining')}</small>
                      <strong id="orderCountdown">--:--</strong>
                    </div>` : ''}
                  <a class="btn btn-outline-light w-100 rounded-pill mt-4" href="${base}/consultar" data-link><i class="bi bi-search me-1"></i>${t('lookupBtn')}</a>
                </aside>
              </div>
            </div>
          </div>
        </main>`;

      document.getElementById('btnCopyTickets').onclick = () => UI.copyText(order.ticket_numbers.join(', '), t('copied'));
      document.querySelectorAll('.order-sidebar [data-copy]').forEach((b) => {
        b.onclick = () => UI.copyText(b.dataset.copy, t('copied'));
      });

      const btnDl = document.getElementById('btnDownloadTicket');
      if (btnDl && window.RifaTicketCard) {
        btnDl.onclick = () => window.RifaTicketCard.download({
          orgName: org.name,
          raffleTitle: order.raffle_title,
          orderCode: order.order_code,
          totalLabel: fmt(order.subtotal),
          paidAt: order.paid_at,
          tickets: order.ticket_numbers,
          instantWins,
          primaryColor: org.brand?.primary || '#28d17c',
          lang: I18n.getLang(org)
        });
      }

      if (order.status === 'pending_payment' && order.expires_at) {
        const $cd = document.getElementById('orderCountdown');
        const tick = () => {
          const sec = Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000));
          const m = String(Math.floor(sec / 60)).padStart(2, '0');
          const s = String(sec % 60).padStart(2, '0');
          $cd.textContent = sec > 0 ? `${m}:${s}` : '00:00';
        };
        tick();
        UI.setTimer(tick, 1000);
      }

      const proofForm = document.getElementById('proofForm');
      if (proofForm) {
        proofForm.onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnUploadProof');
          btn.disabled = true;
          btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${t('processing')}`;
          try {
            const fd = new FormData(proofForm);
            const encoded = await RifaApi.fileToOptimizedBase64(fd.get('proofFile'));
            await RifaApi.call('public.order.proof', {
              orgSlug: org.slug, orderCode: order.order_code, reference: fd.get('reference'),
              fileBase64: encoded.fileBase64, mimeType: encoded.mimeType
            }, { skipAuth: true });
            UI.toast('Comprobante recibido correctamente.');
            renderOrder(UI, ctx);
          } catch (err) {
            UI.toast(err.message, true);
            btn.disabled = false;
            btn.innerHTML = `<i class="bi bi-cloud-arrow-up me-1"></i>${t('uploadBtn')}`;
          }
        };
      }
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/');
    }
  }

  /* ==================== 6. CONSULTA PROTEGIDA Y HISTORIAL ==================== */

  async function renderLookup(UI, ctx) {
    const boot = await getBootFast(UI, ctx, '');
    const org = boot.organization;
    publicNav(UI, org, ctx.customDomainMode);
    renderWaFloat(org, boot.raffle);
    const t = (k) => I18n.t(org, k);
    const fmt = (v, c) => I18n.formatMoney(v, c || org.currency, org.country_code);

    UI.$app.innerHTML = `
      <main class="simple-page py-5">
        <div class="container">
          <div class="narrow-panel panel-card p-4 p-lg-5 mx-auto">
            <div class="section-icon mb-4"><i class="bi bi-shield-check"></i></div>
            <span class="eyebrow">${t('lookupKicker')}</span>
            <h1 class="display-6 fw-bold mt-2">${t('lookupTitle')}</h1>
            <p class="text-secondary">${t('lookupCopy')}</p>
            <form id="lookupPageForm" class="mt-4">
              <div class="mb-3"><label class="form-label">${t('emailLabel')}</label><input class="form-control form-control-lg" name="email" type="email" required /></div>
              <div class="mb-4"><label class="form-label">${t('last4Label')}</label><input class="form-control form-control-lg" name="documentLast4" maxlength="4" minlength="4" required /></div>
              <button class="btn btn-success btn-lg rounded-pill w-100" type="submit"><i class="bi bi-ticket-perforated me-1"></i>${t('lookupBtn')}</button>
            </form>
            <div id="lookupPageResults" class="mt-4"></div>
          </div>
        </div>
      </main>`;

    document.getElementById('lookupPageForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const $out = document.getElementById('lookupPageResults');
      $out.innerHTML = '<div class="text-center py-3"><div class="spinner-border text-success"></div></div>';
      try {
        const res = await RifaApi.call('public.lookup', { orgSlug: org.slug, email: fd.get('email'), documentLast4: fd.get('documentLast4') }, { skipAuth: true });
        if (!res.orders.length) { $out.innerHTML = '<div class="alert alert-secondary mb-0">No encontramos boletos confirmados con esos datos.</div>'; return; }
        $out.innerHTML = res.orders.map((o, i) => {
          const winSet = new Set((o.instantWins || []).map((w) => normTk(w.ticketDisplay)));
          return `
            <article class="panel-card p-3 mt-3">
              <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                <div><strong>${UI.esc(o.raffle_title)}</strong><div class="small text-secondary">${UI.esc(o.order_code)} · ${fmt(o.subtotal, o.currency)}</div></div>
                <button class="btn btn-sm btn-success rounded-pill btn-dl-ticket" data-ord-idx="${i}" type="button"><i class="bi bi-download me-1"></i>${t('downloadTicket')}</button>
              </div>
              <div class="d-flex flex-wrap gap-2 mt-3">${o.tickets.map((tk) => {
                const isWin = winSet.has(normTk(tk));
                return `<span class="ticket-number-chip ${isWin ? 'ticket-chip-winner' : ''}">${isWin ? '👑 ' : ''}${UI.esc(tk)}</span>`;
              }).join('')}</div>
              ${renderInstantWinBanner(UI, org, boot.raffle, o.order_code, o.instantWins, fmt)}
            </article>`;
        }).join('');
        bindTicketDownloadButtons($out, res.orders, org);
      } catch (err) {
        $out.innerHTML = `<div class="alert alert-danger mb-0">${UI.esc(err.message)}</div>`;
      }
    };
  }

  async function renderHistory(UI, ctx, preloaded) {
    const startPath = window.location.pathname + window.location.search;

    if (!preloaded) {
      const cachedBoot = readBootCache(ctx, '');
      const cachedHist = readHistCache(ctx);
      if (cachedBoot && cachedHist) {
        const cachedRaw = JSON.stringify(cachedHist);
        renderHistory(UI, ctx, { boot: cachedBoot, hist: cachedHist });
        RifaApi.call('public.history', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true })
          .then((freshHist) => {
            writeHistCache(ctx, freshHist);
            const stillHere = (window.location.pathname + window.location.search) === startPath;
            if (stillHere && JSON.stringify(freshHist) !== cachedRaw) {
              renderHistory(UI, ctx, { boot: readBootCache(ctx, '') || cachedBoot, hist: freshHist });
            }
          }).catch(() => {});
        return;
      }
      UI.showSpinner();
    }

    try {
      const [boot, hist] = preloaded
        ? [preloaded.boot, preloaded.hist]
        : await Promise.all([
            getBootFast(UI, ctx, ''),
            RifaApi.call('public.history', { orgSlug: ctx.orgSlug, domain: ctx.domain }, { skipAuth: true })
          ]);
      if (!preloaded) writeHistCache(ctx, hist);

      const org = boot.organization;
      const { base } = publicNav(UI, org, ctx.customDomainMode);
      renderWaFloat(org, boot.raffle);
      const t = (k) => I18n.t(org, k);

      UI.$app.innerHTML = `
        <main class="py-5">
          <div class="container">
            <section class="panel-card p-4 p-lg-5 mb-5">
              <span class="eyebrow"><i class="bi bi-patch-check me-1"></i>${UI.esc(org.name)}</span>
              <div class="d-flex flex-wrap justify-content-between align-items-end gap-3 mt-2">
                <h1 class="display-5 fw-bold mb-0">${t('fullHistory')}</h1>
                <a class="btn btn-outline-success rounded-pill" href="${base}/consultar" data-link><i class="bi bi-search me-1"></i>${t('lookupBtn')}</a>
              </div>
            </section>

            <h2 class="h3 fw-bold mb-3">${t('recentWinnersTitle')}</h2>
            ${hist.winners.length ? `
              <div class="row g-3 mb-5">
                ${hist.winners.map((w) => `
                  <div class="col-md-6 col-xl-4">
                    <article class="panel-card winner-history-card p-4 h-100">
                      <div class="winner-history-number">#${UI.esc(w.ticket_number)}</div>
                      <div class="small text-secondary mt-2">Ganador</div>
                      <strong>${UI.esc(w.public_name)}</strong>
                      ${w.city || w.province ? `<div class="small text-secondary mt-2"><i class="bi bi-geo-alt-fill me-1"></i>${UI.esc([w.city, w.province].filter(Boolean).join(', '))}</div>` : ''}
                      ${w.evidence_public && w.evidence_url ? `<a class="btn btn-sm btn-outline-success rounded-pill mt-3" href="${UI.esc(w.evidence_url)}" target="_blank" rel="noopener"><i class="bi bi-play-btn me-1"></i>Ver entrega</a>` : ''}
                    </article>
                  </div>`).join('')}
              </div>` : `<div class="alert alert-secondary mb-5">${t('noWinnersYet')}</div>`}

            <h2 class="h3 fw-bold mb-3">Actividades</h2>
            <div class="row g-3">
              ${hist.raffles.map((r) => `
                <div class="col-md-6 col-xl-4">
                  <div class="panel-card p-4 h-100">
                    <span class="badge text-bg-${r.status === 'active' ? 'success' : 'secondary'}">${UI.esc(org.event_label || 'Actividad')} #${r.event_number} · ${UI.esc(r.status)}</span>
                    <h3 class="h5 mt-3 mb-1">${UI.esc(r.title)}</h3>
                    <div class="small text-secondary">${r.sold_count} / ${r.total_tickets} boletos vendidos</div>
                  </div>
                </div>`).join('')}
            </div>
          </div>
        </main>`;
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/');
    }
  }
  /* ==================== 7. PÁGINAS LEGALES WHITE-LABEL ==================== */

  async function renderLegal(UI, ctx) {
    try {
      const boot = await getBootFast(UI, ctx, '');
      const org = boot.organization;
      const { base, home } = publicNav(UI, org, ctx.customDomainMode);
      renderWaFloat(org, boot.raffle);

      const p = org.publicProfile || {};
      const country = I18n.getCountry(org.country_code);
      const isPt = I18n.getLang(org) === 'pt';
      const docType = ctx.docType || 'terminos';
      const minAge = Number(p.legal_min_age || 18);
      const siteHost = p.legal_website || window.location.host;
      const updatedDate = p.legal_updated_at || new Date().toISOString().slice(0, 10);

      const privacyLawMap = {
        DO: 'la Ley 172-13 sobre Protección de Datos Personales de la República Dominicana',
        EC: 'la Ley Orgánica de Protección de Datos Personales (LOPDP) del Ecuador',
        CO: 'la Ley 1581 de 2012 sobre Protección de Datos Personales de Colombia',
        PE: 'la Ley N.° 29733 de Protección de Datos Personales del Perú',
        MX: 'la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) de México',
        BR: 'a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018) do Brasil',
        CL: 'la Ley N.° 19.628 sobre Protección de la Vida Privada de Chile',
        US: 'las leyes aplicables de privacidad y protección al consumidor'
      };
      const privacyLaw = privacyLawMap[String(org.country_code || '').toUpperCase()] || 'la normativa vigente de protección de datos personales aplicable';

      const igDisplay = p.instagram
        ? (/^https?:\/\//i.test(p.instagram) ? p.instagram : '@' + p.instagram.replace(/^@+/, ''))
        : '';

      const operatorRows = [
        [isPt ? 'Responsável' : 'Responsable', p.legal_responsible || org.name],
        [isPt ? 'Nome comercial' : 'Nombre comercial', p.legal_commercial_name || org.name],
        [isPt ? 'Endereço' : 'Domicilio', p.legal_address || country.name],
        [isPt ? 'Site oficial' : 'Sitio web', siteHost],
        ['WhatsApp', [org.phone || '', p.contact_hours || ''].filter(Boolean).join(' · ')],
        [isPt ? 'E-mail' : 'Correo', p.contact_email || ''],
        ['Instagram', igDisplay]
      ].filter((r) => r[1]);

      const operatorCardHtml = `
        <div class="legal-operator-card mt-3">
          ${operatorRows.map((r) => `<div class="legal-operator-row"><span>${UI.esc(r[0])}</span><strong>${UI.esc(r[1])}</strong></div>`).join('')}
        </div>`;

      let pageTitle = '';
      let bodyHtml = '';

      if (docType === 'terminos') {
        pageTitle = isPt ? 'Termos e Condições' : 'Términos y Condiciones';
        bodyHtml = isPt ? `
          <p class="storefront-muted">Bem-vindo à <strong>${UI.esc(org.name)}</strong> ("a Plataforma"). Ao acessar e utilizar este site (${UI.esc(siteHost)}), você concorda em cumprir estes termos e condições.</p>
          <h2 class="legal-section-title">Identificação do operador</h2>
          ${operatorCardHtml}
          <h2 class="legal-section-title">1. Natureza do serviço</h2>
          <p><strong>${UI.esc(org.name)}</strong> é uma plataforma de campanhas e sorteios promocionais. Os participantes adquirem números únicos que lhes dão a possibilidade de concorrer aos prêmios divulgados em cada campanha. A participação é voluntária e sujeita à disponibilidade de números.</p>
          <h2 class="legal-section-title">2. Requisitos de participação</h2>
          <ul>
            <li>Ser maior de <strong>${minAge} anos</strong>.</li>
            <li>Fornecer dados pessoais verídicos (nome completo, documento, WhatsApp e e-mail) para validação e entrega de eventuais prêmios.</li>
          </ul>
          <h2 class="legal-section-title">3. Compras, pagamentos e verificação</h2>
          <p>Os números selecionados ou sorteados ficam reservados temporariamente até a validação do comprovante de pagamento pela equipe organizadora. Somente pedidos com estado <strong>Pago / Confirmado</strong> participam oficialmente da campanha e dos prêmios instantâneos.</p>
          <h2 class="legal-section-title">4. Prêmios instantâneos e entrega</h2>
          <p>Quando uma campanha inclui prêmios instantâneos, os números premiados são selados previamente com assinatura criptográfica SHA-256. Antes de entregar qualquer prêmio, o organizador verificará a identidade do titular conforme o documento registrado no pedido.</p>
          <h2 class="legal-section-title">5. Desvinculação de plataformas externas</h2>
          <p>Esta campanha não é patrocinada, avalizada nem administrada pela Meta Platforms, Inc., nem está associada ao Instagram, Facebook ou WhatsApp.</p>
        ` : `
          <p class="storefront-muted">Bienvenido a <strong>${UI.esc(org.name)}</strong> (en adelante "la Plataforma"), operada en ${UI.esc(country.name)}. Al acceder y utilizar este sitio web (${UI.esc(siteHost)}), usted acepta cumplir con los siguientes términos y condiciones.</p>
          <h2 class="legal-section-title">Identificación del operador</h2>
          ${operatorCardHtml}
          <h2 class="legal-section-title">1. Naturaleza del servicio</h2>
          <p><strong>${UI.esc(org.name)}</strong> es una plataforma de dinámicas promocionales con premios de vehículos, equipos, efectivo y otros bienes. Los participantes adquieren boletos únicos que les otorgan la posibilidad de ganar los premios anunciados en cada actividad. La participación es completamente voluntaria y está sujeta a disponibilidad de números.</p>
          <h2 class="legal-section-title">2. Requisitos de participación</h2>
          <ul>
            <li>Ser mayor de <strong>${minAge} años</strong>.</li>
            <li>Proporcionar datos personales verídicos (nombre completo, documento de identidad, número de WhatsApp y correo electrónico).</li>
          </ul>
          <h2 class="legal-section-title">3. Reservas, pagos y confirmación</h2>
          <p>Al iniciar una compra, los números quedan reservados temporalmente mientras el comprador realiza el pago y sube su comprobante. Únicamente los pedidos verificados y aprobados en estado <strong>Pagado</strong> participan en la actividad y habilitan la descarga del boleto digital oficial.</p>
          <h2 class="legal-section-title">4. Premios instantáneos y entrega</h2>
          <p>Cuando la actividad incluye números premiados al instante, estos son generados al azar y sellados con hash criptográfico SHA-256 antes de abrir ventas. Para entregar cualquier premio principal o instantáneo, el organizador verificará que el titular coincida con el documento registrado en el pedido ganador.</p>
          <h2 class="legal-section-title">5. Aviso sobre plataformas de terceros</h2>
          <p>Esta actividad no está patrocinada, avalada ni administrada por Meta Platforms, Inc., ni está asociada a Instagram, Facebook o WhatsApp.</p>`;
      } else if (docType === 'privacidad') {
        pageTitle = isPt ? 'Política de Privacidade' : 'Política de Privacidad';
        bodyHtml = isPt ? `
          <p class="storefront-muted"><strong>${UI.esc(org.name)}</strong> compromete-se a proteger a privacidade dos dados pessoais dos seus usuários, conforme ${UI.esc(privacyLaw)}.</p>
          <h2 class="legal-section-title">Responsável pelo tratamento</h2>
          ${operatorCardHtml}
          <h2 class="legal-section-title">1. Dados coletados</h2>
          <ul>
            <li><strong>Nome completo e documento:</strong> para identificar o participante e validar a entrega de prêmios.</li>
            <li><strong>WhatsApp e e-mail:</strong> para confirmação de pedidos, consulta de bilhetes e contato com ganhadores.</li>
            <li><strong>Comprovante de pagamento:</strong> armazenado de forma privada exclusivamente para validação financeira.</li>
          </ul>
          <h2 class="legal-section-title">2. Uso e proteção das informações</h2>
          <p>Utilizamos os dados exclusivamente para processar compras, atribuir números únicos, publicar nomes abreviados no ranking/ganhadores (ex.: "Carlos M.") e atender solicitações de suporte. Não vendemos nem compartilhamos seus dados com terceiros para fins publicitários.</p>
          <h2 class="legal-section-title">3. Direitos do titular</h2>
          <p>Você pode solicitar acesso, retificação ou exclusão dos seus dados entrando em contato pelos canais oficiais indicados acima.</p>
        ` : `
          <p class="storefront-muted"><strong>${UI.esc(org.name)}</strong> se compromete a proteger la privacidad de los datos personales de sus usuarios, conforme a ${UI.esc(privacyLaw)}.</p>
          <h2 class="legal-section-title">Responsable del tratamiento</h2>
          ${operatorCardHtml}
          <h2 class="legal-section-title">1. Datos que recopilamos</h2>
          <ul>
            <li><strong>Nombre completo y documento de identidad:</strong> para identificar al participante y verificar al titular en caso de resultar ganador.</li>
            <li><strong>Número de WhatsApp y correo electrónico:</strong> para confirmación de pagos, consulta de boletos y coordinación de entrega de premios.</li>
            <li><strong>Comprobante de pago (voucher):</strong> almacenado de manera privada únicamente para validar la transacción.</li>
            <li><strong>Ciudad y provincia/departamento:</strong> para estadísticas y coordinación logística de entregas.</li>
          </ul>
          <h2 class="legal-section-title">2. Uso de los datos</h2>
          <p>Los datos se utilizan exclusivamente para procesar y validar compras de boletos, asignar números únicos, prevenir fraudes, mostrar iniciales públicas en rankings o ganadores (por ejemplo, "Carlos M.") y brindar soporte. Nunca vendemos ni cedemos bases de datos a terceros con fines comerciales.</p>
          <h2 class="legal-section-title">3. Derechos del titular</h2>
          <p>El participante puede solicitar en cualquier momento la actualización, rectificación o eliminación de sus datos personales a través de los canales oficiales de contacto detallados en esta página.</p>`;
      } else {
        pageTitle = isPt ? 'Política de Cookies' : 'Política de Cookies';
        bodyHtml = isPt ? `
          <p class="storefront-muted">Esta política explica como <strong>${UI.esc(org.name)}</strong> utiliza armazenamento local e tecnologias similares em ${UI.esc(siteHost)}.</p>
          <h2 class="legal-section-title">1. O que são cookies e armazenamento local?</h2>
          <p>São pequenos arquivos ou registros salvos no navegador do seu dispositivo para manter a plataforma rápida, segura e funcional durante a sua navegação.</p>
          <h2 class="legal-section-title">2. Tecnologias estritamente necessárias</h2>
          <ul>
            <li><strong>Reserva temporária de bilhetes (sessionStorage):</strong> mantém os números selecionados enquanto você conclui o checkout.</li>
            <li><strong>Cache rápido da loja (localStorage):</strong> acelera o carregamento em celulares sem armazenar dados sensíveis de pagamento.</li>
            <li><strong>Recursos de terceiros (CDN):</strong> Bootstrap e ícones carregados via jsDelivr para a interface visual.</li>
          </ul>
          <h2 class="legal-section-title">3. O que NÃO utilizamos</h2>
          <ul>
            <li>Não utilizamos cookies de rastreamento publicitário de terceiros.</li>
            <li>Não vendemos perfis de navegação.</li>
          </ul>
          <h2 class="legal-section-title">4. Controle no navegador</h2>
          <p>Você pode limpar ou bloquear cookies e dados do site a qualquer momento nas configurações do seu navegador.</p>
        ` : `
          <p class="storefront-muted">Esta política explica cómo <strong>${UI.esc(org.name)}</strong> utiliza almacenamiento local y cookies técnicas en ${UI.esc(siteHost)}.</p>
          <h2 class="legal-section-title">1. ¿Qué son las cookies y el almacenamiento local?</h2>
          <p>Son pequeños archivos o registros que el navegador guarda en tu dispositivo para mantener el funcionamiento técnico del sitio, acelerar la carga en móviles y recordar el estado de tu selección.</p>
          <h2 class="legal-section-title">2. Almacenamiento que utilizamos</h2>
          <ul>
            <li><strong>Estrictamente necesario (sessionStorage):</strong> conserva temporalmente los números que reservaste mientras completas tu compra y protege las sesiones administrativas.</li>
            <li><strong>Rendimiento local (localStorage):</strong> guarda una copia ligera de la portada pública para que la tienda abra más rápido en tu celular, sin almacenar datos bancarios ni comprobantes.</li>
            <li><strong>Recursos externos (CDN):</strong> carga estilos e íconos visuales desde jsDelivr (Bootstrap / Bootstrap Icons) para garantizar compatibilidad en todos los dispositivos.</li>
          </ul>
          <h2 class="legal-section-title">3. Cookies que NO utilizamos</h2>
          <ul>
            <li>No utilizamos cookies de rastreo publicitario invasivo.</li>
            <li>No comercializamos historiales de navegación con terceros.</li>
          </ul>
          <h2 class="legal-section-title">4. Control de cookies</h2>
          <p>Puedes eliminar o restringir el almacenamiento local y las cookies en cualquier momento desde la configuración de privacidad de tu navegador (Chrome, Safari, Firefox o Edge).</p>`;
      }

      UI.$app.innerHTML = `
        <main class="storefront-shell theme-custom py-5">
          <div class="container py-2">
            <div class="legal-page-wrap">
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <a class="btn btn-brand-outline rounded-pill px-4" href="${UI.esc(home)}" data-link>
                  <i class="bi bi-arrow-left me-1"></i>${isPt ? 'Voltar ao início' : 'Volver al inicio'}
                </a>
                <div class="d-flex flex-wrap gap-2">
                  <a class="btn btn-sm ${docType === 'terminos' ? 'btn-brand-primary' : 'btn-brand-outline'} rounded-pill px-3" href="${UI.esc(base)}/terminos" data-link>${isPt ? 'Termos' : 'Términos'}</a>
                  <a class="btn btn-sm ${docType === 'privacidad' ? 'btn-brand-primary' : 'btn-brand-outline'} rounded-pill px-3" href="${UI.esc(base)}/privacidad" data-link>${isPt ? 'Privacidade' : 'Privacidad'}</a>
                  <a class="btn btn-sm ${docType === 'cookies' ? 'btn-brand-primary' : 'btn-brand-outline'} rounded-pill px-3" href="${UI.esc(base)}/cookies" data-link>Cookies</a>
                </div>
              </div>

              <article class="panel-card p-4 p-lg-5 legal-document">
                <span class="storefront-kicker">${UI.esc(org.name)}</span>
                <h1 class="display-6 fw-bold mt-2 mb-1">${UI.esc(pageTitle)}</h1>
                <div class="small storefront-muted mb-4">${isPt ? 'Última atualização' : 'Última actualización'}: ${UI.esc(updatedDate)}</div>
                ${bodyHtml}
              </article>
            </div>
          </div>
        </main>`;
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/');
    }
  }
  return { renderPlatformHome, renderLogin, renderStorefront, renderCheckout, renderOrder, renderLookup, renderHistory, renderLegal };
})();