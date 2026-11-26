window.RifaMfaUI = (function () {
  function renderRecoveryCodes(UI, codes, onContinue) {
    UI.$app.innerHTML = `
      <main class="simple-page py-5">
        <div class="container">
          <div class="narrow-panel panel-card p-4 p-lg-5 mx-auto mfa-card">
            <div class="section-icon mb-4"><i class="bi bi-key"></i></div>
            <span class="eyebrow">RECUPERACIÓN DE CUENTA</span>
            <h1 class="display-6 fw-bold mt-2">Guarda tus 10 códigos</h1>
            <p class="text-secondary">Cada código sirve una sola vez si pierdes acceso a tu teléfono. <strong>Es la única vez que se mostrarán.</strong></p>
            <div class="alert alert-warning small"><i class="bi bi-exclamation-triangle me-1"></i>Guárdalos en un gestor de contraseñas o lugar seguro.</div>
            <div class="mfa-recovery-grid my-4">
              ${codes.map((c) => `<code>${UI.esc(c)}</code>`).join('')}
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button id="btnCopyRecovery" class="btn btn-outline-success rounded-pill px-4" type="button"><i class="bi bi-copy me-1"></i>Copiar todos</button>
              <button id="btnRecoveryDone" class="btn btn-success rounded-pill px-4 flex-grow-1" type="button"><i class="bi bi-check2-circle me-1"></i>Ya los guardé, continuar</button>
            </div>
          </div>
        </div>
      </main>`;

    document.getElementById('btnCopyRecovery').onclick = () => UI.copyText(codes.join('\n'), 'Códigos copiados');
    document.getElementById('btnRecoveryDone').onclick = onContinue;
  }

  async function renderMfaSetup(UI) {
    const pending = RifaApi.getPendingMfa();
    const session = RifaApi.getSession();
    if (!pending && !session) return UI.navigate('/login');

    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'platform' });
    UI.renderFooter({ mode: 'platform' });
    UI.showSpinner();

    try {
      const payload = pending ? { mfaToken: pending.mfaToken } : {};
      const enr = await RifaApi.call('auth.mfa.setupStart', payload, { skipAuth: Boolean(pending), skipStepUp: true });

      UI.$app.innerHTML = `
        <main class="simple-page py-5">
          <div class="container">
            <div class="narrow-panel panel-card p-4 p-lg-5 mx-auto mfa-card">
              <div class="section-icon mb-4"><i class="bi bi-shield-lock"></i></div>
              <span class="eyebrow">AUTENTICACIÓN EN DOS PASOS (TOTP)</span>
              <h1 class="display-6 fw-bold mt-2">Configura tu autenticador</h1>
              <p class="text-secondary">Compatible con Google Authenticator, Microsoft Authenticator y Authy.</p>
              ${enr.policyRequired ? `<div class="alert alert-warning small"><strong>MFA obligatorio</strong> para tu rol (${UI.esc(enr.policyReason)}).</div>` : ''}

              <div class="row g-4 align-items-center my-2">
                <div class="col-md-5 text-center">
                  <div class="p-3 bg-white rounded-4 d-inline-block">
                    <canvas id="mfaQrCanvas"></canvas>
                  </div>
                  <div class="small text-secondary mt-2">Escanea este QR (generado localmente)</div>
                </div>
                <div class="col-md-7">
                  <div class="mfa-secret-box">
                    <small class="text-secondary d-block">Cuenta</small>
                    <strong class="d-block mb-2">${UI.esc(enr.email)}</strong>
                    <small class="text-secondary d-block">Clave manual (si no puedes escanear)</small>
                    <div class="mfa-secret-value mt-1">${UI.esc(enr.groupedSecret)}</div>
                    <button id="btnCopySecret" class="btn btn-outline-success btn-sm rounded-pill mt-3" type="button"><i class="bi bi-copy me-1"></i>Copiar clave</button>
                  </div>
                </div>
              </div>

              <div id="mfaSetupErr" class="alert alert-danger d-none mt-3"></div>
              <form id="mfaSetupForm" class="mt-4">
                <label class="form-label" for="mfaSetupCode">Ingresa el código de 6 dígitos que muestra tu app</label>
                <input id="mfaSetupCode" class="form-control form-control-lg text-center mfa-code-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000" required autofocus />
                <button id="btnConfirmMfa" class="btn btn-success btn-lg rounded-pill w-100 mt-3" type="submit"><i class="bi bi-shield-check me-2"></i>Activar MFA</button>
              </form>
            </div>
          </div>
        </main>`;

      if (window.QRious) {
        new window.QRious({ element: document.getElementById('mfaQrCanvas'), value: enr.otpAuthUri, size: 200, level: 'M' });
      }
      document.getElementById('btnCopySecret').onclick = () => UI.copyText(enr.secret, 'Clave copiada');

      document.getElementById('mfaSetupForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btnConfirmMfa');
        const errBox = document.getElementById('mfaSetupErr');
        errBox.classList.add('d-none');
        btn.disabled = true;
        try {
          const code = document.getElementById('mfaSetupCode').value.trim();
          const res = await RifaApi.call('auth.mfa.setupConfirm', {
            mfaToken: pending ? pending.mfaToken : '',
            credential: code
          }, { skipAuth: Boolean(pending), skipStepUp: true });

          if (res.session) {
            RifaApi.setPendingMfa(null);
            RifaApi.setSession(res.session);
          }
          renderRecoveryCodes(UI, res.recoveryCodes, () => {
            const cur = RifaApi.getSession();
            if (cur?.user?.platform_role === 'owner' && !cur.activeOrg) UI.navigate('/platform');
            else UI.navigate(pending ? '/admin' : '/seguridad');
          });
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('d-none');
          btn.disabled = false;
        }
      };
    } catch (err) {
      UI.toast(err.message, true);
      RifaApi.setPendingMfa(null);
      UI.navigate('/login');
    }
  }

  function renderMfaVerify(UI) {
    const pending = RifaApi.getPendingMfa();
    if (!pending) return UI.navigate('/login');

    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'platform' });
    UI.renderFooter({ mode: 'platform' });

    UI.$app.innerHTML = `
      <main class="simple-page py-5 flex-grow-1 d-flex align-items-center">
        <div class="container">
          <div class="narrow-panel panel-card p-4 p-lg-5 mx-auto mfa-card">
            <div class="section-icon mb-4"><i class="bi bi-shield-check"></i></div>
            <span class="eyebrow">VERIFICACIÓN EN DOS PASOS</span>
            <h1 class="display-6 fw-bold mt-2">Confirma tu identidad</h1>
            <p class="text-secondary">Ingresa el código de 6 dígitos de tu autenticador para <strong>${UI.esc(pending.email)}</strong>.</p>
            <div id="mfaVerifyErr" class="alert alert-danger d-none mt-3"></div>
            <form id="mfaVerifyForm" class="mt-4">
              <label class="form-label" for="mfaVerifyCode">Código de 6 dígitos o código de recuperación</label>
              <input id="mfaVerifyCode" class="form-control form-control-lg text-center mfa-code-input" maxlength="40" autocomplete="one-time-code" placeholder="000000" required autofocus />
              <div class="form-text mt-2">También puedes ingresar un código de recuperación <code>RFP-XXXX-XXXX-XXXX</code>.</div>
              <button id="btnVerifyMfa" class="btn btn-success btn-lg rounded-pill w-100 mt-4" type="submit"><i class="bi bi-unlock me-2"></i>Verificar e ingresar</button>
              <button id="btnCancelMfa" class="btn btn-link w-100 mt-2 text-secondary" type="button">Volver al inicio de sesión</button>
            </form>
          </div>
        </div>
      </main>`;

    document.getElementById('btnCancelMfa').onclick = () => {
      RifaApi.setPendingMfa(null);
      UI.navigate('/login');
    };

    document.getElementById('mfaVerifyForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnVerifyMfa');
      const errBox = document.getElementById('mfaVerifyErr');
      errBox.classList.add('d-none');
      btn.disabled = true;
      try {
        const res = await RifaApi.call('auth.mfa.verify', {
          mfaToken: pending.mfaToken,
          credential: document.getElementById('mfaVerifyCode').value.trim()
        }, { skipAuth: true, skipStepUp: true });
        RifaApi.setPendingMfa(null);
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

  async function renderSecurityPage(UI) {
    const session = RifaApi.getSession();
    if (!session) return UI.navigate('/login');
    UI.applyPlatformShell();
    UI.renderHeader({ mode: 'admin', isPlatformOwner: session.user?.platform_role === 'owner' });
    UI.renderFooter({ mode: 'platform' });
    UI.showSpinner();

    try {
      const st = await RifaApi.call('auth.security.status');
      UI.$app.innerHTML = `
        <main class="simple-page py-5">
          <div class="container">
            <div class="row justify-content-center">
              <div class="col-lg-9">
                <section class="panel-card p-4 p-lg-5">
                  <div class="d-flex justify-content-between align-items-start flex-wrap gap-3">
                    <div>
                      <span class="eyebrow">SEGURIDAD DE CUENTA</span>
                      <h1 class="display-6 fw-bold mt-2">MFA, contraseña y sesiones</h1>
                      <p class="text-secondary mb-0">${UI.esc(st.email)}</p>
                    </div>
                    <span class="badge rounded-pill ${st.mfaEnabled ? 'text-bg-success' : 'text-bg-secondary'} px-3 py-2">${st.mfaEnabled ? 'MFA ACTIVO' : 'MFA INACTIVO'}</span>
                  </div>

                  <div class="row g-3 mt-3">
                    <div class="col-md-4"><div class="mfa-status-tile"><small>Autenticador</small><strong>${st.mfaEnabled ? 'Protegido con TOTP' : 'Solo contraseña'}</strong></div></div>
                    <div class="col-md-4"><div class="mfa-status-tile"><small>Recuperación</small><strong>${st.mfaEnabled ? st.recoveryRemaining + ' códigos' : 'No generados'}</strong></div></div>
                    <div class="col-md-4"><div class="mfa-status-tile"><small>Sesión y Step-Up</small><strong>15 min inact. · ${st.stepUpMinutes} min Step-Up</strong></div></div>
                  </div>

                  ${!st.mfaEnabled ? `
                    <a class="btn btn-success btn-lg rounded-pill mt-4" href="/mfa/configurar" data-link><i class="bi bi-shield-plus me-2"></i>Activar MFA ahora</a>
                  ` : `
                    <hr class="my-4" />
                    <h2 class="h5 fw-bold">Regenerar códigos de recuperación</h2>
                    <form id="regenForm" class="row g-2 align-items-end mt-1">
                      <div class="col-md-7"><label class="form-label small">Código actual de 6 dígitos</label><input class="form-control" name="credential" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required /></div>
                      <div class="col-md-5"><button class="btn btn-outline-success w-100 rounded-pill" type="submit">Generar 10 nuevos códigos</button></div>
                    </form>`}

                  <hr class="my-4" />
                  <h2 class="h5 fw-bold">Cambiar contraseña</h2>
                  <p class="small text-secondary">Al cambiarla se revocan todas las sesiones abiertas en otros equipos.</p>
                  <form id="pwdChangeForm" class="row g-2">
                    <div class="col-md-4"><label class="form-label small">Contraseña actual</label><input class="form-control" name="currentPassword" type="password" required /></div>
                    <div class="col-md-4"><label class="form-label small">Nueva contraseña (mín. 10)</label><input class="form-control" name="newPassword" type="password" minlength="10" required /></div>
                    <div class="col-md-4 d-flex align-items-end"><button class="btn btn-success w-100 rounded-pill" type="submit"><i class="bi bi-key me-1"></i>Actualizar clave</button></div>
                  </form>

                  <hr class="my-4" />
                  <h2 class="h5 fw-bold">Cerrar todas las sesiones abiertas</h2>
                  <p class="small text-secondary">Revoca inmediatamente tu acceso en cualquier otro equipo donde hayas olvidado cerrar sesión.</p>
                  <form id="revokeAllForm" class="row g-2 align-items-end">
                    ${st.mfaEnabled
                      ? `<div class="col-md-7"><label class="form-label small">Código actual de 6 dígitos</label><input class="form-control" name="credential" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required /></div>`
                      : `<div class="col-md-7"><label class="form-label small">Contraseña actual</label><input class="form-control" name="password" type="password" required /></div>`}
                    <div class="col-md-5"><button class="btn btn-outline-warning w-100 rounded-pill" type="submit"><i class="bi bi-box-arrow-right me-1"></i>Revocar todas las sesiones</button></div>
                  </form>

                  ${st.mfaEnabled && !st.policyRequired ? `
                    <hr class="my-4" />
                    <details>
                      <summary class="text-danger fw-semibold" style="cursor:pointer">Desactivar MFA</summary>
                      <form id="disableMfaForm" class="row g-2 mt-2">
                        <div class="col-md-5"><input class="form-control" name="password" type="password" placeholder="Contraseña actual" required /></div>
                        <div class="col-md-4"><input class="form-control" name="credential" placeholder="Código MFA" required /></div>
                        <div class="col-md-3"><button class="btn btn-outline-danger w-100" type="submit">Desactivar</button></div>
                      </form>
                    </details>` : ''}
                </section>
              </div>
            </div>
          </div>
        </main>`;

      const regenForm = document.getElementById('regenForm');
      if (regenForm) {
        regenForm.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const res = await RifaApi.call('auth.mfa.regenerate', { credential: new FormData(regenForm).get('credential') });
            renderRecoveryCodes(UI, res.recoveryCodes, () => renderSecurityPage(UI));
          } catch (err) { UI.toast(err.message, true); }
        };
      }

      document.getElementById('pwdChangeForm').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const fd = new FormData(e.target);
          await RifaApi.call('auth.changePassword', {
            currentPassword: fd.get('currentPassword'),
            newPassword: fd.get('newPassword')
          });
          RifaApi.setSession(null);
          UI.toast('Contraseña actualizada. Inicia sesión nuevamente.');
          UI.navigate('/login');
        } catch (err) { UI.toast(err.message, true); }
      };

      document.getElementById('revokeAllForm').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const fd = new FormData(e.target);
          await RifaApi.call('auth.sessions.revoke', {
            credential: fd.get('credential') || '',
            password: fd.get('password') || ''
          });
          RifaApi.setSession(null);
          UI.toast('Todas las sesiones fueron revocadas.');
          UI.navigate('/login');
        } catch (err) { UI.toast(err.message, true); }
      };

      const disForm = document.getElementById('disableMfaForm');
      if (disForm) {
        disForm.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const fd = new FormData(disForm);
            await RifaApi.call('auth.mfa.disable', { password: fd.get('password'), credential: fd.get('credential') });
            UI.toast('MFA desactivado.');
            renderSecurityPage(UI);
          } catch (err) { UI.toast(err.message, true); }
        };
      }
    } catch (err) {
      UI.toast(err.message, true);
      UI.navigate('/login');
    }
  }

  function promptStepUp() {
    return new Promise((resolve) => {
      const modalEl = document.getElementById('stepUpModal');
      const form = document.getElementById('stepUpForm');
      const input = document.getElementById('stepUpCode');
      const errBox = document.getElementById('stepUpError');
      const submitBtn = document.getElementById('stepUpSubmit');
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

      let settled = false;
      input.value = '';
      errBox.classList.add('d-none');
      submitBtn.disabled = false;

      const onHidden = () => {
        modalEl.removeEventListener('hidden.bs.modal', onHidden);
        form.onsubmit = null;
        if (!settled) { settled = true; resolve(false); }
      };
      modalEl.addEventListener('hidden.bs.modal', onHidden);

      form.onsubmit = async (e) => {
        e.preventDefault();
        errBox.classList.add('d-none');
        submitBtn.disabled = true;
        try {
          await RifaApi.call('auth.mfa.stepUp', { credential: input.value.trim() }, { skipStepUp: true });
          settled = true;
          modal.hide();
          resolve(true);
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('d-none');
          submitBtn.disabled = false;
          input.select();
        }
      };

      modal.show();
      setTimeout(() => input.focus(), 250);
    });
  }

  return { renderMfaSetup, renderMfaVerify, renderSecurityPage, promptStepUp };
})();