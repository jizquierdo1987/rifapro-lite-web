window.RifaI18n = (function () {
  const COUNTRIES = {
    EC: {
      code: 'EC', name: 'Ecuador', currency: 'USD', locale: 'es-EC', language: 'es',
      phonePrefix: '+593', timezone: 'America/Guayaquil', idMode: 'EC_CEDULA_RUC',
      decimals: 2, docLabel: 'Cédula / RUC', docPlaceholder: '10 o 13 dígitos',
      regionLabel: 'Provincia', cityLabel: 'Ciudad',
      paymentHint: 'Transferencia bancaria, Deuna'
    },
    CO: {
      code: 'CO', name: 'Colombia', currency: 'COP', locale: 'es-CO', language: 'es',
      phonePrefix: '+57', timezone: 'America/Bogota', idMode: 'GENERIC_ID',
      decimals: 0, docLabel: 'Cédula de Ciudadanía / NIT', docPlaceholder: 'Ej. 1020304050',
      regionLabel: 'Departamento', cityLabel: 'Municipio / Ciudad',
      paymentHint: 'Nequi, Daviplata, Bancolombia, Llave Bre-B'
    },
    PE: {
      code: 'PE', name: 'Perú', currency: 'PEN', locale: 'es-PE', language: 'es',
      phonePrefix: '+51', timezone: 'America/Lima', idMode: 'GENERIC_ID',
      decimals: 2, docLabel: 'DNI / CE / RUC', docPlaceholder: '8 a 11 dígitos',
      regionLabel: 'Departamento', cityLabel: 'Distrito / Ciudad',
      paymentHint: 'Yape, Plin, BCP, Interbank'
    },
    MX: {
      code: 'MX', name: 'México', currency: 'MXN', locale: 'es-MX', language: 'es',
      phonePrefix: '+52', timezone: 'America/Mexico_City', idMode: 'GENERIC_ID',
      decimals: 2, docLabel: 'CURP / INE / RFC', docPlaceholder: 'Identificación oficial',
      regionLabel: 'Estado', cityLabel: 'Municipio / Alcaldía',
      paymentHint: 'Transferencia SPEI, OXXO'
    },
    BR: {
      code: 'BR', name: 'Brasil', currency: 'BRL', locale: 'pt-BR', language: 'pt',
      phonePrefix: '+55', timezone: 'America/Sao_Paulo', idMode: 'BR_CPF_CNPJ',
      decimals: 2, docLabel: 'CPF ou CNPJ', docPlaceholder: '000.000.000-00',
      regionLabel: 'Estado (UF)', cityLabel: 'Cidade',
      paymentHint: 'PIX (Chave PIX / QR Code)'
    },
    CL: {
      code: 'CL', name: 'Chile', currency: 'CLP', locale: 'es-CL', language: 'es',
      phonePrefix: '+56', timezone: 'America/Santiago', idMode: 'GENERIC_ID',
      decimals: 0, docLabel: 'RUT', docPlaceholder: 'Ej. 12345678-9',
      regionLabel: 'Región', cityLabel: 'Comuna / Ciudad',
      paymentHint: 'CuentaRUT, Transferencia bancaria'
    },
    US: {
      code: 'US', name: 'Estados Unidos', currency: 'USD', locale: 'es-US', language: 'es',
      phonePrefix: '+1', timezone: 'America/New_York', idMode: 'GENERIC_ID',
      decimals: 2, docLabel: 'ID / Documento', docPlaceholder: 'Número de documento',
      regionLabel: 'Estado', cityLabel: 'Ciudad',
      paymentHint: 'Zelle, Venmo, Cash App, Transferencia'
    }
  };

  const DICT = {
    es: {
      navTickets: 'Boletos', navHow: 'Cómo comprar', navWinners: 'Ganadores',
      navLookup: 'Consultar mis boletos', navBuy: 'Comprar', navHome: 'Inicio',
      buyTickets: 'Comprar boletos', lookupBtn: 'Consultar mis boletos',
      trustVerified: 'Pagos verificados', trustUnique: 'Números únicos', trustHistory: 'Historial público',
      mainPrize: 'PREMIO PRINCIPAL', progressKicker: 'Avance de la actividad',
      soldLabel: 'vendido', progressNote: 'El avance se calcula únicamente con pagos confirmados.',
      quickBuy: 'Compra rápida', choosePkg: 'Elige tu paquete',
      choosePkgSub: 'Los números quedan protegidos temporalmente mientras completas tu pago.',
      ticketSing: 'BOLETO', ticketPlur: 'BOLETOS', perNumber: 'por número',
      btnBuy: 'Comprar', btnChoose: 'Elegir números', btnMix: 'Comprar / elegir',
      customQty: 'Cantidad personalizada', continueBtn: 'Continuar',
      prizesKicker: 'Premios', prizesTitle: 'Conoce todos los detalles',
      instantKicker: 'Premios instantáneos', instantTitle: 'Tu boleto puede premiarte al instante',
      instantSub: 'Los números fueron generados y sellados con SHA-256 antes de abrir ventas.',
      wonCount: 'ganados', totalInstant: 'números premiados',
      howKicker: 'Cómo comprar', howTitle: 'Tres pasos y listo',
      step1Title: 'Elige tus boletos', step1Copy: 'Selecciona un paquete, cantidad libre o escoge tus números favoritos.',
      step2Title: 'Completa tus datos y paga', step2Copy: 'Usa transferencia bancaria, billetera local o enlace de pago habilitado.',
      step3Title: 'Consulta tus números', step3Copy: 'Tras aprobarse el pago, verifica tus boletos con tu correo y últimos 4 dígitos.',
      lookupKicker: 'Tus compras', lookupTitle: 'Consulta tus boletos',
      lookupCopy: 'Solo se muestran boletos pagados y confirmados.',
      emailLabel: 'Correo electrónico', last4Label: 'Últimos 4 de tu documento',
      recentWinnersKicker: 'Confianza y transparencia', recentWinnersTitle: 'Ganadores anteriores',
      fullHistory: 'Ver historial completo', noWinnersYet: 'Los ganadores publicados aparecerán aquí automáticamente.',
      backToPackages: 'Volver a paquetes', checkoutTitle: 'Finalizar pedido',
      checkoutSub: 'Completa tus datos para reservar tus números de forma segura.',
      yourNumbers: 'Tus números', autoMode: 'Todo automático', manualMode: 'Elegir / combinar',
      randomFill: 'Completar al azar', clearSel: 'Limpiar', prev: 'Anteriores', next: 'Siguientes',
      searchNum: 'Buscar número', go: 'Ir',
      buyerData: 'Datos del comprador', firstName: 'Nombres', lastName: 'Apellidos',
      address: 'Dirección', whatsapp: 'Teléfono con WhatsApp',
      paymentMethod: 'Método de pago', yourOrder: 'Tu pedido',
      pkgLabel: 'Paquete', qtyLabel: 'Cantidad', totalLabel: 'Total',
      termsText: 'Confirmo que mis datos son correctos y acepto las condiciones de esta actividad.',
      ctaReserve: 'Crear reserva y ver datos de pago', processing: 'Procesando…',
      orderStatusKicker: 'Estado de la compra', copyNumbers: 'Copiar números', copied: 'Copiado',
      uploadTitle: 'Registrar comprobante', uploadRef: 'Referencia o número de operación',
      uploadFile: 'Comprobante (imagen o PDF, máx. 4 MB)', uploadBtn: 'Enviar comprobante',
      notifyWa: 'Notificar por WhatsApp', timeRemaining: 'Tiempo restante de reserva',
      helpSmall: '¿Necesitas ayuda?', helpStrong: 'Escríbenos',
      stPending: 'Reserva creada', stUploaded: 'Comprobante en revisión', stPaid: 'Pago aprobado',
      stCancelled: 'Pedido cancelado', stExpired: 'Reserva vencida'
    },
    pt: {
      navTickets: 'Bilhetes', navHow: 'Como comprar', navWinners: 'Ganhadores',
      navLookup: 'Consultar meus números', navBuy: 'Comprar', navHome: 'Início',
      buyTickets: 'Comprar bilhetes', lookupBtn: 'Consultar meus números',
      trustVerified: 'Pagamentos verificados', trustUnique: 'Números únicos', trustHistory: 'Histórico público',
      mainPrize: 'PRÊMIO PRINCIPAL', progressKicker: 'Progresso da campanha',
      soldLabel: 'vendido', progressNote: 'O progresso considera apenas pagamentos confirmados.',
      quickBuy: 'Compra rápida', choosePkg: 'Escolha seu pacote',
      choosePkgSub: 'Seus números ficam protegidos temporariamente enquanto você conclui o pagamento.',
      ticketSing: 'BILHETE', ticketPlur: 'BILHETES', perNumber: 'por número',
      btnBuy: 'Comprar', btnChoose: 'Escolher números', btnMix: 'Comprar / escolher',
      customQty: 'Quantidade personalizada', continueBtn: 'Continuar',
      prizesKicker: 'Prêmios', prizesTitle: 'Confira todos os detalhes',
      instantKicker: 'Prêmios instantâneos', instantTitle: 'Seu bilhete pode premiar na hora',
      instantSub: 'Os números foram gerados e selados com SHA-256 antes do início das vendas.',
      wonCount: 'ganhos', totalInstant: 'números premiados',
      howKicker: 'Como comprar', howTitle: 'Três passos simples',
      step1Title: 'Escolha seus bilhetes', step1Copy: 'Selecione um pacote, quantidade livre ou escolha seus números favoritos.',
      step2Title: 'Preencha seus dados e pague', step2Copy: 'Pague via PIX, transferência bancária ou link habilitado pelo organizador.',
      step3Title: 'Consulte seus números', step3Copy: 'Após a aprovação, consulte seus bilhetes com seu e-mail e os 4 últimos dígitos.',
      lookupKicker: 'Suas compras', lookupTitle: 'Consulte seus bilhetes',
      lookupCopy: 'Apenas bilhetes pagos e confirmados são exibidos.',
      emailLabel: 'E-mail', last4Label: '4 últimos dígitos do CPF/CNPJ',
      recentWinnersKicker: 'Confiança e transparência', recentWinnersTitle: 'Ganhadores anteriores',
      fullHistory: 'Ver histórico completo', noWinnersYet: 'Os ganhadores publicados aparecerão aqui automaticamente.',
      backToPackages: 'Voltar aos pacotes', checkoutTitle: 'Finalizar pedido',
      checkoutSub: 'Preencha seus dados para reservar seus números com segurança.',
      yourNumbers: 'Seus números', autoMode: 'Aleatório automático', manualMode: 'Escolher / combinar',
      randomFill: 'Completar aleatório', clearSel: 'Limpar', prev: 'Anteriores', next: 'Próximos',
      searchNum: 'Buscar número', go: 'Ir',
      buyerData: 'Dados do comprador', firstName: 'Nome', lastName: 'Sobrenome',
      address: 'Endereço', whatsapp: 'WhatsApp',
      paymentMethod: 'Forma de pagamento', yourOrder: 'Seu pedido',
      pkgLabel: 'Pacote', qtyLabel: 'Quantidade', totalLabel: 'Total',
      termsText: 'Confirmo que meus dados estão corretos e aceito as regras desta campanha.',
      ctaReserve: 'Reservar e ver dados de pagamento', processing: 'Processando…',
      orderStatusKicker: 'Status da compra', copyNumbers: 'Copiar números', copied: 'Copiado',
      uploadTitle: 'Enviar comprovante', uploadRef: 'Código / ID da transação PIX ou transferência',
      uploadFile: 'Comprovante (imagem ou PDF, máx. 4 MB)', uploadBtn: 'Enviar comprovante',
      notifyWa: 'Avisar no WhatsApp', timeRemaining: 'Tempo restante da reserva',
      helpSmall: 'Precisa de ajuda?', helpStrong: 'Fale conosco',
      stPending: 'Reserva criada', stUploaded: 'Comprovante em análise', stPaid: 'Pagamento aprovado',
      stCancelled: 'Pedido cancelado', stExpired: 'Reserva expirada'
    }
  };

  function getCountry(code) {
    return COUNTRIES[String(code || 'EC').toUpperCase()] || COUNTRIES.EC;
  }

  function getLang(org) {
    const lang = org?.language || org?.brand?.language || getCountry(org?.country_code).language;
    return DICT[lang] ? lang : 'es';
  }

  function t(org, key) {
    const lang = getLang(org);
    return (DICT[lang] && DICT[lang][key]) || DICT.es[key] || key;
  }

  function formatMoney(amount, currency, countryCode) {
    const c = getCountry(countryCode);
    const curr = String(currency || c.currency || 'USD').toUpperCase();
    const zeroDec = ['COP', 'CLP', 'PYG', 'CRC'].includes(curr);
    try {
      return new Intl.NumberFormat(c.locale || 'es-EC', {
        style: 'currency',
        currency: curr,
        minimumFractionDigits: zeroDec ? 0 : 2,
        maximumFractionDigits: zeroDec ? 0 : 2
      }).format(Number(amount || 0));
    } catch (_) {
      return `${curr} ${Number(amount || 0).toFixed(zeroDec ? 0 : 2)}`;
    }
  }

  function contrastFor(hex) {
    const value = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return '#08110c';
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return ((r * 299 + g * 587 + b * 114) / 1000) >= 150 ? '#08110c' : '#ffffff';
  }

  function getEmbeddableVideo(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) return { embeddable: false, url: '' };
    const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (yt) return { embeddable: true, url, embedUrl: `https://www.youtube.com/embed/${yt[1]}` };
    const vm = url.match(/vimeo\.com\/(\d+)/);
    if (vm) return { embeddable: true, url, embedUrl: `https://player.vimeo.com/video/${vm[1]}` };
    return { embeddable: false, url };
  }

  return { COUNTRIES, getCountry, getLang, t, formatMoney, contrastFor, getEmbeddableVideo };
})();