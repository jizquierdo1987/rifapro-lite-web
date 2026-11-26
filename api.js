window.RifaApi = (function () {
  const SESSION_KEY = 'rifapro_lite_session_v2';
  const PENDING_MFA_KEY = 'rifapro_lite_pending_mfa_v1';
  const IDLE_LIMIT_MS = 15 * 60 * 1000; // 15 min de inactividad en navegador
  const SHARD_MAP = {};

  // Limpia la sesión antigua guardada en localStorage (v1)
  try { localStorage.removeItem('rifapro_lite_session_v1'); } catch (_) {}

  let idleTimer = null;

  function getSession() {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  function setSession(data) {
    if (!data) {
      sessionStorage.removeItem(SESSION_KEY);
      stopIdleWatch();
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
      resetIdleWatch();
    }
  }

  function getPendingMfa() {
    try {
      return JSON.parse(sessionStorage.getItem(PENDING_MFA_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  function setPendingMfa(data) {
    if (!data) sessionStorage.removeItem(PENDING_MFA_KEY);
    else sessionStorage.setItem(PENDING_MFA_KEY, JSON.stringify(data));
  }

  function stopIdleWatch() {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
  }

  function resetIdleWatch() {
    stopIdleWatch();
    if (!getSession()) return;
    idleTimer = setTimeout(async () => {
      const active = getSession();
      if (!active) return;
      try { await call('auth.logout', {}, { skipStepUp: true }); } catch (_) {}
      setSession(null);
      if (window.RifaUI) {
        window.RifaUI.toast('Sesión cerrada automáticamente por 15 min de inactividad.', true);
        if (/^\/(admin|platform|seguridad)/.test(window.location.pathname)) {
          window.RifaUI.navigate('/login');
        }
      }
    }, IDLE_LIMIT_MS);
  }

  ['click', 'keydown', 'mousemove', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, () => { if (getSession()) resetIdleWatch(); }, { passive: true });
  });
  if (getSession()) resetIdleWatch();

  function registerOrgShard(orgSlug, shardUrl) {
    if (orgSlug && shardUrl && /^https:\/\//i.test(shardUrl)) {
      SHARD_MAP[orgSlug] = shardUrl;
    }
  }

  async function call(action, payload = {}, opts = {}) {
    const session = getSession();
    const token = opts.skipAuth ? '' : (session?.token || '');
    const shardUrl = (payload?.orgSlug && SHARD_MAP[payload.orgSlug]) || opts.apiUrl;
    const endpoint = shardUrl || window.RIFAPRO_CONFIG.API_BASE_URL;

    if (!endpoint || endpoint.includes('PEGA_AQUI_TU_ID')) {
      throw new Error('Configura API_BASE_URL en config.js con tu URL /exec de Apps Script.');
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, payload })
    });

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (_) {
      throw new Error('La API devolvió una respuesta no válida. Revisa el despliegue del Web App.');
    }

    if (!json.ok) {
      // Interceptar Step-Up MFA (428) y reintentar automáticamente tras confirmar 6 dígitos
      if (json.status === 428 && json.code === 'STEP_UP_REQUIRED' && !opts.skipStepUp && !opts._retriedStepUp && window.RifaMfaUI) {
        const confirmed = await window.RifaMfaUI.promptStepUp();
        if (confirmed) {
          return call(action, payload, { ...opts, _retriedStepUp: true });
        }
        throw new Error('Acción cancelada: se requiere confirmación MFA.');
      }

      if (json.status === 403 && json.code === 'MFA_SETUP_REQUIRED' && window.RifaUI) {
        window.RifaUI.toast(json.message, true);
        window.RifaUI.navigate('/seguridad');
      }

      if (json.status === 401 && !opts.skipAuth) {
        setSession(null);
      }
      const err = new Error(json.message || 'Ocurrió un error al procesar la solicitud.');
      err.status = json.status || 400;
      err.code = json.code || 'API_ERROR';
      throw err;
    }

    if (session) resetIdleWatch();
    return json.data;
  }

  async function fileToOptimizedBase64(file) {
    if (!file) throw new Error('Selecciona un archivo.');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      throw new Error('Solo se permiten imágenes JPG, PNG, WEBP o documentos PDF.');
    }
    if (file.type === 'application/pdf') {
      if (file.size > 3.8 * 1024 * 1024) throw new Error('El PDF supera el límite de 3.8 MB.');
      const dataUrl = await readAsDataUrl(file);
      return { fileBase64: dataUrl, mimeType: 'application/pdf' };
    }
    const img = await loadImage(file);
    const maxDim = 1400;
    let w = img.width;
    let h = img.height;
    if (w > maxDim || h > maxDim) {
      if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
      else { w = Math.round((w * maxDim) / h); h = maxDim; }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    return { fileBase64: canvas.toDataURL(outMime, 0.82), mimeType: outMime };
  }

  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagen no válida.')); };
      img.src = url;
    });
  }

  return { getSession, setSession, getPendingMfa, setPendingMfa, registerOrgShard, call, fileToOptimizedBase64 };
})();