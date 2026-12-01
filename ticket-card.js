window.RifaTicketCard = (function () {
  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function normTk(v) {
    const d = String(v || '').replace(/\D/g, '');
    return d ? String(Number(d)) : String(v || '').trim();
  }

  function download(data) {
    const orgName = String(data.orgName || 'Organizador');
    const raffleTitle = String(data.raffleTitle || 'Actividad');
    const orderCode = String(data.orderCode || '');
    const totalLabel = String(data.totalLabel || '');
    const paidDate = data.paidAt ? new Date(data.paidAt).toLocaleString() : new Date().toLocaleString();
    const tickets = Array.isArray(data.tickets) ? data.tickets : [];
    const instantWins = Array.isArray(data.instantWins) ? data.instantWins : [];
    const primary = data.primaryColor || '#28d17c';
    const isPt = data.lang === 'pt';

    const winSet = new Set(instantWins.map((w) => normTk(w.ticketDisplay)));
    const hasWins = instantWins.length > 0;
    const winOffset = hasWins ? 92 : 0;

    const cols = 5;
    const rows = Math.max(1, Math.ceil(Math.min(tickets.length, 60) / cols));
    const width = 1080;
    const height = Math.max(660, 460 + winOffset + rows * 68 + 110);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0a120e');
    grad.addColorStop(1, '#122019');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    drawRoundRect(ctx, 32, 32, width - 64, height - 64, 28);
    ctx.fillStyle = '#101b15';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = hasWins ? '#facc15' : primary;
    ctx.stroke();

    drawRoundRect(ctx, 32, 32, width - 64, 128, 28);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.fillStyle = '#101b15';
    ctx.fillRect(32, 132, width - 64, 28);

    const headerTextColor = window.RifaI18n.contrastFor(primary);
    ctx.fillStyle = headerTextColor;
    ctx.font = '800 38px Inter, system-ui, sans-serif';
    ctx.fillText(orgName.slice(0, 32), 72, 102);

    const badgeText = isPt ? 'PAGAMENTO APROVADO' : 'PAGO CONFIRMADO';
    ctx.font = '800 20px Inter, system-ui, sans-serif';
    const bw = ctx.measureText(badgeText).width + 38;
    drawRoundRect(ctx, width - 72 - bw, 68, bw, 46, 23);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    ctx.fillStyle = headerTextColor;
    ctx.fillText(badgeText, width - 72 - bw + 19, 98);

    ctx.fillStyle = '#9eb3a6';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText((isPt ? 'CAMPANHA' : 'ACTIVIDAD').toUpperCase(), 72, 204);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px Inter, system-ui, sans-serif';
    ctx.fillText(raffleTitle.slice(0, 44), 72, 248);

    drawRoundRect(ctx, 72, 278, width - 144, 108, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    const colsMeta = [
      [isPt ? 'PEDIDO' : 'PEDIDO', orderCode || '—'],
      [isPt ? 'QUANTIDADE' : 'BOLETOS', String(tickets.length)],
      [isPt ? 'TOTAL' : 'TOTAL', totalLabel || '—']
    ];
    colsMeta.forEach((item, idx) => {
      const mx = 100 + idx * 315;
      ctx.fillStyle = '#9eb3a6';
      ctx.font = '700 17px Inter, system-ui, sans-serif';
      ctx.fillText(item[0], mx, 316);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 26px Inter, system-ui, sans-serif';
      ctx.fillText(item[1], mx, 356);
    });

    if (hasWins) {
      drawRoundRect(ctx, 72, 404, width - 144, 72, 16);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();

      const winNums = instantWins.map((w) => '#' + w.ticketDisplay).join(', ');
      const winTitle = (isPt ? 'PRÊMIO INSTANTÂNEO GANHO: ' : '¡PREMIO INSTANTÁNEO GANADO! ') + winNums;
      ctx.fillStyle = '#fde047';
      ctx.font = '800 22px Inter, system-ui, sans-serif';
      ctx.fillText(winTitle.slice(0, 62), 96, 448);
    }

    const numTitleY = 434 + winOffset;
    ctx.fillStyle = primary;
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.fillText(isPt ? 'SEUS NÚMEROS CONFIRMADOS' : 'TUS NÚMEROS CONFIRMADOS', 72, numTitleY);

    const chipW = 176;
    const chipH = 52;
    const gapX = 14;
    const gapY = 14;
    const visibleTickets = tickets.slice(0, 60);
    visibleTickets.forEach((tk, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 72 + col * (chipW + gapX);
      const y = (numTitleY + 22) + row * (chipH + gapY);
      const isWinner = winSet.has(normTk(tk));

      drawRoundRect(ctx, x, y, chipW, chipH, 12);
      ctx.fillStyle = isWinner ? '#facc15' : 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isWinner ? '#fef08a' : primary;
      ctx.stroke();

      ctx.fillStyle = isWinner ? '#1c1302' : '#ffffff';
      ctx.font = isWinner ? '900 24px ui-monospace, Menlo, monospace' : '800 26px ui-monospace, Menlo, monospace';
      const label = (isWinner ? '★ #' : '#') + String(tk);
      const tw = ctx.measureText(label).width;
      ctx.fillText(label, x + (chipW - tw) / 2, y + 35);
    });

    if (tickets.length > 60) {
      ctx.fillStyle = '#9eb3a6';
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillText(`+ ${tickets.length - 60} números adicionales en el pedido ${orderCode}`, 72, height - 108);
    }

    ctx.fillStyle = '#9eb3a6';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText(`${isPt ? 'Confirmado em' : 'Confirmado'}: ${paidDate}  ·  ${window.location.hostname}`, 72, height - 62);

    const a = document.createElement('a');
    a.download = `boleto-${orderCode || 'rifa'}.png`;
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return { download };
})();