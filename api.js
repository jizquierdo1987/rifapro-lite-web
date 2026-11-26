window.RifaApi = (function () {
  const SESSION_KEY = 'rifapro_lite_session_v1';
  const SHARD_MAP = {};

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function setSession(data) {
    if (!data) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(data));
  }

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
    } catch (e) {
      throw new Error('La API devolvió una respuesta no válida. Revisa los permisos del Web App.');
    }

    if (!json.ok) {
      if (json.status === 401 && !opts.skipAuth) {
        setSession(null);
      }
      const err = new Error(json.message || 'Ocurrió un error al procesar la solicitud.');
      err.status = json.status || 400;
      err.code = json.code || 'API_ERROR';
      throw err;
    }
    return json.data;
  }

  /**
   * Comprime imágenes en el navegador (máx 1400px, JPEG 0.82) para subir comprobantes
   * en ~1 segundo sin superar límites de Drive/GAS. Los PDF se leen tal cual.
   */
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
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(outMime, 0.82);
    return { fileBase64: dataUrl, mimeType: outMime };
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

  return { getSession, setSession, registerOrgShard, call, fileToOptimizedBase64 };
})();