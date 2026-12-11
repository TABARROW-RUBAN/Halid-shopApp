/* ============================================================
   HALID SHOP — report-wizard.js
   Assistant de rapport en étapes (Unités / Airtel Money)
   + fiche détail d'un rapport. Partagé par app.html et worker.html.
   API : ReportWizard.open({user, onSaved}) · .detail(id) · .summary(report) · .label(type)
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Styles ---------- */
  const st = document.createElement('style');
  st.textContent = `
  /* Police et taille IDENTIQUES au reste de l'application : l'assistant ne
     doit pas donner l'impression d'être « un autre logiciel ». (Défaut
     signalé : « cet espace utilise une autre taille de police ».) */
  .rw{position:fixed;inset:0;z-index:2000;background:#f1f3f8;display:flex;flex-direction:column;
      font-family:'Segoe UI',system-ui,-apple-system,sans-serif;font-size:16px;line-height:1.45;
      color:#1c2434;animation:rwIn .25s;-webkit-text-size-adjust:100%}
  @keyframes rwIn{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
  .rw-head{background:linear-gradient(160deg,#ed1c24,#c4151c);color:#fff;padding:calc(10px + env(safe-area-inset-top)) 16px 18px;flex:none}
  .rw-top{display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:1rem}
  .rw-x{background:rgba(255,255,255,.2);border:0;color:#fff;width:36px;height:36px;border-radius:50%}
  .rw-steps{display:flex;align-items:center;margin:14px 2px 10px}
  .rw-dot{width:28px;height:28px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:.75rem;font-weight:800;background:rgba(255,255,255,.22);color:#fff;transition:.25s}
  .rw-dot.done{background:#fff;color:#ed1c24;cursor:pointer}
  .rw-dot.cur{background:#fff;color:#ed1c24;box-shadow:0 0 0 5px rgba(255,255,255,.3)}
  .rw-line{flex:1;height:3px;background:rgba(255,255,255,.25);margin:0 3px;border-radius:3px;overflow:hidden}
  .rw-line.done{background:#fff}
  .rw-st{font-size:.75rem;opacity:.92;font-weight:700;text-transform:uppercase;letter-spacing:.5px}
  .rw-head h2{font-size:1.25rem;font-weight:800;margin:2px 0 0}
  .rw-body{flex:1;overflow-y:auto;padding:16px 14px 24px;-webkit-overflow-scrolling:touch}
  .rw-pane{animation:rwL .22s}.rw-pane.back{animation:rwR .22s}
  @keyframes rwL{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
  @keyframes rwR{from{opacity:0;transform:translateX(-30px)}to{opacity:1;transform:none}}
  .rw-foot{flex:none;display:flex;gap:10px;padding:12px 14px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #e6e8ee}
  .rw-btn{flex:1;border:0;border-radius:14px;padding:15px;font-weight:800;font-size:1rem;display:flex;align-items:center;justify-content:center;gap:8px;font-family:inherit}
  .rw-btn.pri{background:#ed1c24;color:#fff;flex:2}.rw-btn.pri:active{background:#c4151c}
  .rw-btn.gho{background:#fdeff0;color:#ed1c24}
  .rw-btn:disabled{opacity:.6}
  .rw-card{background:#fff;border-radius:16px;padding:16px;box-shadow:0 2px 10px rgba(20,30,60,.07);margin-bottom:14px}
  .rw-types{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px}
  .rw-type{background:#fff;border:2px solid #e6e8ee;border-radius:16px;padding:16px 10px;text-align:center;font-weight:800;color:#1c2434;transition:.2s}
  .rw-type i{display:block;font-size:2rem;margin-bottom:8px;color:#8b93a3}
  .rw-type small{display:block;font-weight:500;color:#6b7280;margin-top:4px;font-size:.8rem}
  .rw-type.on{border-color:#ed1c24;background:#fff5f5}.rw-type.on i{color:#ed1c24}
  .rw-f{margin-bottom:14px}.rw-f:last-child{margin-bottom:0}
  .rw-f label{display:block;font-weight:700;font-size:.9rem;margin-bottom:6px}.rw-f label b{color:#ed1c24}
  .rw-in{display:flex;align-items:center;background:#f6f7fb;border:2px solid transparent;border-radius:12px;padding:0 14px;transition:.2s}
  .rw-in:focus-within{border-color:#ed1c24;background:#fff}
  .rw-in input,.rw-in textarea{flex:1;min-width:0;border:0;background:none;outline:0;padding:14px 0;font-size:1.05rem;font-weight:700;color:#1c2434;font-family:inherit}
  .rw-in textarea{font-size:1rem;font-weight:500;resize:none;font-family:inherit;line-height:1.45}
  .rw-in span{color:#8b93a3;font-weight:800;font-size:.9rem;margin-left:8px}
  .rw-f.err .rw-in{border-color:#ef4444;background:#fff5f5}.rw-f small{color:#dc2626;font-weight:600;font-size:.75rem;display:block;margin-top:4px}
  .rw-chips{display:flex;gap:8px;flex-wrap:wrap}
  .rw-chip{border:2px solid #e6e8ee;background:#fff;border-radius:30px;padding:9px 20px;font-weight:800;color:#475569}
  .rw-chip.on{background:#ed1c24;border-color:#ed1c24;color:#fff}
  .rw-live{display:flex;gap:8px;background:linear-gradient(135deg,#1c2434,#2b3a55);color:#fff;border-radius:16px;padding:14px;margin-bottom:14px}
  .rw-live div{flex:1;text-align:center;border-left:1px solid rgba(255,255,255,.15)}.rw-live div:first-child{border:0}
  .rw-live b{display:block;font-size:1.15rem}.rw-live span{font-size:.72rem;opacity:.85;font-weight:600;text-transform:uppercase;letter-spacing:.4px}
  .rw-live .neg b{color:#ff8a8a}
  .rw-photo{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .rw-photo button{border:2px dashed #cbd0dc;background:#fff;border-radius:14px;padding:22px 8px;font-weight:700;color:#475569}
  .rw-photo i{display:block;font-size:1.8rem;color:#ed1c24;margin-bottom:6px}
  .rw-prev{position:relative}.rw-prev img{width:100%;max-height:260px;object-fit:cover;border-radius:14px;display:block}
  .rw-prev button{position:absolute;top:8px;right:8px;border:0;background:rgba(0,0,0,.6);color:#fff;border-radius:20px;padding:6px 12px;font-weight:700;font-size:.8rem}
  .rw-banner{background:#fff8e1;border:1px solid #fcd34d;color:#92600a;border-radius:14px;padding:12px;margin-bottom:14px;font-size:.85rem;font-weight:600}
  .rw-banner div{display:flex;gap:8px;margin-top:8px}.rw-banner button{border:0;border-radius:20px;padding:6px 14px;font-weight:700;background:#fff;color:#92600a}
  .rw-banner button.y{background:#f59e0b;color:#fff}
  .rw-big{background:linear-gradient(135deg,#ed1c24,#b8000d);color:#fff;border-radius:18px;padding:18px;margin-bottom:14px;text-align:center}
  .rw-big small{opacity:.9;font-weight:700;text-transform:uppercase;font-size:.75rem;letter-spacing:.5px}.rw-big b{display:block;font-size:1.9rem;line-height:1.2}
  .rw-big .sub{display:flex;justify-content:center;gap:18px;margin-top:6px;font-weight:700;font-size:.9rem}
  .rw-grp h6{display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:.9rem;margin:0 0 8px}
  .rw-grp h6 button{border:0;background:none;color:#2f6fed;font-weight:700;font-size:.8rem}
  .rw-row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #eef0f4;font-size:.9rem}.rw-row:last-child{border:0}
  .rw-row span{color:#6b7280}.rw-row b{text-align:right}
  .rw-ok{text-align:center;padding:40px 10px}
  .rw-ok .c{width:96px;height:96px;margin:0 auto 18px;border-radius:50%;background:#10b981;color:#fff;display:grid;place-items:center;font-size:2.8rem;animation:rwPop .5s cubic-bezier(.2,1.6,.4,1)}
  @keyframes rwPop{from{transform:scale(0)}to{transform:scale(1)}}
  .rw-ok h3{font-weight:800}.rw-ok p{color:#6b7280}
  .rw-shake{animation:rwSh .35s}@keyframes rwSh{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
  .rw-sheet{position:fixed;inset:0;z-index:2000;background:rgba(15,20,35,.55);display:flex;align-items:flex-end;animation:rwF .2s}
  @keyframes rwF{from{opacity:0}to{opacity:1}}
  .rw-sheet>div{background:#f1f3f8;width:100%;max-height:92vh;overflow-y:auto;border-radius:22px 22px 0 0;padding:16px 14px calc(18px + env(safe-area-inset-bottom));animation:rwIn .25s;max-width:760px;margin:0 auto}
  .rw-sheet .grab{width:44px;height:5px;border-radius:5px;background:#cbd0dc;margin:0 auto 12px}
  `;
  document.head.appendChild(st);

  /* ---------- Utilitaires ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; };
  const r2 = x => Math.round(x * 100) / 100;
  const fmt = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const pad = n => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const fmtDate = s => { try { return new Date(s + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return s; } };

  /* ---------- Définition des rapports (logique reprise de rapport_admin.html) ---------- */
  const TYPES = {
    unites: {
      label: 'Rapport Unités', short: 'Unités', icon: 'sim-card', desc: 'Stock, ventes et valeur',
      steps: [
        { id: 'stock', title: 'Stock de départ', fields: [
          { k: 'unitType', l: "Type d'unité", t: 'chips', o: ['MV', '20U', '50U'], def: 'MV' },
          { k: 'initialStock', l: 'Stock initial', r: 1 },
          { k: 'entries', l: 'Entrées du jour' } ] },
        { id: 'ventes', title: 'Fin de journée', fields: [
          { k: 'finalStockSim1', l: 'Stock final SIM 1', r: 1 },
          { k: 'finalStockSim2', l: 'Stock final SIM 2', r: 1 },
          { k: 'unitPrice', l: 'Prix de vente', u: '$', dec: 1, r: 1 } ] },
        { id: 'preuve', title: 'Preuve & remarque', fields: [
          { k: 'observation', l: 'Observation (facultatif)', t: 'area' },
          { k: 'photo', t: 'photo' } ] }
      ],
      calc(d) {
        const avail = num(d.initialStock) + num(d.entries);
        const sold = avail - num(d.finalStockSim1) - num(d.finalStockSim2);
        return { avail, soldStock: sold, totalValue: r2(sold * num(d.unitPrice)) };
      },
      live(c) { return [['Disponible', fmt(c.avail)], ['Vendus', fmt(c.soldStock), c.soldStock < 0], ['Valeur', fmt(c.totalValue) + ' $']]; },
      extra(c) { return [['Stock vendu', fmt(c.soldStock)], ['Valeur', fmt(c.totalValue) + ' $']]; },
      big(c) { return [fmt(c.totalValue) + ' $', 'Valeur des ventes', [fmt(c.soldStock) + ' unités vendues']]; },
      check(d, c, step) {
        if (step === 'ventes') {
          if (c.soldStock < 0) return 'Le stock final dépasse le stock disponible (' + fmt(c.avail) + ').';
          if (num(d.unitPrice) <= 0) return { unitPrice: 'Indiquez le prix de vente.' };
        }
      }
    },
    airtel: {
      label: 'Rapport Airtel Money', short: 'Airtel Money', icon: 'wallet', desc: 'Espèces, crédits, SIM, commissions',
      steps: [
        { id: 'enc', title: 'Encaissements', fields: [
          { k: 'especeFc', l: 'Espèces', u: 'FCFA', dec: 1 }, { k: 'especeUsd', l: 'Espèces', u: 'USD', dec: 1 },
          { k: 'creditFc', l: 'Crédit', u: 'FCFA', dec: 1 }, { k: 'creditUsd', l: 'Crédit', u: 'USD', dec: 1 } ] },
        { id: 'sim', title: 'Soldes des SIM', fields: [
          { k: 'sim1Fc', l: 'Restant SIM 1', u: 'FCFA', dec: 1 }, { k: 'sim1Usd', l: 'Restant SIM 1', u: 'USD', dec: 1 },
          { k: 'sim2Fc', l: 'Restant SIM 2', u: 'FCFA', dec: 1 }, { k: 'sim2Usd', l: 'Restant SIM 2', u: 'USD', dec: 1 } ] },
        { id: 'com', title: 'Commissions & taux', fields: [
          { k: 'comBulongo', l: 'Commission Shop Bulongo', u: 'FCFA', dec: 1 },
          { k: 'comMutwanga', l: 'Commission Shop Mutwanga', u: 'FCFA', dec: 1 },
          { k: 'taux', l: "Taux d'échange (1 $ = ? FCFA)", u: 'FCFA', dec: 1, r: 1 } ] },
        { id: 'preuve', title: 'Preuve & remarque', fields: [
          { k: 'observation', l: 'Observation (facultatif)', t: 'area' },
          { k: 'photo', t: 'photo' } ] }
      ],
      calc(d) {
        const totalFc = r2(num(d.especeFc) + num(d.creditFc) + num(d.sim1Fc) + num(d.sim2Fc) + num(d.comBulongo) + num(d.comMutwanga));
        const totalUsd = r2(num(d.especeUsd) + num(d.creditUsd) + num(d.sim1Usd) + num(d.sim2Usd));
        return { totalFc, totalUsd, totalBulongo: num(d.comBulongo), equiv: r2(totalFc + totalUsd * num(d.taux)) };
      },
      live(c, d) { const a = [['Total FCFA', fmt(c.totalFc)], ['Total USD', fmt(c.totalUsd)]]; if (num(d.taux) > 0) a.push(['Équiv. FCFA', fmt(c.equiv)]); return a; },
      extra(c, d) { const a = [['Total FCFA', fmt(c.totalFc) + ' FCFA'], ['Total USD', fmt(c.totalUsd) + ' $'], ['Total Shop Bulongo', fmt(c.totalBulongo) + ' FCFA']]; if (num(d.taux) > 0) a.push(['Équivalent total en FCFA', fmt(c.equiv) + ' FCFA']); return a; },
      big(c, d) { return [fmt(c.totalFc) + ' FCFA', 'Total FCFA', [fmt(c.totalUsd) + ' $ au total'].concat(num(d.taux) > 0 ? ['≈ ' + fmt(c.equiv) + ' FCFA'] : [])]; },
      check(d, c, step) { if (step === 'com' && num(d.taux) <= 0) return { taux: "Indiquez le taux d'échange." }; }
    }
  };
  const label = t => (TYPES[t] ? TYPES[t].label : t);

  /* Valeurs enregistrées */
  function buildData(type, d, user) {
    const T = TYPES[type], c = T.calc(d), out = { date: d.date, submittedBy: user.full_name || user.username };
    T.steps.forEach(s => s.fields.forEach(f => {
      if (f.t === 'photo') return;
      if (f.t === 'chips' || f.t === 'area') out[f.k] = (d[f.k] || '').trim();
      else out[f.k] = num(d[f.k]);
    }));
    if (type === 'unites') { out.soldStock = c.soldStock; out.totalValue = c.totalValue; }
    else { out.totalFc = c.totalFc; out.totalUsd = c.totalUsd; out.totalBulongo = c.totalBulongo; }
    return out;
  }
  function unitOf(f) { return f.u === 'FCFA' ? ' FCFA' : f.u === 'USD' ? ' USD' : f.u === '$' ? ' $' : ''; }
  function groupsOf(type, d) {
    return TYPES[type].steps.map((s, i) => ({
      title: s.title, idx: i + 1,
      rows: s.fields.filter(f => f.t !== 'photo' && d[f.k] !== '' && d[f.k] != null && !(f.t === 'area' && !String(d[f.k]).trim()))
        .map(f => [f.l + (f.u && f.u !== '$' ? ' (' + f.u + ')' : ''), (f.t === 'chips' || f.t === 'area') ? esc(d[f.k]) : fmt(num(d[f.k])) + (f.u === '$' ? ' $' : '')])
    }));
  }
  function summary(r) {
    let d = {}; try { d = JSON.parse(r.data_json); } catch (e) {}
    return r.type === 'unites'
      ? (d.unitType ? d.unitType + ' · ' : '') + fmt(d.soldStock || 0) + ' vendus · ' + fmt(d.totalValue || 0) + ' $'
      : fmt(d.totalFc || 0) + ' FCFA · ' + fmt(d.totalUsd || 0) + ' $';
  }

  /* ---------- État de l'assistant ---------- */
  let S = null, root = null;
  const draftKey = () => 'halidReportDraft_' + S.user.id;
  const newData = type => { const d = { date: todayStr() }; TYPES[type].steps.forEach(s => s.fields.forEach(f => { if (f.def) d[f.k] = f.def; })); return d; };
  const stepsList = () => [{ id: 'type', title: 'Type de rapport' }].concat(TYPES[S.type].steps, [{ id: 'recap', title: 'Vérification' }]);
  const saveDraft = () => { try { localStorage.setItem(draftKey(), JSON.stringify({ type: S.type, i: S.i, data: S.data, at: Date.now() })); } catch (e) {} };
  const clearDraft = () => { try { localStorage.removeItem(draftKey()); } catch (e) {} };
  const readDraft = () => { try { const x = JSON.parse(localStorage.getItem(draftKey())); return x && x.data && TYPES[x.type] ? x : null; } catch (e) { return null; } };

  function open(opts) {
    close(true);
    S = { user: opts.user, onSaved: opts.onSaved, type: 'unites', i: 0, data: newData('unites'), err: {}, photo: null, banner: null, saving: false, dir: 1 };
    const dr = readDraft();
    if (dr && Object.keys(dr.data).some(k => k !== 'date' && dr.data[k] !== '' && dr.data[k] !== 'MV')) S.offer = dr;
    root = document.createElement('div'); root.className = 'rw';
    root.innerHTML = `<div class="rw-head"><div class="rw-top"><span><i class="fas fa-file-pen me-2"></i>Nouveau rapport</span><button class="rw-x" data-a="close" aria-label="Fermer"><i class="fas fa-xmark"></i></button></div>
      <div id="rwSteps"></div></div><div class="rw-body" id="rwBody"></div><div class="rw-foot" id="rwFoot"></div>`;
    document.body.appendChild(root);
    /* Le bouton retour du téléphone ferme l'assistant de rapport. */
    if (window.UI && UI.retour) UI.retour.pousser('rapport', close);
    root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('keydown', onKey);
    root.addEventListener('change', onFile);
    render();
  }
  function close(silent) {
    if (root) { root.remove(); root = null; }
    if (!silent && window.UI && UI.retour) UI.retour.retirer('rapport');
    if (!silent && S && S.saved && S.onSaved) S.onSaved();
  }

  /* ---------- Rendu ---------- */
  function render() {
    const steps = stepsList(), n = steps.length, cur = steps[S.i];
    $('rwSteps').innerHTML = '<div class="rw-steps">' + steps.map((s, i) =>
      `<div class="rw-dot ${i < S.i ? 'done' : i === S.i ? 'cur' : ''}" ${i < S.i && !S.saved ? 'data-a="go" data-i="' + i + '"' : ''}>${i < S.i ? '<i class="fas fa-check"></i>' : i + 1}</div>` +
      (i < n - 1 ? `<div class="rw-line ${i < S.i ? 'done' : ''}"></div>` : '')).join('') +
      `</div><div class="rw-st">Étape ${S.i + 1} sur ${n}</div><h2>${esc(cur.title)}</h2>`;
    const body = $('rwBody');
    body.innerHTML = '<div class="rw-pane ' + (S.dir < 0 ? 'back' : '') + '">' + paneHTML(cur) + '</div>';
    body.scrollTop = 0;
    const last = S.i === n - 1;
    $('rwFoot').innerHTML = (S.i > 0 ? '<button class="rw-btn gho" data-a="prev"><i class="fas fa-arrow-left"></i>Retour</button>' : '<button class="rw-btn gho" data-a="close">Annuler</button>') +
      (last ? '<button class="rw-btn pri" data-a="save" id="rwSave"><i class="fas fa-circle-check"></i>Valider le rapport</button>' : '<button class="rw-btn pri" data-a="next">Suivant<i class="fas fa-arrow-right"></i></button>');
    updateLive();
  }
  const $ = id => root.querySelector('#' + id);

  function paneHTML(step) {
    if (step.id === 'type') {
      return (S.offer ? `<div class="rw-banner"><i class="fas fa-clock-rotate-left me-1"></i>Brouillon non terminé : ${esc(label(S.offer.type))} du ${esc(S.offer.data.date || '')}.<div><button class="y" data-a="resume">Reprendre</button><button data-a="drop">Ignorer</button></div></div>` : '') +
        '<div class="rw-types">' + Object.keys(TYPES).map(k => `<button type="button" class="rw-type ${S.type === k ? 'on' : ''}" data-type="${k}"><i class="fas fa-${TYPES[k].icon}"></i>${TYPES[k].label.replace('Rapport ', '')}<small>${TYPES[k].desc}</small></button>`).join('') + '</div>' +
        `<div class="rw-card"><div class="rw-f ${S.err.date ? 'err' : ''}"><label for="rw_date">Date du rapport <b>*</b></label><div class="rw-in"><input type="date" id="rw_date" data-k="date" max="${todayStr()}" value="${esc(S.data.date)}" style="font-size:1rem"></div>${S.err.date ? '<small>' + esc(S.err.date) + '</small>' : ''}</div></div>`;
    }
    if (step.id === 'recap') return recapHTML();
    return (S.banner ? `<div class="rw-banner" style="background:#fff1f1;border-color:#fca5a5;color:#b91c1c"><i class="fas fa-triangle-exclamation me-1"></i>${esc(S.banner)}</div>` : '') +
      '<div id="rwLive"></div><div class="rw-card">' + step.fields.map(fieldHTML).join('') + '</div>';
  }
  function fieldHTML(f) {
    const v = S.data[f.k] == null ? '' : S.data[f.k], er = S.err[f.k];
    if (f.t === 'chips') return `<div class="rw-f"><label>${f.l}</label><div class="rw-chips">${f.o.map(o => `<button type="button" class="rw-chip ${v === o ? 'on' : ''}" data-chip="${f.k}" data-v="${o}">${o}</button>`).join('')}</div></div>`;
    if (f.t === 'area') return `<div class="rw-f"><label for="rw_${f.k}">${f.l}</label><div class="rw-in"><textarea id="rw_${f.k}" data-k="${f.k}" rows="3" placeholder="Une remarque, un incident…">${esc(v)}</textarea></div></div>`;
    if (f.t === 'photo') return '<div class="rw-f"><label>Photo (facultatif)</label>' + (S.photo
      ? `<div class="rw-prev"><img src="${S.photo.url}" alt=""><button data-a="rmphoto"><i class="fas fa-trash me-1"></i>Retirer</button></div>`
      : `<div class="rw-photo"><button type="button" data-a="cam"><i class="fas fa-camera"></i>Prendre une photo</button><button type="button" data-a="gal"><i class="far fa-image"></i>Galerie</button></div>`) +
      '<input type="file" accept="image/*" capture="environment" id="rwCam" hidden><input type="file" accept="image/*" id="rwGal" hidden></div>';
    return `<div class="rw-f ${er ? 'err' : ''}"><label for="rw_${f.k}">${f.l}${f.r ? ' <b>*</b>' : ''}</label><div class="rw-in"><input id="rw_${f.k}" data-k="${f.k}" data-n="1" data-dec="${f.dec ? 1 : 0}" inputmode="${f.dec ? 'decimal' : 'numeric'}" autocomplete="off" placeholder="0" value="${esc(v)}">${f.u ? '<span>' + f.u + '</span>' : ''}</div>${er ? '<small>' + esc(er) + '</small>' : ''}</div>`;
  }
  function recapHTML() {
    const T = TYPES[S.type], c = T.calc(S.data), b = T.big(c, S.data);
    return `<div class="rw-big"><small>${b[1]}</small><b>${b[0]}</b><div class="sub">${b[2].map(esc).join('<span>·</span>')}</div></div>` +
      `<div class="rw-card rw-grp"><h6>${esc(label(S.type))}<button data-a="go" data-i="0">Modifier</button></h6><div class="rw-row"><span>Date</span><b>${esc(fmtDate(S.data.date))}</b></div></div>` +
      groupsOf(S.type, S.data).map(g => `<div class="rw-card rw-grp"><h6>${esc(g.title)}<button data-a="go" data-i="${g.idx}">Modifier</button></h6>${g.rows.map(r => `<div class="rw-row"><span>${esc(r[0])}</span><b>${r[1]}</b></div>`).join('') || '<div class="rw-row"><span>Rien de saisi</span></div>'}</div>`).join('') +
      `<div class="rw-card rw-grp"><h6>Résultat calculé</h6>${T.extra(c, S.data).map(r => `<div class="rw-row"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>` +
      (S.photo ? `<div class="rw-card rw-prev"><img src="${S.photo.url}" alt=""></div>` : '');
  }
  function updateLive() {
    const el = root && root.querySelector('#rwLive'); if (!el) return;
    const T = TYPES[S.type], c = T.calc(S.data);
    el.innerHTML = '<div class="rw-live">' + T.live(c, S.data).map(x => `<div class="${x[2] ? 'neg' : ''}"><b>${esc(x[1])}</b><span>${esc(x[0])}</span></div>`).join('') + '</div>';
  }

  /* ---------- Événements ---------- */
  function onInput(e) {
    const t = e.target, k = t.dataset.k; if (!k) return;
    if (t.dataset.n) {
      const dec = t.dataset.dec === '1';
      let v = t.value.replace(dec ? /[^0-9.,]/g : /[^0-9]/g, '').replace(',', '.');
      if (dec) { const p = v.split('.'); v = p.shift() + (p.length ? '.' + p.join('').slice(0, 2) : ''); }
      if (v !== t.value) t.value = v;
    }
    S.data[k] = t.value; delete S.err[k];
    const f = t.closest('.rw-f'); if (f) f.classList.remove('err');
    saveDraft(); updateLive();
  }
  function onKey(e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && S.i < stepsList().length - 1) { e.preventDefault(); next(); } }
  function onClick(e) {
    const t = e.target.closest('[data-a],[data-type],[data-chip]'); if (!t) return;
    if (t.dataset.type) { S.type = t.dataset.type; S.data = Object.assign(newData(S.type), { date: S.data.date }); S.photo = null; saveDraft(); return render(); }
    if (t.dataset.chip) { S.data[t.dataset.chip] = t.dataset.v; saveDraft(); return render(); }
    const a = t.dataset.a;
    if (a === 'close') close();
    else if (a === 'next') next();
    else if (a === 'prev') { S.dir = -1; S.i--; S.banner = null; render(); }
    else if (a === 'go') { S.dir = +t.dataset.i < S.i ? -1 : 1; S.i = +t.dataset.i; render(); }
    else if (a === 'save') save();
    else if (a === 'resume') { S.type = S.offer.type; S.data = S.offer.data; S.offer = null; render(); }
    else if (a === 'drop') { clearDraft(); S.offer = null; render(); }
    else if (a === 'cam') $('rwCam').click();
    else if (a === 'gal') $('rwGal').click();
    else if (a === 'rmphoto') { S.photo = null; render(); }
    else if (a === 'again') { const u = S.user, cb = S.onSaved; if (cb) cb(); open({ user: u, onSaved: cb }); }
    else if (a === 'done') close();
  }
  function onFile(e) {
    if (e.target.id !== 'rwCam' && e.target.id !== 'rwGal') return;
    const f = e.target.files[0]; if (!f) return;
    if (!f.type.startsWith('image/')) {
      return UI.alert({ titre: 'Fichier non reconnu', texte: 'Choisissez une image (photo de téléphone).', icone: 'image', ton: 'attention' });
    }
    compress(f).then(p => { S.photo = p; render(); })
      .catch(() => UI.alert({ titre: 'Image illisible', texte: 'Cette photo n’a pas pu être lue. Essayez-en une autre.', icone: 'image', ton: 'attention' }));
  }
  function compress(file) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const M = 1280, k = Math.min(1, M / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(b => { if (!b) return ko(); b.arrayBuffer().then(buf => ok({ url: URL.createObjectURL(b), bytes: new Uint8Array(buf) })); }, 'image/jpeg', 0.72);
      };
      img.onerror = () => { URL.revokeObjectURL(url); ko(); };
      img.src = url;
    });
  }

  /* ---------- Validation & navigation ---------- */
  function validate() {
    const step = stepsList()[S.i]; S.err = {}; S.banner = null;
    if (step.id === 'type') {
      if (!S.data.date) S.err.date = 'La date est obligatoire.';
      else if (S.data.date > todayStr()) S.err.date = 'La date ne peut pas être dans le futur.';
    } else if (step.id !== 'recap') {
      step.fields.forEach(f => { if (f.r && String(S.data[f.k] == null ? '' : S.data[f.k]).trim() === '') S.err[f.k] = 'Ce champ est obligatoire.'; });
      if (!Object.keys(S.err).length) {
        const x = TYPES[S.type].check(S.data, TYPES[S.type].calc(S.data), step.id);
        if (typeof x === 'string') S.banner = x; else if (x) Object.assign(S.err, x);
      }
    }
    return !Object.keys(S.err).length && !S.banner;
  }
  function next() {
    if (!validate()) { render(); const b = root.querySelector('.rw-f.err,.rw-banner'); if (b) { b.classList.add('rw-shake'); b.scrollIntoView({ block: 'center' }); } return; }
    S.dir = 1; S.i++; saveDraft(); render();
  }

  /* ---------- Enregistrement ---------- */
  async function save() {
    if (S.saving) return;
    const btn = $('rwSave'); S.saving = true; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>Enregistrement…';
    try {
      const d = buildData(S.type, S.data, S.user);
      // La boutique du rapport est celle de l'auteur : chaque boutique a ses
      // propres rapports et son propre chiffre d'affaires.
      const shop = S.user.shop || 'bulongo';
      await HalidDB.runAndSave('INSERT INTO reports (user_id,shop,type,report_date,data_json,image_blob) VALUES (?,?,?,?,?,?)',
        [S.user.id, shop, S.type, d.date, JSON.stringify(d), S.photo ? S.photo.bytes : null]);
      /* Référence du rapport qui vient d'être créé : elle voyage avec la
         notification pour que « appuyer dessus » ouvre ce rapport précis. */
      const cree = HalidDB.get('SELECT uid FROM reports WHERE user_id = ? AND report_date = ? AND type = ? ORDER BY id DESC LIMIT 1',
        [S.user.id, d.date, S.type]);
      const refRapport = cree && cree.uid ? cree.uid : '';
      clearDraft(); S.saved = true; S.saving = false;

      // Notification : les administrateurs sont prévenus de chaque rapport.
      try {
        await HalidDB.notify({
          title: 'Nouveau rapport',
          content: (S.user.full_name || S.user.username) + ' a soumis un ' + label(S.type) +
            ' (' + HalidDB.shopLabel(shop) + ') — ' + summary({ type: S.type, data_json: JSON.stringify(d) }),
          type: 'report',
          shop: shop,
          /* « reports:<uid> » : la notification sait exactement quel rapport
             ouvrir, sur n'importe quel appareil (les identifiants locaux
             diffèrent d'un appareil à l'autre, le uid non). */
          link: 'reports' + (refRapport ? ':' + refRapport : ''),
          created_by: S.user.id
        });
      } catch (e) { console.warn('Notification non envoyée :', e); }

      const sm = summary({ type: S.type, data_json: JSON.stringify(d) });
      $('rwSteps').innerHTML = '<div class="rw-st">Terminé</div><h2>Rapport enregistré</h2>';
      $('rwBody').innerHTML = `<div class="rw-ok"><div class="c"><i class="fas fa-check"></i></div><h3>Bien joué !</h3><p>${esc(label(S.type))} du ${esc(fmtDate(d.date))}<br><b>${esc(sm)}</b></p></div>`;
      $('rwFoot').innerHTML = '<button class="rw-btn gho" data-a="again"><i class="fas fa-plus"></i>Autre rapport</button><button class="rw-btn pri" data-a="done">Terminer</button>';
    } catch (err) {
      console.error(err); S.saving = false; btn.disabled = false; btn.innerHTML = '<i class="fas fa-circle-check"></i>Valider le rapport';
      UI.alert({ titre: 'Enregistrement impossible', texte: (err.message || String(err)), icone: 'triangle-exclamation', ton: 'attention' });
    }
  }

  /* ---------- Fiche détail ---------- */
  function detail(id) {
    const r = HalidDB.get('SELECT r.id,r.user_id,r.type,r.report_date,r.data_json,r.created_at,u.full_name FROM reports r LEFT JOIN users u ON u.id=r.user_id WHERE r.id=?', [id]);
    if (!r || !TYPES[r.type]) return;
    let d = {}; try { d = JSON.parse(r.data_json); } catch (e) {}
    const blobRow = HalidDB.get('SELECT image_blob FROM reports WHERE id=?', [id]);
    const img = blobRow && blobRow.image_blob && blobRow.image_blob.length ? URL.createObjectURL(new Blob([blobRow.image_blob], { type: 'image/jpeg' })) : null;
    const T = TYPES[r.type], c = T.calc(Object.assign({}, d, { unitType: d.unitType }));
    const raw = {}; Object.keys(d).forEach(k => raw[k] = d[k]);
    let when = ''; try { when = new Date(String(r.created_at).replace(' ', 'T') + 'Z').toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) {}
    const b = T.big(c, raw);
    const sh = document.createElement('div'); sh.className = 'rw-sheet';
    sh.innerHTML = `<div><div class="grab"></div>
      <div class="rw-big"><small>${esc(label(r.type))} · ${esc(fmtDate(d.date || r.report_date))}</small><b>${b[0]}</b><div class="sub">${b[2].map(esc).join('<span>·</span>')}</div></div>
      <div class="rw-card rw-grp"><div class="rw-row"><span>Saisi par</span><b>${esc(r.full_name || d.submittedBy || '—')}</b></div>${when ? `<div class="rw-row"><span>Enregistré le</span><b>${esc(when)}</b></div>` : ''}</div>` +
      groupsOf(r.type, raw).map(g => g.rows.length ? `<div class="rw-card rw-grp"><h6>${esc(g.title)}</h6>${g.rows.map(x => `<div class="rw-row"><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join('')}</div>` : '').join('') +
      `<div class="rw-card rw-grp"><h6>Résultat</h6>${T.extra(c, raw).map(x => `<div class="rw-row"><span>${esc(x[0])}</span><b>${esc(x[1])}</b></div>`).join('')}</div>` +
      (img ? `<div class="rw-card rw-prev"><img src="${img}" alt="Photo du rapport"></div>` : '') +
      '<button class="rw-btn gho w-100" style="width:100%">Fermer</button></div>';
    const shut = () => { sh.remove(); if (img) URL.revokeObjectURL(img); };
    sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('.rw-btn')) shut(); });
    document.body.appendChild(sh);
  }

  window.ReportWizard = { open, detail, summary, label, todayStr };
})();
