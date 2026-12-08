/* ============================================================
   HALID SHOP — pdf.js
   Génération des rapports PDF (journalier / hebdomadaire / période).
   Dépend de jsPDF (UMD) + éventuellement jspdf-autotable.
   API :
     ShopPDF.daily({ ... })      -> rapport journalier
     ShopPDF.period({ ... })     -> rapport sur une période (hebdo, mensuel…)
     ShopPDF.list(...)           -> rapport tabulaire de plusieurs rapports
   Toutes les méthodes retournent le document jsPDF (pour .save()/.output()).
   ============================================================ */
(function () {
  'use strict';

  const RED = [237, 28, 36];
  const DARK = [28, 36, 52];
  const GREY = [107, 114, 128];
  const LINE = [230, 232, 238];

  function jspdf() {
    const ctor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!ctor) throw new Error('jsPDF est introuvable : vérifiez que le script est bien chargé.');
    return ctor;
  }

  /* Les polices standard de jsPDF (Helvetica/WinAnsi) ne savent pas afficher
     certains caractères Unicode. Sans cette normalisation, « 250 000 » sort en
     « 250 /000 » (l'espace fine insécable de fr-FR), le signe moins « − » en
     guillemet, et la flèche « → » en « !' ». */
  const txt = s => String(s == null ? '' : s)
    .replace(/[\u00A0\u202F\u2009]/g, ' ')   // espaces insécables / fines
    .replace(/\u2212/g, '-')                 // signe moins mathématique
    .replace(/\u2192/g, '->')                // flèche
    .replace(/[\u2018\u2019]/g, "'")         // apostrophes typographiques
    .replace(/[\u201C\u201D]/g, '"')         // guillemets typographiques
    .replace(/\u2026/g, '...');              // points de suspension

  const fmtMoney = (n, cur) => {
    const digits = Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    // Séparateur de milliers en espace simple, directement lisible en PDF.
    return txt(digits.replace(/[\u00A0\u202F\u2009]/g, ' ')) + (cur ? ' ' + cur : '');
  };

  const fmtDateLong = s => {
    try {
      return new Date(String(s).slice(0, 10) + 'T00:00:00')
        .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return String(s); }
  };

  /* Logo du propriétaire, chargé une fois puis réutilisé.
     Forme attendue : { dataUrl, width, height } ou null. */
  let LOGO = null;
  function setLogo(logo) { LOGO = logo || null; }

  /** En-tête commun : logo, titre, boutique, auteur, période. */
  function header(doc, o) {
    const W = doc.internal.pageSize.getWidth();
    const BAND = 34;

    doc.setFillColor(...RED);
    doc.rect(0, 0, W, BAND, 'F');

    // --- Logo (à gauche) ---
    let logoDrawn = false;
    if (LOGO && LOGO.dataUrl) {
      try {
        const h = 13;
        const ratio = LOGO.width && LOGO.height ? LOGO.width / LOGO.height : 2;
        const w = Math.min(ratio * h, 62);
        doc.addImage(LOGO.dataUrl, 'PNG', 14, 5, w, h);
        logoDrawn = true;
      } catch (e) { /* repli sur le texte */ }
    }

    doc.setTextColor(255, 255, 255);
    if (!logoDrawn) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('HALID SHOP', 14, 15);
    }

    // --- Boutique, sous le logo (jamais de chevauchement) ---
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(txt(o.shopLabel), 14, logoDrawn ? 29 : 23);

    // --- Mentions à droite ---
    doc.setFontSize(8);
    doc.text(txt('Document généré le ' + new Date().toLocaleString('fr-FR')), W - 14, 13, { align: 'right' });
    doc.text(txt('Rapport ' + (o.kind || 'periodique')), W - 14, 20, { align: 'right' });

    // --- Titre du rapport ---
    let y = BAND + 12;
    doc.setTextColor(...DARK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(txt(o.title || 'Rapport'), 14, y);

    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...GREY);
    doc.text(txt(o.period), 14, y);

    if (o.author) {
      y += 5;
      doc.text(txt('Établi par : ' + o.author), 14, y);
    }
    return y + 8;
  }

  /** Ligne « libellé … valeur ». */
  function row(doc, y, label, value, opts = {}) {
    const W = doc.internal.pageSize.getWidth();
    if (opts.fill) {
      doc.setFillColor(248, 249, 251);
      doc.rect(14, y - 5, W - 28, 9, 'F');
    }
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.bold ? 10 : 9.5);
    doc.setTextColor(...(opts.bold ? DARK : GREY));
    doc.text(txt(label), 16, y);
    doc.setTextColor(...DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(txt(value), W - 16, y, { align: 'right' });
    doc.setDrawColor(...LINE);
    doc.line(14, y + 3.5, W - 14, y + 3.5);
    return y + 10;
  }

  function sectionTitle(doc, y, text) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...RED);
    doc.text(txt(text.toUpperCase()), 14, y);
    return y + 6;
  }

  /** Pied de page + numérotation, appliqué à toutes les pages. */
  function footer(doc, o) {
    const pages = doc.internal.getNumberOfPages();
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(...LINE);
      doc.line(14, H - 16, W - 14, H - 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...GREY);
      doc.text(txt('Halid Shop - ' + (o.shopLabel || '')), 14, H - 10);
      doc.text('Page ' + i + ' / ' + pages, W - 14, H - 10, { align: 'right' });
    }
  }

  /**
   * Rapport sur une période (couvre journalier ET hebdomadaire).
   * @param {object} o
   *   shopId, shopLabel, kind ('journalier'|'hebdomadaire'|'période'),
   *   title, dateFrom, dateTo, author,
   *   totals: { entrees:{FCFA,USD}, sorties:{FCFA,USD}, solde:{FCFA,USD} },
   *   movements: [{ direction, category, amount, currency, reason, movement_date }],
   *   transfers: [{ quantity, unit_type, unit_value, transfer_date, reason }],
   *   reports: [{ type, report_date, full_name, summary }]
   */
  function period(o) {
    const JsPDF = jspdf();
    const doc = new JsPDF({ unit: 'mm', format: 'a4' });

    const periodText = o.dateFrom === o.dateTo
      ? 'Journée du ' + fmtDateLong(o.dateFrom)
      : 'Du ' + fmtDateLong(o.dateFrom) + ' au ' + fmtDateLong(o.dateTo);

    let y = header(doc, {
      shopLabel: o.shopLabel,
      kind: o.kind,
      title: o.title || 'Rapport de gestion',
      period: periodText,
      author: o.author
    });

    // --- Synthèse ---
    y = sectionTitle(doc, y, 'Synthèse');
    const t = o.totals || { entrees: {}, sorties: {}, solde: {} };
    y = row(doc, y, 'Total des entrées (FCFA)', fmtMoney(t.entrees && t.entrees.FCFA, 'FCFA'));
    y = row(doc, y, 'Total des entrées (USD)', fmtMoney(t.entrees && t.entrees.USD, 'USD'));
    y = row(doc, y, 'Total des sorties (FCFA)', fmtMoney(t.sorties && t.sorties.FCFA, 'FCFA'));
    y = row(doc, y, 'Total des sorties (USD)', fmtMoney(t.sorties && t.sorties.USD, 'USD'));
    y += 2;
    y = row(doc, y, 'SOLDE DE CAISSE (FCFA)', fmtMoney(t.solde && t.solde.FCFA, 'FCFA'), { bold: true, fill: true });
    y = row(doc, y, 'SOLDE DE CAISSE (USD)', fmtMoney(t.solde && t.solde.USD, 'USD'), { bold: true, fill: true });
    y += 6;

    // --- Mouvements de caisse ---
    if (o.movements && o.movements.length) {
      y = sectionTitle(doc, y, 'Mouvements de caisse');
      o.movements.forEach(m => {
        if (y > 265) { doc.addPage(); y = 24; }
        const sign = m.direction === 'in' ? '+' : '-';
        const cat = (m.category || '').replace(/_/g, ' ');
        const label = txt(`${m.movement_date} · ${cat}${m.reason ? ' - ' + m.reason : ''}`);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...DARK);
        const wrapped = doc.splitTextToSize(label, 130);
        doc.text(wrapped, 16, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...(m.direction === 'in' ? [16, 185, 129] : RED));
        doc.text(sign + ' ' + fmtMoney(m.amount, m.currency), doc.internal.pageSize.getWidth() - 16, y, { align: 'right' });
        doc.setTextColor(...DARK);
        y += Math.max(6, wrapped.length * 4.5);
      });
      y += 4;
    }

    // --- Paiements nominatifs (personnel / actionnaires) ---
    if (o.payments && o.payments.length) {
      if (y > 240) { doc.addPage(); y = 24; }
      y = sectionTitle(doc, y, 'Paiements au personnel et aux actionnaires');
      o.payments.forEach(p2 => {
        if (y > 268) { doc.addPage(); y = 24; }
        const kind = p2.category === 'actionnaires' ? 'Actionnaire' : 'Personnel';
        y = row(doc, y, `${kind} · ${p2.beneficiary_name}`, fmtMoney(p2.total, p2.currency));
      });
      y += 6;
    }

    // --- Transferts d'unités ---
    if (o.transfers && o.transfers.length) {
      if (y > 250) { doc.addPage(); y = 24; }
      y = sectionTitle(doc, y, 'Transferts d unites (Bulongo -> Mutwanga)');
      o.transfers.forEach(tr => {
        if (y > 270) { doc.addPage(); y = 24; }
        y = row(doc, y,
          `${tr.transfer_date} · ${tr.quantity} x ${tr.unit_type}${tr.reason ? ' - ' + tr.reason : ''}`,
          fmtMoney(tr.quantity * (tr.unit_value || 0), 'FCFA'));
      });
      const totalQty = o.transfers.reduce((s, x) => s + (x.quantity || 0), 0);
      const totalVal = o.transfers.reduce((s, x) => s + x.quantity * (x.unit_value || 0), 0);
      y = row(doc, y, 'TOTAL TRANSFERE', `${totalQty} unites · ${fmtMoney(totalVal, 'FCFA')}`, { bold: true, fill: true });
      y += 6;
    }

    // --- Manquants / pertes ---
    if (o.shortages && o.shortages.length) {
      if (y > 240) { doc.addPage(); y = 24; }
      y = sectionTitle(doc, y, 'Manquants et pertes constatés');
      o.shortages.forEach(sh => {
        if (y > 265) { doc.addPage(); y = 24; }
        const qty = sh.kind === 'unites'
          ? sh.quantity + ' unite(s)'
          : fmtMoney(sh.amount, sh.currency);
        const line = `${sh.shortage_date} · ${qty} - ${sh.justification}`;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...DARK);
        const wrapped = doc.splitTextToSize(txt(line), 165);
        doc.text(wrapped, 16, y);
        y += Math.max(6, wrapped.length * 4.5);
      });
      const totU = o.shortages.filter(x => x.kind === 'unites').reduce((a, b) => a + (b.quantity || 0), 0);
      const totF = o.shortages.filter(x => x.kind !== 'unites' && x.currency === 'FCFA').reduce((a, b) => a + (b.amount || 0), 0);
      y = row(doc, y, 'TOTAL MANQUANTS', `${totU} unite(s) · ${fmtMoney(totF, 'FCFA')}`, { bold: true, fill: true });
      y += 6;
    }

    // --- Rapports saisis ---
    if (o.reports && o.reports.length) {
      if (y > 240) { doc.addPage(); y = 24; }
      y = sectionTitle(doc, y, 'Rapports saisis sur la période');
      o.reports.forEach(r => {
        if (y > 270) { doc.addPage(); y = 24; }
        y = row(doc, y,
          `${r.report_date} · ${r.type_label || r.type}${r.full_name ? ' · ' + r.full_name : ''}`,
          txt(r.summary));
      });
      y += 6;
    }

    // --- Signatures ---
    if (y > 240) { doc.addPage(); y = 24; }
    y = sectionTitle(doc, y, 'Validation');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...GREY);
    doc.text(txt('Établi par : ' + (o.author || '-')), 16, y + 4);
    doc.text('Vu par (responsable) : ______________________', 16, y + 18);
    doc.text('Signature & cachet : ______________________', 16, y + 32);

    footer(doc, { shopLabel: o.shopLabel });
    return doc;
  }

  /** Raccourci : rapport d'une seule journée. */
  function daily(o) {
    return period(Object.assign({}, o, { kind: 'journalier' }));
  }

  /** Rapport tabulaire listant plusieurs rapports (liste imprimable). */
  function list(o) {
    const JsPDF = jspdf();
    const doc = new JsPDF({ unit: 'mm', format: 'a4' });
    let y = header(doc, {
      shopLabel: o.shopLabel,
      kind: 'liste',
      title: o.title || 'Liste des rapports',
      period: o.period || '',
      author: o.author
    });

    const W = doc.internal.pageSize.getWidth();
    const cols = [
      { t: 'Date', w: 26 },
      { t: 'Type', w: 40 },
      { t: 'Auteur', w: 48 },
      { t: 'Boutique', w: 32 },
      { t: 'Résumé', w: W - 28 - 26 - 40 - 48 - 32 }
    ];

    doc.setFillColor(241, 243, 248);
    doc.rect(14, y - 5, W - 28, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK);
    let x = 16;
    cols.forEach(c => { doc.text(c.t, x, y); x += c.w; });
    y += 9;

    (o.rows || []).forEach(r => {
      if (y > 270) { doc.addPage(); y = 24; }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...DARK);
      x = 16;
      [r.date, r.type, r.author, r.shop, r.summary].forEach((v, i) => {
        const cell = doc.splitTextToSize(txt(v), cols[i].w - 3)[0] || '';
        doc.text(cell, x, y);
        x += cols[i].w;
      });
      doc.setDrawColor(...LINE);
      doc.line(14, y + 3, W - 14, y + 3);
      y += 8;
    });

    footer(doc, { shopLabel: o.shopLabel });
    return doc;
  }

  window.ShopPDF = { period, daily, list, setLogo };
})();
