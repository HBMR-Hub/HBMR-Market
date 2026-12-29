/* HBMR ማርኬት — seller + admin dashboards (left navigation, one panel at a time) */
(function () {
  const H = window.HBMR, { $, $$, esc, money, ago, fmtDate, fmtDT, toast, modal, closeModal, copy, guard, catName, condBadge, CITIES } = H;
  const stLabel = { draft: 'ረቂቅ', pending: 'በግምገማ ላይ', published: 'ታትሟል', rejected: 'ውድቅ ሆኗል', sold: 'ተሽጧል', hidden: 'ተደብቋል', accepted: 'ተቀብሏል' };
  const sb = s => `<span class="badge ${s}">${stLabel[s] || s}</span>`;
  const thumb = l => `<img class="thumb" src="${esc((l.images && l.images[0]) || H.NOIMG)}" alt="" onerror="this.src='${H.NOIMG}'">`;
  const kpi = (t, v, hl) => `<div class="kpi ${hl ? 'hl' : ''}"><span>${t}</span><b>${v}</b></div>`;
  const tbl = (cols, rows, empty) => rows.length ? `<div class="tbl-w"><table><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<div class="empty"><i>📭</i>${empty || 'ምንም የለም'}</div>`;
  const fld = (label, inner, hint) => `<div class="fld"><label>${label}</label>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
  const csv = (name, rows) => { const t = rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + t], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const slug = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'c' + Date.now().toString(36);
  const effectiveFee = S => H.publishFee(S);
  const PROMO_INTENT_KEY = 'hbmr_promo_intents_v1';
  const promoIntents = {
    get() { try { return JSON.parse(localStorage.getItem(PROMO_INTENT_KEY) || '{}') || {}; } catch (_) { return {}; } },
    set(id, types) { const all = this.get(); if (types && types.length) all[id] = [...new Set(types.filter(t => t === 'boost' || t === 'featured'))]; else delete all[id]; try { localStorage.setItem(PROMO_INTENT_KEY, JSON.stringify(all)); } catch (_) {} },
    remove(id, type) { const all = this.get(); this.set(id, (all[id] || []).filter(t => t !== type)); },
    forListing(id) { return this.get()[id] || []; }
  };

  const SELLER_NAV = [['overview', '📊', 'አጠቃላይ'], ['add', '➕', 'እቃ ጨምር'], ['products', '📦', 'የእኔ እቃዎች'], ['payments', '💳', 'ክፍያዎች'], ['profile', '👤', 'መገለጫ']];
  const ADMIN_NAV = [['overview', '📊', 'አጠቃላይ'], ['marketing', '📣', 'Marketing Analytics'], ['review', '🧾', 'ክፍያ ግምገማ'], ['history', '📜', 'ታሪክ (የጸደቁ/የተሰረዙ)'], ['listings', '📦', 'ሁሉም እቃዎች'], ['sellers', '🧑‍💼', 'ሻጮች'], ['audit', '📈', 'የክፍያ ኦዲት'], ['accounts', '🏦', 'የክፍያ አካውንቶች'], ['categories', '🗂️', 'ምድቦች'], ['ads', '📣', 'ማስታወቂያዎች'], ['inquiries', '✉️', 'የማስታወቂያ ጥያቄዎች'], ['reports', '🚩', 'ሪፖርቶች'], ['pricing', '🏷️', 'ክፍያዎችና ቅናሾች'], ['settings', '⚙️', 'ቅንብር']];

  let dashRenderToken = 0;
  async function render(parts, q, ST, root) {
    const token = ++dashRenderToken;
    const admin = !!ST.session.isAdmin;
    const adminPanelKeys = new Set(ADMIN_NAV.map(n => n[0]));
    // Admins may enter seller pages via /dash/seller/... or the existing /dash/products,/dash/pay links.
    const sellerMode = admin && (parts[0] === 'seller' || (!!parts[0] && !adminPanelKeys.has(parts[0])));
    const adminMode = admin && !sellerMode;
    const routeParts = parts[0] === 'seller' ? parts.slice(1) : parts;
    const nav = adminMode ? ADMIN_NAV : SELLER_NAV;
    let panel = routeParts[0] || 'overview';
    if (!nav.some(n => n[0] === panel) && !(panel === 'pay' && !adminMode) && !(panel === 'promote' && !adminMode)) panel = 'overview';
    let badges = {};
    if (adminMode) { try { badges = await api.adm.badges(); } catch (e) { console.warn('Dashboard badge counts unavailable', e); } }
    if (token !== dashRenderToken) return;
    const switchLink = adminMode
      ? `<a href="#/dash/seller/overview"><i>🛍️</i>የሻጭ ዳሽቦርድ</a>`
      : (admin ? `<a href="#/dash/overview"><i>🛡️</i>ወደ አድሚን ዳሽቦርድ</a>` : '');
    root.innerHTML = `<div class="dash"><aside class="side" id="side" aria-label="ዳሽቦርድ ናቪጌሽን"><div class="side-scroll" id="sideScroll"><div class="who"><span class="mut sm-t">${adminMode ? 'አድሚን' : 'ሻጭ'}</span><b>${esc(ST.session.profile.full_name || ST.session.user.email)}</b><span class="mut sm-t">${esc(ST.session.user.email || '')}</span></div>
      <h5>ምናሌ</h5>${nav.map(([k, ic, t]) => `<a href="#/dash/${admin && !adminMode && sellerMode ? 'seller/' : ''}${k}" class="${k === panel || (panel === 'pay' && k === 'products') || (panel === 'promote' && k === 'products') ? 'on' : ''}" data-p="${k}"><i>${ic}</i>${t}${badges[k] ? `<span class="cnt">${badges[k]}</span>` : ''}</a>`).join('')}
      ${switchLink ? `<h5>ዳሽቦርድ ቀይር</h5>${switchLink}` : ''}
      <h5>ሌላ</h5><a href="#/"><i>🏠</i>ወደ ሆም ገጽ</a><a href="#/logout"><i>🚪</i>ውጣ</a></div></aside><div class="scrim" id="scrim"></div><main class="dmain" id="dm"><div class="empty">በመጫን ላይ…</div></main></div>`;
    $('#scrim').onclick = () => { $('#side').classList.remove('open'); $('#scrim').classList.remove('open'); };
    $('#side').onclick = e => { if (e.target.closest('a')) { $('#side').classList.remove('open'); $('#scrim').classList.remove('open'); } };
    const P = adminMode ? ADM : SEL, fn = P[panel];
    try { await fn($('#dm'), q, ST); } catch (e) { if (token !== dashRenderToken) return; console.error(e); $('#dm').innerHTML = `<div class="note bad">ስህተት: ${esc(e.message || e)}</div>`; }
  }
  const head = (t, s) => `<h1>${t}</h1><div class="sub">${s || ''}</div>`;
  const rerender = () => H.route();

  /* =====================  SELLER  ===================== */
  const SEL = {
    async overview(m, q, ST) {
      const L = await api.myListings(), pays = await api.myPayments(), c = s => L.filter(l => l.status === s).length;
      const feeStep = H.copyText('copy_seller_fee_step', '{{fee}} ብር በቴሌብር/ባንክ ይክፈሉ', effectiveFee(ST.settings));
      const rej = L.filter(l => l.status === 'rejected').map(l => ({ l, p: pays.find(p => p.listing_id === l.id && p.status === 'rejected') }));
      m.innerHTML = head(`ሰላም ${esc((ST.session.profile.full_name || '').split(' ')[0])} 👋`, 'የሻጭ ዳሽቦርድዎ') +
        `<div class="kpis">${kpi('የታተሙ', c('published'), 1)}${kpi('በግምገማ ላይ', c('pending'))}${kpi('ረቂቅ', c('draft'))}${kpi('ውድቅ የሆኑ', c('rejected'))}${kpi('ጠቅላላ እይታ', L.reduce((a, l) => a + (l.views || 0), 0))}</div>
        ${rej.map(r => `<div class="note bad"><b>${esc(r.l.title)}</b> ውድቅ ሆኗል${r.p && r.p.admin_note ? ` — ምክንያት: ${esc(r.p.admin_note)}` : ''}. <a href="#/dash/pay?id=${esc(r.l.id)}" style="text-decoration:underline;font-weight:700">ደረሰኝ እንደገና ላክ</a></div>`).join('')}
        ${c('draft') ? `<div class="note warn">${c('draft')} ረቂቅ እቃ ክፍያ እየጠበቀ ነው። <a href="#/dash/products" style="text-decoration:underline;font-weight:700">ይመልከቱ</a></div>` : ''}
        <div class="panel" style="background:var(--soft);border:0"><h3>እቃ ለመሸጥ</h3><ol style="margin:0 0 14px;padding-left:20px"><li>እቃ ጨምር — ፎቶ፣ ዋጋ፣ ስልክ ይሙሉ</li><li>${esc(feeStep)}</li><li>ደረሰኙን ይስቀሉ — አድሚን ሲያጸድቅ ይታተማል</li></ol><h4 style="margin:12px 0 8px">የእቃ ማስታወቂያ ተጨማሪ አማራጮች</h4><div class="mut sm-t" style="margin-bottom:10px">አድሚን ያነቃቸው አማራጮች ብቻ ይታያሉ፤ ከክፍያና የአድሚን ፈቃድ በኋላ ይሰራሉ።</div>${String(ST.settings.boost_enabled) === 'true' ? `<div class="bar"><span>⚡ በፍለጋ ቅድሚያ</span><b>${money(ST.settings.boost_fee)} · ${Number(ST.settings.boost_days) || 7} ቀን</b></div>` : ''}${String(ST.settings.featured_enabled) === 'true' ? `<div class="bar"><span>⭐ በሆም ገጽ ቅድሚያ</span><b>${money(ST.settings.featured_fee)} · ${Number(ST.settings.featured_days) || 7} ቀን</b></div>` : ''}${String(ST.settings.boost_enabled) !== 'true' && String(ST.settings.featured_enabled) !== 'true' ? '<div class="mut sm-t">በአሁኑ ጊዜ የተከፈተ ተጨማሪ አማራጭ የለም።</div>' : ''}<a class="btn" style="margin-top:12px" href="#/dash/add">➕ አዲስ እቃ ጨምር</a></div>`;
    },
    async add(m, q, ST) {
      const cats = ST.cats; let L = null; if (q.id) L = await api.listing(q.id);
      const prof = ST.session.profile; let imgs = (L && L.images) ? [...L.images] : [];
      const isOther = L && !L.category_id;
      m.innerHTML = head(L ? 'እቃ አስተካክል' : 'አዲስ እቃ ጨምር', 'ሁሉንም አስፈላጊ መረጃ ይሙሉ — ገዢዎች የሚያዩት ይህንኑ ነው።') + `<form id="af" class="panel" style="max-width:760px">
        ${fld('የእቃው ስም <span class="req">*</span>', `<input type="text" name="title" required maxlength="120" value="${esc(L ? L.title : '')}" placeholder="ለምሳሌ፦ Samsung Galaxy A54 128GB">`)}
        <div class="frow">${fld('ምድብ <span class="req">*</span>', `<select name="cat" id="catsel" required><option value="">— ይምረጡ —</option>${cats.map(c => `<option value="${c.id}" ${L && L.category_id === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name_am)}</option>`).join('')}<option value="__other" ${isOther ? 'selected' : ''}>🏷️ ሌላ (ራሴ እጽፋለሁ)</option></select>`)}
        <div class="fld ${isOther ? '' : 'hide'}" id="custwrap"><label>የራስዎ ምድብ <span class="req">*</span></label><input type="text" name="custom" id="cust" maxlength="40" value="${esc(L && L.custom_category || '')}" placeholder="ለምሳሌ፦ የእርሻ መሳሪያ"></div></div>
        ${fld('ሁኔታ <span class="req">*</span>', `<div class="seg"><label><input type="radio" name="condition" value="new" ${!L || L.condition === 'new' ? 'checked' : ''}><span>✨ አዲስ</span></label><label><input type="radio" name="condition" value="used" ${L && L.condition === 'used' ? 'checked' : ''}><span>♻️ ያገለገለ</span></label></div>`)}
        <div class="frow">${fld('ዋጋ (ብር) <span class="req">*</span>', `<input type="number" name="price" required min="1" step="any" inputmode="numeric" value="${L ? L.price : ''}">`)}<div class="fld"><label>&nbsp;</label><label class="chk" style="min-height:44px"><input type="checkbox" name="negotiable" ${L && L.negotiable ? 'checked' : ''}> ድርድር ይቻላል</label></div></div>
        <div class="frow">${fld('የእርስዎ ስልክ ቁጥር <span class="req">*</span>', `<input type="tel" name="phone" required value="${esc(L ? L.phone : prof.phone || '')}" placeholder="+2519…">`, 'ገዢዎች በዚህ ቁጥር ይደውላሉ')}${fld('ከተማ', `<select name="city_choice" id="prodcity">${CITIES.map(c => `<option value="${c === 'ሌላ' ? '__other' : esc(c)}" ${((L && L.city) || prof.city) === c ? 'selected' : ''}>${c}</option>`).join('')}</select><input class="${((L && L.city) || prof.city) && (L && L.city) !== 'ሌላ' && prof.city !== 'ሌላ' && !CITIES.slice(0,-1).includes((L && L.city) || prof.city) ? '' : 'hide'}" type="text" name="city_other" id="prodcityother" maxlength="100" value="${esc(((L && L.city) || prof.city) && (L && L.city) !== 'ሌላ' && prof.city !== 'ሌላ' && !CITIES.slice(0,-1).includes((L && L.city) || prof.city) ? ((L && L.city) || prof.city) : '')}" placeholder="ያሉበትን ከተማ ይጻፉ" style="margin-top:8px">`)}</div>
        ${fld('መግለጫ', `<textarea name="description" maxlength="1500" placeholder="ሁኔታ፣ መጠን፣ ሞዴል፣ ዋስትና፣ ለምን እንደሚሸጡ…">${esc(L ? L.description : '')}</textarea>`)}
        ${(String(ST.settings.boost_enabled) === 'true' || String(ST.settings.featured_enabled) === 'true') ? `<div class="panel" style="background:var(--soft);margin:14px 0"><h3>የማስታወቂያ ቅድሚያ ምረጥ (አማራጭ)</h3><div class="mut sm-t">አንዱን ወይም ሁለቱንም መምረጥ ይችላሉ። እቃው ከታተመ በኋላ የቅድሚያ ክፍያ ይፈጸማል፤ አድሚን ካጸደቀ ብቻ ይሰራል።</div>${String(ST.settings.boost_enabled) === 'true' ? `<label class="chk" style="margin-top:10px"><input type="checkbox" name="promo_boost" ${promoIntents.forListing(L && L.id || '').includes('boost') ? 'checked' : ''}> ⚡ በፍለጋ ውጤት ቅድሚያ — ${money(ST.settings.boost_fee)} / ${Number(ST.settings.boost_days) || 7} ቀን</label>` : ''}${String(ST.settings.featured_enabled) === 'true' ? `<label class="chk" style="margin-top:8px"><input type="checkbox" name="promo_featured" ${promoIntents.forListing(L && L.id || '').includes('featured') ? 'checked' : ''}> ⭐ በሆም ገጽ ከላይ አሳይ — ${money(ST.settings.featured_fee)} / ${Number(ST.settings.featured_days) || 7} ቀን</label>` : ''}</div>` : ''}
        <div class="fld"><label>ፎቶዎች (እስከ 5) <span class="req">*</span></label><div class="imgs" id="imgs"></div><div class="hint">የመጀመሪያው ፎቶ ዋና ፎቶ ይሆናል። ግልጽ ፎቶ ብዙ ገዢ ይስባል።</div></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn line" type="submit" data-go="draft">💾 ረቂቅ አስቀምጥ</button><button class="btn" type="submit" data-go="pay">${L && L.status === 'published' ? 'ለውጡን አስቀምጥ' : esc(H.copyText('copy_add_continue', 'አስቀምጥ እና ወደ ክፍያ ቀጥል →'))}</button></div></form>`;
      const drawImgs = () => {
        $('#imgs').innerHTML = imgs.map((s, i) => `<div class="im"><img src="${esc(s)}" alt=""><button type="button" data-rm="${i}" aria-label="አስወግድ">✕</button></div>`).join('') + (imgs.length < 5 ? `<label class="add">＋ ፎቶ ጨምር<input type="file" accept="image/*" multiple id="fi"></label>` : '');
        $$('[data-rm]', m).forEach(b => b.onclick = () => { imgs.splice(+b.dataset.rm, 1); drawImgs(); });
        const fi = $('#fi'); if (fi) fi.onchange = async () => { const fs = [...fi.files].slice(0, 5 - imgs.length); toast('ፎቶ በመጫን ላይ…'); for (const f of fs) { try { imgs.push(await api.uploadImage(f)); } catch (e) { toast(e.message, 'bad'); } } drawImgs(); };
      }; drawImgs();
      $('#catsel').onchange = e => { $('#custwrap').classList.toggle('hide', e.target.value !== '__other'); $('#cust').required = e.target.value === '__other'; };
      const prodCity = $('#prodcity'), prodCityOther = $('#prodcityother');
      const syncProdCity = () => { const other = prodCity.value === '__other'; prodCityOther.classList.toggle('hide', !other); prodCityOther.required = other; if (!other) prodCityOther.value = ''; };
      if (prodCity) { const existingCity = (L && L.city) || prof.city || ''; if (existingCity && !CITIES.slice(0,-1).includes(existingCity)) { prodCity.value = '__other'; } syncProdCity(); prodCity.onchange = syncProdCity; }
      let mode = 'pay'; $$('#af button[type=submit]').forEach(b => b.onclick = () => mode = b.dataset.go);
      $('#af').onsubmit = e => {
        e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f)), other = d.cat === '__other';
        if (!imgs.length) return toast('ቢያንስ አንድ ፎቶ ያስገቡ', 'bad');
        if (other && !(d.custom || '').trim()) return toast('የራስዎን ምድብ ይጻፉ', 'bad');
        if (!(d.city_choice === '__other' ? (d.city_other || '').trim() : d.city_choice)) return toast('ከተማዎን ይምረጡ ወይም ይጻፉ', 'bad');
        guard($('#af button[type=submit]'), async () => {
          const row = await api.saveListing({ id: L && L.id, title: d.title.trim(), category_id: other ? null : d.cat, custom_category: other ? d.custom.trim() : null, condition: d.condition, price: d.price, negotiable: !!d.negotiable, description: d.description, phone: d.phone.trim(), city: d.city_choice === '__other' ? (d.city_other || '').trim() : d.city_choice, images: imgs });
          const selectedPromos = [];
          if (String(ST.settings.boost_enabled) === 'true' && f.elements.promo_boost && f.elements.promo_boost.checked) selectedPromos.push('boost');
          if (String(ST.settings.featured_enabled) === 'true' && f.elements.promo_featured && f.elements.promo_featured.checked) selectedPromos.push('featured');
          promoIntents.set(row.id, selectedPromos);
          if (mode === 'pay' && row.status !== 'published') { toast('ተቀምጧል — መደበኛውን ክፍያ ያጠናቅቁ። የመረጡት ቅድሚያ ምርጫ ተጠብቋል።', 'ok'); H.go('/dash/pay?id=' + row.id); }
          else { toast(row.status === 'published' ? 'ለውጡ ተቀምጧል ✓' : 'ረቂቅ ተቀምጧል ✓', 'ok'); H.go('/dash/products'); }
        });
      };
    },
    async pay(m, q, ST) {
      const L = await api.listing(q.id); if (!L) { m.innerHTML = '<div class="note bad">እቃው አልተገኘም</div>'; return; }
      if (!['draft', 'rejected'].includes(L.status)) { m.innerHTML = head('ክፍያ') + `<div class="note info">ይህ እቃ አሁን "${stLabel[L.status]}" ነው — ክፍያ አያስፈልገውም።</div><a class="btn" href="#/dash/products">ወደ እቃዎቼ</a>`; return; }
      const accs = await api.accounts(), prof = ST.session.profile, fee = effectiveFee(ST.settings);
      const prev = (await api.myPayments()).find(p => p.listing_id === L.id && p.status === 'rejected');
      if (fee <= 0) { m.innerHTML = head(esc(ST.settings.copy_free_title || 'ነፃ ማሳተም'), `"${esc(L.title)}"`) + `<div class="panel" style="max-width:720px"><div class="note ok">${esc(ST.settings.copy_free_body || 'የማስጫኛ ክፍያ ነፃ ነው። እቃዎ ከመታተሙ በፊት አድሚን ያረጋግጠዋል።')}</div><button class="btn" id="freepublish">${esc(ST.settings.copy_free_button || 'ነፃ ማስጫን ለአድሚን ላክ')}</button> <a class="btn line" href="#/dash/products">በኋላ</a></div>`; $('#freepublish').onclick = () => guard($('#freepublish'), async () => { await api.submitPayment({ listing_id: L.id, free: true }); toast('ነፃ የማስጫን ጥያቄዎ ለአድሚን ተልኳል። ከተፈቀደ ይታተማል።','ok'); H.go('/dash/products'); }); return; }
      m.innerHTML = head(esc(ST.settings.copy_payment_title || 'የማሳተሚያ ክፍያ'), `"${esc(L.title)}" ለማሳተም`) + `<div style="max-width:720px"> 
        ${prev ? `<div class="note bad"><b>ያለፈው ክፍያ ውድቅ ሆኗል.</b> ምክንያት: ${esc(prev.admin_note || '—')}</div>` : ''}
        <div class="pay-step"><h3>${esc(H.copyText('copy_payment_step', '① {{fee}} ብር ይክፈሉ', fee))}</h3><div class="mut sm-t">${esc(ST.settings.copy_payment_help || 'ከታች ካሉት አካውንቶች ወደ አንዱ ይላኩ፤ ቁጥሩን ለመቅዳት 📋 ይጫኑ።')}</div>
          ${accs.length ? accs.map(a => `<div class="acc"><div><span class="badge ${a.kind === 'telebirr' ? 'new' : 'used'}">${a.kind === 'telebirr' ? 'ቴሌብር' : 'ባንክ'}</span> <b>${esc(a.label)}</b><span style="font-size:18px;font-weight:800;letter-spacing:.4px">${esc(a.number)}</span><span class="mut sm-t">የአካውንት ባለቤት: ${esc(a.holder || '')}</span></div><button class="iconbtn" data-copy="${esc(a.number)}" aria-label="ቅዳ">📋</button></div>`).join('') : '<div class="note warn">አድሚኑ ገና የክፍያ አካውንት አላስገባም።</div>'}</div>
        <form id="pf" class="pay-step"><h3>② ደረሰኙን ይስቀሉ</h3>
          ${fld('የከፈሉበት መንገድ', `<div class="seg"><label><input type="radio" name="method" value="telebirr" checked><span>📱 ቴሌብር</span></label><label><input type="radio" name="method" value="bank"><span>🏦 ባንክ</span></label></div>`)}
          ${fld('የከፈሉበት አካውንት (ወደ የትኛው?)', `<select name="paid_to" id="paidto"></select>`)}
          ${fld('የእርስዎ ቴሌብር ቁጥር / ባንክ አካውንት (ከየትኛው የከፈሉት)', `<input type="text" name="payer" id="payer" required>`, 'አድሚኑ ክፍያውን ለማመሳከር ይጠቀምበታል')}
          ${fld('የግብይት ቁጥር (Reference)', `<input type="text" name="reference" placeholder="ለምሳሌ፦ DKL3X8PQ">`)}
          ${fld('የክፍያ ደረሰኝ (ፎቶ / ስክሪንሾት) <span class="req">*</span>', `<input type="file" name="receipt" id="rc" accept="image/*" required><img id="rcp" class="receipt-img hide" alt="" style="max-height:220px;margin-top:10px">`)}
          <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" type="submit">✅ ${esc(H.copyText('copy_payment_button', 'ደረሰኝ ላክ ({{fee}} ብር)', fee))}</button><a class="btn line" href="#/dash/products">በኋላ</a></div></form></div>`;
      const sync = () => { const meth = $('[name=method]:checked').value, list = accs.filter(a => a.kind === meth); $('#paidto').innerHTML = list.length ? list.map(a => `<option>${esc(a.label)}</option>`).join('') : '<option value="">—</option>'; $('#payer').value = meth === 'telebirr' ? (prof.telebirr_number || prof.phone || '') : (prof.bank_account || ''); $('#payer').placeholder = meth === 'telebirr' ? '+2519…' : 'የባንክ አካውንት ቁጥር'; };
      $$('[name=method]').forEach(r => r.onchange = sync); sync();
      $('#rc').onchange = e => { const f = e.target.files[0]; if (!f) return; $('#rcp').src = URL.createObjectURL(f); $('#rcp').classList.remove('hide'); };
      $('#pf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), file = $('#rc').files[0]; guard($('#pf button[type=submit]'), async () => { await api.submitPayment({ listing_id: L.id, method: d.method, paid_to: d.paid_to, payer_account: d.payer.trim(), reference: (d.reference || '').trim(), file }); toast('ደረሰኝዎ ተልኳል — አድሚን እስኪያጸድቅ ይጠብቁ ✓', 'ok'); H.go('/dash/payments'); }); };
    },
    async promote(m, q, ST) {
      const L = await api.listing(q.id);
      if (!L || L.seller_id !== ST.session.user.id || L.status !== 'published') { m.innerHTML = `<div class="note bad">ቅድሚያ ለመግዛት የታተመ የእርስዎ እቃ መሆን አለበት።</div><a class="btn" href="#/dash/products">ወደ እቃዎቼ</a>`; return; }
      const type = q.type === 'featured' ? 'featured' : 'boost';
      const enabled = String(ST.settings[type + '_enabled']) === 'true';
      const fee = Math.max(0, Number(ST.settings[type + '_fee']) || 0), days = Math.max(1, Number(ST.settings[type + '_days']) || 7);
      const title = type === 'featured' ? '⭐ በሆም ገጽ ላይ ከላይ አሳይ' : '⚡ በፍለጋ ውጤት ላይ ቅድሚያ ስጥ';
      if (!enabled) { m.innerHTML = head(title, 'ይህ አገልግሎት በአሁኑ ጊዜ አልተከፈተም።') + `<a class="btn line" href="#/dash/products">ወደ እቃዎቼ</a>`; return; }
      if (fee <= 0) {
        m.innerHTML = head(title, `"${esc(L.title)}" — ${days} ቀን`) + `<div class="panel" style="max-width:720px"><div class="note ok">ይህ አገልግሎት ነፃ ነው። አድሚን ካጸደቀው በኋላ ${days} ቀን ይሰራል።</div><button class="btn" id="freepromo">ነፃ ቅድሚያ ለአድሚን ላክ</button> <a class="btn line" href="#/dash/products">በኋላ</a></div>`;
        $('#freepromo').onclick = () => guard($('#freepromo'), async () => { await api.submitPromotionPayment({ listing_id: L.id, promotion_type: type }); promoIntents.remove(L.id, type); toast('የቅድሚያ ጥያቄዎ ለአድሚን ተልኳል ✓', 'ok'); H.go('/dash/products'); });
        return;
      }
      const accs = await api.accounts(), prof = ST.session.profile;
      m.innerHTML = head(title, `"${esc(L.title)}" — ${days} ቀን`) + `<div style="max-width:720px"><div class="pay-step"><h3>የአገልግሎት ዋጋ፦ ${money(fee)}</h3><div class="mut sm-t">ከታች ካሉት አካውንቶች ወደ አንዱ ይክፈሉ። አድሚን ካረጋገጠ በኋላ ይሰራል።</div>${accs.length ? accs.map(a => `<div class="acc"><div><span class="badge ${a.kind === 'telebirr' ? 'new' : 'used'}">${a.kind === 'telebirr' ? 'ቴሌብር' : 'ባንክ'}</span> <b>${esc(a.label)}</b><span style="font-size:18px;font-weight:800">${esc(a.number)}</span><span class="mut sm-t">${esc(a.holder || '')}</span></div><button class="iconbtn" data-copy="${esc(a.number)}">📋</button></div>`).join('') : '<div class="note warn">የክፍያ አካውንት አልተገኘም።</div>'}</div>
        <form id="promof" class="pay-step"><h3>የክፍያ ደረሰኝ ይላኩ</h3>${fld('የከፈሉበት መንገድ', `<div class="seg"><label><input type="radio" name="method" value="telebirr" checked><span>📱 ቴሌብር</span></label><label><input type="radio" name="method" value="bank"><span>🏦 ባንክ</span></label></div>`)}${fld('የከፈሉበት አካውንት', `<select name="paid_to" id="promopaid"></select>`)}${fld('የከፈሉበት ቁጥር', `<input name="payer" id="promopayer" required>`)}${fld('Reference (ካለ)', `<input name="reference">`)}${fld('ደረሰኝ', `<input type="file" id="promoreceipt" accept="image/*" required>`)}<button class="btn" type="submit">የቅድሚያ ክፍያ ላክ (${money(fee)})</button> <a class="btn line" href="#/dash/products">በኋላ</a></form></div>`;
      const sync = () => { const method = $('[name=method]:checked', m).value, list = accs.filter(a => a.kind === method); $('#promopaid').innerHTML = list.length ? list.map(a => `<option>${esc(a.label)}</option>`).join('') : '<option value="">—</option>'; $('#promopayer').value = method === 'telebirr' ? (prof.telebirr_number || prof.phone || '') : (prof.bank_account || ''); };
      $$('[name=method]', m).forEach(r => r.onchange = sync); sync();
      $('#promof').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), file = $('#promoreceipt').files[0]; guard($('#promof button[type=submit]'), async () => { await api.submitPromotionPayment({ listing_id: L.id, promotion_type: type, method: d.method, paid_to: d.paid_to, payer_account: d.payer.trim(), reference: (d.reference || '').trim(), file }); promoIntents.remove(L.id, type); toast('የቅድሚያ ክፍያዎ ለአድሚን ተልኳል ✓', 'ok'); H.go('/dash/products'); }); };
    },
    async products(m, q, ST) {
      const L = await api.myListings(), pays = await api.myPayments(), f = q.s || 'all';
      const groups = [['all', 'ሁሉም'], ['published', 'ታትመዋል'], ['pending', 'በግምገማ'], ['draft', 'ረቂቅ'], ['rejected', 'ውድቅ'], ['sold', 'ተሽጠዋል'], ['hidden', 'ተደብቀዋል']];
      const rows = L.filter(l => f === 'all' || l.status === f);
      m.innerHTML = head('የእኔ እቃዎች', `${L.length} እቃ`) + `<div class="pillrow" style="margin-bottom:14px">${groups.map(([k, t]) => `<button class="pill ${f === k ? 'on' : ''}" data-go="#/dash/products?s=${k}">${t} (${k === 'all' ? L.length : L.filter(l => l.status === k).length})</button>`).join('')}<a class="btn sm" href="#/dash/add" style="margin-left:auto">➕ አዲስ</a></div>` +
        tbl(['', 'እቃ', 'ዋጋ', 'ሁኔታ', 'እይታ', 'የተዘመነ', 'እርምጃ'], rows.map(l => {
          const rp = l.status === 'rejected' && pays.find(p => p.listing_id === l.id && p.status === 'rejected');
          return `<tr><td>${thumb(l)}</td><td><b>${esc(l.title)}</b><div class="mut sm-t">${esc(catName(l))} · ${l.condition === 'new' ? 'አዲስ' : 'ያገለገለ'}</div>${l.is_boosted ? '<div class="sm-t"><span class="badge featured">⚡ የፍለጋ ቅድሚያ ንቁ</span></div>' : ''}${l.is_featured ? '<div class="sm-t"><span class="badge featured">⭐ የሆም ቅድሚያ ንቁ</span></div>' : ''}${rp ? `<div class="sm-t" style="color:var(--bad)">ምክንያት: ${esc(rp.admin_note || '—')}</div>` : ''}</td><td>${money(l.price)}</td><td>${sb(l.status)}</td><td>${l.views || 0}</td><td class="sm-t">${ago(l.updated_at)}</td>
          <td><div class="acts">${l.status === 'published' ? `<a class="btn line sm" href="#/item/${esc(l.id)}">👁️</a>` : ''}<a class="btn line sm" href="#/dash/add?id=${esc(l.id)}">✏️ አስተካክል</a>
          ${['draft', 'rejected'].includes(l.status) ? `<a class="btn sm" href="#/dash/pay?id=${esc(l.id)}">💳 ${l.status === 'draft' ? 'ክፈል' : 'እንደገና ላክ'}</a>` : ''}
          ${l.status === 'published' ? `<button class="btn line sm" data-st="${esc(l.id)}|sold">✔ ተሽጧል</button><button class="btn line sm" data-st="${esc(l.id)}|hidden">🙈 ደብቅ</button>` : ''}${['hidden', 'sold'].includes(l.status) ? `<button class="btn line sm" data-st="${esc(l.id)}|published">↩ መልስ</button>` : ''}
          ${l.status === 'published' && String(ST.settings.boost_enabled) === 'true' ? `<a class="btn line sm" href="#/dash/promote?id=${esc(l.id)}&type=boost">${promoIntents.forListing(l.id).includes('boost') ? '⚡ የተመረጠውን ቀጥል' : '⚡ በፍለጋ ቅድሚያ'}</a>` : ''}${l.status === 'published' && String(ST.settings.featured_enabled) === 'true' ? `<a class="btn line sm" href="#/dash/promote?id=${esc(l.id)}&type=featured">${promoIntents.forListing(l.id).includes('featured') ? '⭐ የተመረጠውን ቀጥል' : '⭐ ከላይ አሳይ'}</a>` : ''}<button class="btn danger sm" data-del="${esc(l.id)}">🗑️</button></div></td></tr>`;
        }), 'እዚህ ምድብ ውስጥ እቃ የለም');
      m.onclick = e => {
        const s = e.target.closest('[data-st]'); if (s) { const [id, st] = s.dataset.st.split('|'); guard(s, async () => { await api.setStatus(id, st); toast('ተሳክቷል ✓', 'ok'); rerender(); }); }
        const d = e.target.closest('[data-del]'); if (d) { if (confirm('ይህን እቃ በእርግጥ መሰረዝ ይፈልጋሉ? ተመላሽ የለውም።')) guard(d, async () => { await api.removeListing(d.dataset.del); toast('ተሰርዟል', 'ok'); rerender(); }); }
      };
    },
    async payments(m) {
      const P = await api.myPayments();
      m.innerHTML = head('ክፍያዎቼ', 'የማስጫኛና የቅድሚያ ክፍያዎች ሁኔታ') + tbl(['ቀን', 'እቃ / አገልግሎት', 'መጠን', 'መንገድ', 'Ref', 'ሁኔታ', 'ማስታወሻ', ''], P.map(p => `<tr><td class="sm-t">${fmtDT(p.created_at)}</td><td>${esc(p.listing_title)}<div class="mut sm-t">${p.purpose === 'promotion' ? (p.promotion_type === 'featured' ? '⭐ በሆም ገጽ ቅድሚያ' : '⚡ በፍለጋ ቅድሚያ') : 'የማስጫኛ ክፍያ'}</div></td><td>${money(p.amount)}</td><td>${p.method === 'telebirr' ? 'ቴሌብር' : p.method === 'bank' ? 'ባንክ' : 'ነፃ'}</td><td>${esc(p.reference || '—')}</td><td>${sb(p.status)}</td><td class="sm-t">${esc(p.admin_note || '')}</td><td><div class="acts">${p.receipt_path ? `<button class="btn line sm" data-rc="${esc(p.receipt_path)}">🧾 ደረሰኝ</button>` : '<span class="mut sm-t">ደረሰኝ አያስፈልግም</span>'}${p.status === 'rejected' && p.listing_id && p.purpose !== 'promotion' ? `<a class="btn sm" href="#/dash/pay?id=${esc(p.listing_id)}">እንደገና ላክ</a>` : ''}</div></td></tr>`), 'ገና ክፍያ አልላኩም');
      m.onclick = e => { const b = e.target.closest('[data-rc]'); if (b) viewReceipt(b.dataset.rc); };
    },
    async profile(m, q, ST) {
      const p = ST.session.profile;
      m.innerHTML = head('መገለጫ', 'ስምዎ እና ስልክዎ እቃ ሲለጥፉ ይሞላሉ') + `<form id="prf" class="panel" style="max-width:620px"><div class="frow">${fld('ሙሉ ስም', `<input type="text" name="full_name" required value="${esc(p.full_name)}">`)}${fld('የሱቅ / የንግድ ስም (አማራጭ)', `<input type="text" name="shop_name" value="${esc(p.shop_name || '')}">`, 'ከሞሉት ገዢዎች እሱን ያያሉ')}</div><div class="frow">${fld('ስልክ', `<input type="tel" name="phone" required value="${esc(p.phone)}">`)}${fld('ከተማ', `<select name="city_choice" id="profilecity">${CITIES.map(c => `<option value="${c === 'ሌላ' ? '__other' : esc(c)}" ${p.city === c ? 'selected' : ''}>${c}</option>`).join('')}</select><input class="${p.city && p.city !== 'ሌላ' && !CITIES.slice(0,-1).includes(p.city) ? '' : 'hide'}" type="text" name="city_other" id="profilecityother" maxlength="100" value="${esc(p.city && p.city !== 'ሌላ' && !CITIES.slice(0,-1).includes(p.city) ? p.city : '')}" placeholder="ያሉበትን ከተማ ይጻፉ" style="margin-top:8px">`)}</div>
        <h3 style="margin-top:8px">የክፍያ መረጃ (ለክፍያ ማመሳከሪያ)</h3><div class="frow">${fld('የእርስዎ ቴሌብር ቁጥር', `<input type="tel" name="telebirr_number" value="${esc(p.telebirr_number || '')}">`)}${fld('ባንክ', `<input type="text" name="bank_name" value="${esc(p.bank_name || '')}" placeholder="CBE / Awash…">`)}</div>${fld('የባንክ አካውንት ቁጥር', `<input type="text" name="bank_account" value="${esc(p.bank_account || '')}">`)}<button class="btn" type="submit">አስቀምጥ</button></form>`;
      const profileCity = $('#profilecity'), profileCityOther = $('#profilecityother');
      const syncProfileCity = () => { const other = profileCity.value === '__other'; profileCityOther.classList.toggle('hide', !other); profileCityOther.required = other; if (!other) profileCityOther.value = ''; };
      if (p.city && (p.city === 'ሌላ' || !CITIES.slice(0,-1).includes(p.city))) profileCity.value = '__other'; syncProfileCity(); profileCity.onchange = syncProfileCity;
      $('#prf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); d.city = d.city_choice === '__other' ? (d.city_other || '').trim() : d.city_choice; if (!d.city) return toast('ከተማዎን ይምረጡ ወይም ይጻፉ', 'bad'); guard($('#prf button'), async () => { await api.updateProfile(d); await H.refreshSession(); toast('ተቀምጧል ✓', 'ok'); }); };
    }
  };

  async function viewReceipt(path) {
    try { const u = await api.receiptUrl(path); modal(`<h3>የክፍያ ደረሰኝ</h3><img class="receipt-img" src="${esc(u)}" alt="ደረሰኝ"><p class="c"><a class="btn line sm" href="${esc(u)}" target="_blank" rel="noopener">በአዲስ ትር ክፈት</a></p>`); } catch (e) { toast(e.message, 'bad'); }
  }

  /* =====================  ADMIN  ===================== */
  const accOnly = P => P.filter(p => p.status === 'accepted');
  const when = p => p.reviewed_at || p.created_at;
  const dkey = (iso, per) => {
    const d = new Date(iso), y = d.getFullYear(), mo = String(d.getMonth() + 1).padStart(2, '0'), da = String(d.getDate()).padStart(2, '0');
    if (per === 'year') return String(y); if (per === 'month') return `${y}-${mo}`; if (per === 'day') return `${y}-${mo}-${da}`;
    const w = new Date(y, d.getMonth(), d.getDate()); w.setDate(w.getDate() - ((w.getDay() + 6) % 7)); return `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`;
  };

  function reviewModal(p, L, after, ST) {
    const pend = p.status === 'pending', promotion = p.purpose === 'promotion';
    const purpose = promotion ? (p.promotion_type === 'featured' ? '⭐ በሆም ገጽ ቅድሚያ' : '⚡ በፍለጋ ቅድሚያ') : 'የእቃ ማስጫኛ';
    const receipt = p.receipt_path ? `<div><img class="receipt-img" id="rimg" alt="ደረሰኝ" style="max-height:60vh"><div class="c" style="margin-top:8px"><a id="rfull" class="btn line sm" target="_blank" rel="noopener">ሙሉ መጠን</a></div></div>` : `<div class="note ok">ነፃ አገልግሎት ነው፤ ደረሰኝ አያስፈልግም።</div>`;
    modal(`<h3>የክፍያ ግምገማ</h3><div class="rv">${receipt}
      <div><div class="facts" style="grid-template-columns:1fr"><div><b>የጥያቄ አይነት</b>${purpose}${promotion ? ` · ${Number(p.promotion_days || 7)} ቀን` : ''}</div><div><b>ሻጭ</b>${esc(p.seller_name)} · ${esc(p.seller_phone || '')}</div><div><b>እቃ</b>${esc(p.listing_title)}${L ? ` · ${money(L.price)}` : ''}</div><div><b>መጠን</b><span style="font-size:18px;font-weight:800">${money(p.amount)}</span></div><div><b>መንገድ → ወደ</b>${p.method === 'telebirr' ? 'ቴሌብር' : p.method === 'bank' ? 'ባንክ' : 'ነፃ'} → ${esc(p.paid_to || '—')}</div><div><b>ከየት (የሻጩ አካውንት)</b>${esc(p.payer_account || '—')}</div><div><b>Reference</b>${esc(p.reference || '—')}</div><div><b>የተላከበት</b>${fmtDT(p.created_at)}</div>${!pend ? `<div><b>ውሳኔ</b>${sb(p.status)} ${fmtDT(p.reviewed_at)} ${p.admin_note ? '— ' + esc(p.admin_note) : ''}</div>` : ''}</div>
      ${L ? `<a class="btn line sm" href="#/item/${esc(L.id)}" id="lv">እቃውን ይመልከቱ</a>` : ''}
      ${pend ? `<div class="fld" style="margin-top:12px"><label>ማስታወሻ (ውድቅ ለማድረግ ግዴታ)</label><textarea id="rn" style="min-height:70px" placeholder="${esc(H.copyText('copy_reject_placeholder', 'ለምሳሌ፦ መጠኑ {{fee}} ብር አይደለም / ደረሰኙ አይነበብም', effectiveFee(ST ? ST.settings : {})))}"></textarea></div><div style="display:flex;gap:10px"><button class="btn ok" id="rok">✔ ${promotion ? 'ተቀበል እና ቅድሚያ ስጥ' : 'ተቀበል እና አትም'}</button><button class="btn danger" id="rno">✖ ውድቅ አድርግ</button></div>` : ''}</div></div>`, true);
    if (p.receipt_path) api.receiptUrl(p.receipt_path).then(u => { if ($('#rimg')) $('#rimg').src = u; if ($('#rfull')) $('#rfull').href = u; }).catch(e => toast(e.message, 'bad'));
    if ($('#lv')) $('#lv').onclick = closeModal;
    if (pend) {
      const act = (acc, b) => guard(b, async () => { const note = $('#rn').value; if (!acc && !note.trim()) throw new Error('ውድቅ ለማድረግ ምክንያት ይጻፉ'); await api.adm.review(p.id, acc, note); closeModal(); toast(acc ? (promotion ? 'የቅድሚያ ጥያቄው ተፈቅዷል ✓' : 'ተቀብሏል — እቃው ታትሟል ✓') : 'ውድቅ ተደርጓል', acc ? 'ok' : ''); after(); });
      $('#rok').onclick = e => act(true, e.target); $('#rno').onclick = e => act(false, e.target);
    }
  }

  const ADM = {
    async marketing(m, q) {
      const days = [7, 30, 90].includes(Number(q.days)) ? Number(q.days) : 30;
      const A = await api.adm.analyticsSummary(days);
      const number = v => Number(v || 0).toLocaleString('en-US');

      const dailyRows = (A.daily || []).slice().reverse().map(d => `
        <tr><td>${esc(String(d.day || '').slice(0, 10))}</td><td>${number(d.page_views)}</td><td>${number(d.visitors)}</td></tr>
      `);
      const productRows = (A.top_products || []).map(p => `
        <tr><td><a href="#/item/${esc(p.listing_id || '')}" style="text-decoration:underline">${esc(p.title || '—')}</a></td><td><b>${number(p.views)}</b></td></tr>
      `);
      const searchRows = (A.top_searches || []).map(s => `
        <tr><td>${esc(s.term || '')}</td><td><b>${number(s.searches)}</b></td></tr>
      `);
      const sourceRows = (A.sources || []).map(s => `
        <tr><td>${esc(s.source || 'direct')}</td><td><b>${number(s.visits)}</b></td></tr>
      `);

      m.innerHTML =
        head('📣 Marketing Analytics', 'የHBMR Market ጎብኚዎችን፣ የእቃ እይታንና የSearch እንቅስቃሴን ይከታተሉ።') +
        `<form class="toolbar" id="marketingRange">
          <label>የሪፖርት ጊዜ</label>
          <select name="days">
            <option value="7" ${days === 7 ? 'selected' : ''}>የመጨረሻ 7 ቀናት</option>
            <option value="30" ${days === 30 ? 'selected' : ''}>የመጨረሻ 30 ቀናት</option>
            <option value="90" ${days === 90 ? 'selected' : ''}>የመጨረሻ 90 ቀናት</option>
          </select>
          <button class="btn sm" type="submit">ሪፖርት አሳይ</button>
        </form>` +
        `<div class="kpis">
          ${kpi('ጠቅላላ ገጽ እይታ', number(A.page_views), 1)}
          ${kpi('ልዩ ጎብኚዎች', number(A.unique_visitors))}
          ${kpi('Sessions', number(A.sessions))}
          ${kpi('የምርት እይታ', number(A.product_views))}
          ${kpi('Searches', number(A.searches))}
          ${kpi('PWA Installs (tracked)', number(A.installs))}
        </div>` +
        `<div class="panel"><h3>📅 የዕለት ሪፖርት</h3>${tbl(['ቀን', 'Page Views', 'Visitors'], dailyRows, 'በዚህ ጊዜ የተመዘገበ ጉብኝት የለም።')}</div>` +
        `<div class="panel"><h3>🔥 በብዛት የታዩ ምርቶች</h3>${tbl(['የምርት ስም', 'Views'], productRows, 'የምርት እይታ ገና አልተመዘገበም።')}</div>` +
        `<div class="panel"><h3>🔎 በብዛት የተፈለጉ ቃላት</h3>${tbl(['Search Term', 'Searches'], searchRows, 'Search ገና አልተመዘገበም።')}</div>` +
        `<div class="panel"><h3>🌍 የጎብኚዎች መገኛ (Traffic Sources)</h3>${tbl(['Source', 'Visits'], sourceRows, 'የTraffic Source መረጃ የለም።')}</div>` +
        `<div class="note info">ማስታወሻ፦ እነዚህ ከAnalytics ስርዓቱ መጀመሪያ ቀን ጀምሮ የተመዘገቡ መረጃዎች ናቸው። ከዚያ በፊት የነበሩ ጎብኚዎች በኋላ ተመልሰው አይታዩም።</div>`;

      $('#marketingRange').onsubmit = e => {
        e.preventDefault();
        const d = new FormData(e.target);
        location.hash = '#/dash/marketing?days=' + encodeURIComponent(d.get('days'));
      };
    },
    async overview(m) {
      const [P, L, S] = await Promise.all([api.adm.payments(), api.adm.listings(), api.adm.sellers()]);
      const A = accOnly(P), pend = P.filter(p => p.status === 'pending'), sum = a => a.reduce((x, p) => x + Number(p.amount), 0);
      const td = dkey(new Date().toISOString(), 'day'), mo = dkey(new Date().toISOString(), 'month');
      m.innerHTML = head('የአድሚን አጠቃላይ እይታ', 'ዛሬ የሚፈልግ ነገር') + `<div class="kpis">${kpi('ክፍያ እየጠበቀ', pend.length, 1)}${kpi('የታተሙ እቃዎች', L.filter(l => l.status === 'published').length)}${kpi('ሻጮች', S.length)}${kpi('ዛሬ የተሰበሰበ', money(sum(A.filter(p => dkey(when(p), 'day') === td))))}${kpi('የዚህ ወር', money(sum(A.filter(p => dkey(when(p), 'month') === mo))))}${kpi('ጠቅላላ ገቢ', money(sum(A)))}${kpi('ውድቅ የሆኑ ክፍያዎች', P.filter(p => p.status === 'rejected').length)}</div>
        <h3>ግምገማ የሚጠብቁ ክፍያዎች</h3>${tbl(['የተላከ', 'ሻጭ', 'እቃ', 'መጠን', ''], pend.slice(0, 6).map(p => `<tr><td class="sm-t">${ago(p.created_at)}</td><td>${esc(p.seller_name)}</td><td>${esc(p.listing_title)}</td><td>${money(p.amount)}</td><td><a class="btn sm" href="#/dash/review">ገምግም</a></td></tr>`), 'ምንም የሚጠብቅ ክፍያ የለም 🎉')}`;
    },
    async review(m, q, ST) {
      const pend = await api.adm.pendingPayments();
      m.innerHTML = head('የክፍያ ግምገማ', `${pend.length} ጥያቄ ይጠብቃል (ቀድሞ የተላከው መጀመሪያ)`) + tbl(['የተላከ', 'አይነት', 'ሻጭ', 'እቃ', 'መጠን', 'መንገድ', 'Ref', ''], pend.map(p => `<tr><td class="sm-t">${fmtDT(p.created_at)}</td><td>${p.purpose === 'promotion' ? (p.promotion_type === 'featured' ? '⭐ ሆም ቅድሚያ' : '⚡ ፍለጋ ቅድሚያ') : 'ማስጫን'}</td><td><b>${esc(p.seller_name)}</b><div class="mut sm-t">${esc(p.seller_phone || '')}</div></td><td>${esc(p.listing_title)}</td><td>${money(p.amount)}</td><td>${p.method === 'telebirr' ? 'ቴሌብር' : p.method === 'bank' ? 'ባንክ' : 'ነፃ'} → ${esc(p.paid_to || '')}</td><td>${esc(p.reference || '—')}</td><td><button class="btn sm" data-rv="${esc(p.id)}">${p.receipt_path ? '🧾 ደረሰኝ ተመልከት' : 'ጥያቄ ገምግም'}</button></td></tr>`), 'ምንም የሚጠብቅ ክፍያ የለም 🎉');
      m.onclick = e => { const b = e.target.closest('[data-rv]'); if (b) { const p = pend.find(x => x.id === b.dataset.rv); if (p) reviewModal(p, null, rerender, ST); } };
    },
    async history(m, q, ST) {
      const [P, L] = await Promise.all([api.adm.payments(), api.adm.listings()]), st = q.s === 'rejected' ? 'rejected' : 'accepted', t = (q.t || '').toLowerCase(), from = q.from || '', to = q.to || '';
      let rows = P.filter(p => p.status === st).sort((a, b) => new Date(when(b)) - new Date(when(a)));
      if (t) rows = rows.filter(p => (p.seller_name + ' ' + p.listing_title + ' ' + (p.reference || '') + ' ' + (p.seller_phone || '')).toLowerCase().includes(t));
      if (from) rows = rows.filter(p => dkey(when(p), 'day') >= from); if (to) rows = rows.filter(p => dkey(when(p), 'day') <= to);
      const tot = rows.reduce((a, p) => a + Number(p.amount), 0);
      m.innerHTML = head('ታሪክ — የጸደቁ እና የተሰረዙ', 'ዝርዝር መረጃ ለማየት ረድፉን ይጫኑ') + `<div class="pillrow" style="margin-bottom:12px"><button class="pill ${st === 'accepted' ? 'on' : ''}" data-go="#/dash/history?s=accepted">✔ የጸደቁ (${P.filter(p => p.status === 'accepted').length})</button><button class="pill ${st === 'rejected' ? 'on' : ''}" data-go="#/dash/history?s=rejected">✖ ውድቅ የተደረጉ (${P.filter(p => p.status === 'rejected').length})</button></div>
        <form class="toolbar" id="hf"><input type="search" name="t" placeholder="ሻጭ፣ እቃ፣ ስልክ፣ Ref…" value="${esc(q.t || '')}"><label class="sm-t">ከ <input type="date" name="from" value="${esc(from)}"></label><label class="sm-t">እስከ <input type="date" name="to" value="${esc(to)}"></label><button class="btn sm" type="submit">አጣራ</button><button class="btn line sm" type="button" id="hx">⬇ CSV</button></form>
        <div class="kpis" style="margin-bottom:14px">${kpi('ብዛት', rows.length)}${kpi('ድምር', money(tot))}</div>` +
        tbl(['ውሳኔ ቀን', 'አይነት', 'ሻጭ', 'እቃ', 'መጠን', 'መንገድ', 'የሻጭ አካውንት', 'Ref', st === 'rejected' ? 'ምክንያት' : 'ሁኔታ'], rows.map(p => `<tr style="cursor:pointer" data-rv="${esc(p.id)}"><td class="sm-t">${fmtDT(when(p))}</td><td>${p.purpose === 'promotion' ? (p.promotion_type === 'featured' ? '⭐ ሆም ቅድሚያ' : '⚡ ፍለጋ ቅድሚያ') : 'ማስጫን'}</td><td><b>${esc(p.seller_name)}</b><div class="mut sm-t">${esc(p.seller_phone || '')}</div></td><td>${esc(p.listing_title)}</td><td>${money(p.amount)}</td><td>${p.method === 'telebirr' ? 'ቴሌብር' : p.method === 'bank' ? 'ባንክ' : 'ነፃ'} → ${esc(p.paid_to || '')}</td><td>${esc(p.payer_account || '—')}</td><td>${esc(p.reference || '—')}</td><td>${st === 'rejected' ? esc(p.admin_note || '') : sb('accepted')}</td></tr>`), 'ምንም አልተገኘም');
      $('#hf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); location.hash = '#/dash/history?s=' + st + Object.entries(d).filter(([, v]) => v).map(([k, v]) => '&' + k + '=' + encodeURIComponent(v)).join(''); };
      $('#hx').onclick = () => csv(`hbmr-${st}.csv`, [['date', 'seller', 'phone', 'listing', 'amount', 'method', 'paid_to', 'payer_account', 'reference', 'note']].concat(rows.map(p => [when(p), p.seller_name, p.seller_phone, p.listing_title, p.amount, p.method, p.paid_to, p.payer_account, p.reference, p.admin_note])));
      m.onclick = e => { const b = e.target.closest('[data-rv]'); if (b) { const p = P.find(x => x.id === b.dataset.rv); reviewModal(p, L.find(l => l.id === p.listing_id), rerender, ST); } };
    },
    async listings(m, q) {
      const L = await api.adm.listings(), f = q.s || 'all', t = (q.t || '').toLowerCase();
      const rows = L.filter(l => (f === 'all' || l.status === f) && (!t || (l.title + ' ' + l.seller_name).toLowerCase().includes(t)));
      m.innerHTML = head('ሁሉም እቃዎች', `${L.length} እቃ`) + `<form class="toolbar" id="lf2"><select name="s">${['all', 'published', 'pending', 'draft', 'rejected', 'sold', 'hidden'].map(s => `<option value="${s}" ${f === s ? 'selected' : ''}>${s === 'all' ? 'ሁሉም ሁኔታ' : stLabel[s]}</option>`).join('')}</select><input type="search" name="t" value="${esc(q.t || '')}" placeholder="እቃ ወይም ሻጭ…"><button class="btn sm" type="submit">አጣራ</button></form>` +
        tbl(['', 'እቃ', 'ሻጭ', 'ዋጋ', 'ሁኔታ', 'እይታ', 'እርምጃ'], rows.slice(0, 300).map(l => `<tr><td>${thumb(l)}</td><td><b>${esc(l.title)}</b><div class="mut sm-t">${esc(catName(l))} · ${l.condition === 'new' ? 'አዲስ' : 'ያገለገለ'}</div></td><td>${esc(l.seller_name)}<div class="mut sm-t">${esc(l.phone)}</div></td><td>${money(l.price)}</td><td>${sb(l.status)}</td><td>${l.views || 0}</td><td><div class="acts"><a class="btn line sm" href="#/item/${esc(l.id)}">👁️</a>${l.status === 'published' ? `<button class="btn line sm" data-ls="${esc(l.id)}|hidden">🙈 አውርድ</button>` : ''}${l.status === 'hidden' ? `<button class="btn line sm" data-ls="${esc(l.id)}|published">↩ አትም</button>` : ''}<button class="btn danger sm" data-ld="${esc(l.id)}">🗑️</button></div></td></tr>`), 'እቃ የለም');
      $('#lf2').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); location.hash = `#/dash/listings?s=${d.s}&t=${encodeURIComponent(d.t)}`; };
      m.onclick = e => { const s = e.target.closest('[data-ls]'); if (s) { const [id, st] = s.dataset.ls.split('|'); guard(s, async () => { await api.adm.setListing(id, st === 'published' ? { status: st, published_at: new Date().toISOString() } : { status: st }); toast('ተሳክቷል ✓', 'ok'); rerender(); }); } const d = e.target.closest('[data-ld]'); if (d && confirm('እቃውን መሰረዝ ይፈልጋሉ?')) guard(d, async () => { await api.adm.delListing(d.dataset.ld); toast('ተሰርዟል'); rerender(); }); };
    },
    async sellers(m) {
      const [S, L, P] = await Promise.all([api.adm.sellers(), api.adm.listings(), api.adm.payments()]);
      m.innerHTML = head('ሻጮች', `${S.length} የተመዘገቡ ሻጮች`) + tbl(['ሻጭ', 'ኢሜይል / ስልክ', 'ከተማ', 'የክፍያ መረጃቸው', 'እቃዎች', 'የከፈሉት', 'ተመዘገቡ', 'ሁኔታ', ''], S.map(s => { const mine = L.filter(l => l.seller_id === s.id), paid = accOnly(P.filter(p => p.seller_id === s.id)).reduce((a, p) => a + Number(p.amount), 0); return `<tr><td><b>${esc(s.full_name)}</b>${s.shop_name ? `<div class="mut sm-t">${esc(s.shop_name)}</div>` : ''}</td><td class="sm-t">${esc(s.email || '')}<br>${esc(s.phone || '')}</td><td>${esc(s.city || '')}</td><td class="sm-t">ቴሌብር: ${esc(s.telebirr_number || '—')}<br>${esc(s.bank_name || 'ባንክ')}: ${esc(s.bank_account || '—')}</td><td>${mine.filter(l => l.status === 'published').length} / ${mine.length}</td><td>${money(paid)}</td><td class="sm-t">${fmtDate(s.created_at)}</td><td>${s.status === 'suspended' ? '<span class="badge rejected">ታግዷል</span>' : '<span class="badge published">ንቁ</span>'}</td><td><button class="btn ${s.status === 'suspended' ? 'ok' : 'danger'} sm" data-ss="${esc(s.id)}|${s.status === 'suspended' ? 'active' : 'suspended'}">${s.status === 'suspended' ? 'አንቃ' : 'አግድ'}</button></td></tr>`; }), 'ሻጭ የለም');
      m.onclick = e => { const b = e.target.closest('[data-ss]'); if (b) { const [id, st] = b.dataset.ss.split('|'); if (st === 'suspended' && !confirm('ሻጩን ማገድ ይፈልጋሉ?')) return; guard(b, async () => { await api.adm.setSeller(id, st); toast('ተሳክቷል ✓', 'ok'); rerender(); }); } };
    },
    async audit(m, q) {
      const P = await api.adm.payments(), per = ['day', 'week', 'month', 'year'].includes(q.per) ? q.per : 'day', from = q.from || '', to = q.to || '';
      const names = { day: 'ቀን', week: 'ሳምንት (ከሰኞ)', month: 'ወር', year: 'ዓመት' };
      const inR = p => { const d = dkey(when(p), 'day'); return (!from || d >= from) && (!to || d <= to); };
      const rows = P.filter(p => p.status !== 'pending' && inR(p)), g = {};
      rows.forEach(p => { const k = dkey(when(p), per); const o = g[k] || (g[k] = { k, n: 0, sum: 0, rej: 0, tele: 0, bank: 0 }); if (p.status === 'accepted') { o.n++; o.sum += Number(p.amount); if (p.method === 'telebirr') o.tele += Number(p.amount); else if (p.method === 'bank') o.bank += Number(p.amount); } else o.rej++; });
      const list = Object.values(g).sort((a, b) => b.k.localeCompare(a.k)), tot = list.reduce((a, o) => a + o.sum, 0), cnt = list.reduce((a, o) => a + o.n, 0), mx = Math.max(1, ...list.map(o => o.sum));
      m.innerHTML = head('የክፍያ ኦዲት', 'የማስጫኛና የቅድሚያ አገልግሎት ገቢ (ተቀባይነት ያገኙ ብቻ ይቆጠራሉ)') +
        `<form class="toolbar" id="af2"><div class="pillrow">${Object.entries(names).map(([k, t]) => `<button type="button" class="pill ${per === k ? 'on' : ''}" data-per="${k}">${t}</button>`).join('')}</div><label class="sm-t">ከ <input type="date" name="from" value="${esc(from)}"></label><label class="sm-t">እስከ <input type="date" name="to" value="${esc(to)}"></label><button class="btn sm" type="submit">አጣራ</button><button class="btn line sm" type="button" id="ax">⬇ CSV</button></form>
        <div class="kpis">${kpi('ጠቅላላ የተሰበሰበ', money(tot), 1)}${kpi('የጸደቁ ክፍያዎች', cnt)}${kpi('ውድቅ የሆኑ', list.reduce((a, o) => a + o.rej, 0))}${kpi('አማካይ በ' + names[per].split(' ')[0], money(list.length ? Math.round(tot / list.length) : 0))}</div>
        ${list.length ? `<div class="panel" style="margin-bottom:16px"><h3>የቅርብ ${Math.min(12, list.length)} ${names[per].split(' ')[0]}</h3>${list.slice(0, 12).reverse().map(o => `<div class="bar"><span>${o.k}</span><div class="t"><i style="width:${Math.max(2, o.sum / mx * 100)}%"></i></div><b>${money(o.sum)}</b></div>`).join('')}</div>` : ''}` +
        tbl([names[per].split(' ')[0], 'የጸደቁ ብዛት', 'የተሰበሰበ', 'ቴሌብር', 'ባንክ', 'ውድቅ'], list.map(o => `<tr><td><b>${o.k}</b></td><td>${o.n}</td><td><b>${money(o.sum)}</b></td><td>${money(o.tele)}</td><td>${money(o.bank)}</td><td>${o.rej}</td></tr>`).concat(list.length ? [`<tr style="background:var(--soft);font-weight:800"><td>ጠቅላላ</td><td>${cnt}</td><td>${money(tot)}</td><td>${money(list.reduce((a, o) => a + o.tele, 0))}</td><td>${money(list.reduce((a, o) => a + o.bank, 0))}</td><td>${list.reduce((a, o) => a + o.rej, 0)}</td></tr>`] : []), 'በዚህ ጊዜ ምንም ክፍያ የለም');
      $$('[data-per]', m).forEach(b => b.onclick = () => location.hash = `#/dash/audit?per=${b.dataset.per}${from ? '&from=' + from : ''}${to ? '&to=' + to : ''}`);
      $('#af2').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); location.hash = `#/dash/audit?per=${per}${d.from ? '&from=' + d.from : ''}${d.to ? '&to=' + d.to : ''}`; };
      $('#ax').onclick = () => csv(`hbmr-audit-${per}.csv`, [[names[per], 'accepted_count', 'total_birr', 'telebirr', 'bank', 'rejected']].concat(list.map(o => [o.k, o.n, o.sum, o.tele, o.bank, o.rej])));
    },
    async accounts(m) {
      const A = await api.adm.accounts();
      m.innerHTML = head('የክፍያ አካውንቶች', 'ሻጮች የማሳተሚያውን ክፍያ የሚልኩባቸው የቴሌብር እና የባንክ ቁጥሮች — በሻጭ ክፍያ ገጽ ላይ በዝርዝር ይታያሉ') + `<form id="ac" class="panel" style="max-width:720px;margin-bottom:18px"><h3 id="act">አዲስ አካውንት ጨምር</h3><input type="hidden" name="id"><div class="frow">${fld('አይነት', `<select name="kind"><option value="telebirr">ቴሌብር</option><option value="bank">ባንክ</option></select>`)}${fld('ስም (ለምሳሌ፦ Telebirr / CBE)', `<input type="text" name="label" required>`)}</div><div class="frow">${fld('ቁጥር', `<input type="text" name="number" required>`)}${fld('የአካውንት ባለቤት', `<input type="text" name="holder">`)}</div><label class="chk" style="margin-bottom:12px"><input type="checkbox" name="active" checked> ለሻጮች ይታይ</label><button class="btn" type="submit">አስቀምጥ</button> <button class="btn line" type="button" id="acx" hidden>ሰርዝ</button></form>` +
        tbl(['አይነት', 'ስም', 'ቁጥር', 'ባለቤት', 'ሁኔታ', ''], A.map(a => `<tr><td>${a.kind === 'telebirr' ? 'ቴሌብር' : 'ባንክ'}</td><td>${esc(a.label)}</td><td><b>${esc(a.number)}</b></td><td>${esc(a.holder || '')}</td><td>${a.active ? '<span class="badge published">ንቁ</span>' : '<span class="badge draft">የተደበቀ</span>'}</td><td><div class="acts"><button class="btn line sm" data-ed="${esc(a.id)}">✏️</button><button class="btn danger sm" data-dl="${esc(a.id)}">🗑️</button></div></td></tr>`), 'አካውንት የለም');
      const f = $('#ac');
      m.onclick = e => { const ed = e.target.closest('[data-ed]'); if (ed) { const a = A.find(x => x.id === ed.dataset.ed); ['id', 'kind', 'label', 'number', 'holder'].forEach(k => f[k].value = a[k] || ''); f.active.checked = !!a.active; $('#act').textContent = 'አካውንት አስተካክል'; $('#acx').hidden = false; f.scrollIntoView({ behavior: 'smooth' }); } const dl = e.target.closest('[data-dl]'); if (dl && confirm('አካውንቱን ሰርዝ?')) guard(dl, async () => { await api.adm.delAccount(dl.dataset.dl); rerender(); }); if (e.target.id === 'acx') rerender(); };
      f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); const a = { kind: d.kind, label: d.label.trim(), number: d.number.trim(), holder: d.holder, active: !!d.active }; if (d.id) a.id = d.id; guard(f.querySelector('button[type=submit]'), async () => { await api.adm.saveAccount(a); toast('ተቀምጧል ✓', 'ok'); rerender(); }); };
    },
    async categories(m, q, ST) {
      const [L] = await Promise.all([api.adm.listings()]), C = await api.categories();
      const cust = {}; L.filter(l => !l.category_id && l.custom_category).forEach(l => { const k = l.custom_category.trim(); cust[k] = (cust[k] || 0) + 1; });
      m.innerHTML = head('ምድቦች', 'ሻጮች የሚመርጡት ዝርዝር') + `<form id="cf2" class="panel toolbar" style="max-width:720px"><input type="text" name="icon" placeholder="🙂" style="width:70px;min-width:70px" maxlength="4"><input type="text" name="name_am" placeholder="የምድብ ስም (አማርኛ)" required><input type="text" name="name_en" placeholder="English (ከፈለጉ)"><button class="btn" type="submit">➕ ጨምር</button></form>` +
        tbl(['', 'ምድብ', 'የታተሙ እቃዎች', ''], C.map(c => `<tr><td style="font-size:22px">${esc(c.icon)}</td><td><b>${esc(c.name_am)}</b><div class="mut sm-t">${esc(c.name_en || '')} · ${esc(c.id)}</div></td><td>${L.filter(l => l.category_id === c.id && l.status === 'published').length}</td><td><button class="btn danger sm" data-cd="${esc(c.id)}">🗑️</button></td></tr>`)) +
        `<h3 style="margin-top:24px">ሻጮች የጻፏቸው ምድቦች ("ሌላ")</h3>` + tbl(['የተጻፈ ምድብ', 'ብዛት', ''], Object.entries(cust).map(([k, n]) => `<tr><td>${esc(k)}</td><td>${n}</td><td><button class="btn ghost sm" data-ca="${esc(k)}">ወደ ዝርዝር አክል</button></td></tr>`), 'ምንም የለም');
      $('#cf2').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); guard(e.target.querySelector('button'), async () => { await api.adm.saveCategory({ id: slug(d.name_en) !== '' && d.name_en ? slug(d.name_en) : 'c' + Date.now().toString(36), name_am: d.name_am.trim(), name_en: d.name_en, icon: d.icon || '🏷️' }); await refreshCats(ST); toast('ተጨምሯል ✓', 'ok'); rerender(); }); };
      m.onclick = e => { const d = e.target.closest('[data-cd]'); if (d && confirm('ምድቡን ሰርዝ? እቃዎች ወደ "ሌላ" ይዛወራሉ።')) guard(d, async () => { await api.adm.delCategory(d.dataset.cd); await refreshCats(ST); rerender(); }); const a = e.target.closest('[data-ca]'); if (a) guard(a, async () => { const name = a.dataset.ca, id = 'c' + Date.now().toString(36); await api.adm.saveCategory({ id, name_am: name, name_en: '', icon: '🏷️' }); const mine = L.filter(l => !l.category_id && (l.custom_category || '').trim() === name); for (const l of mine) await api.adm.setListing(l.id, { category_id: id, custom_category: null }); await refreshCats(ST); toast('ተጨምሯል ✓', 'ok'); rerender(); }); };
    },
    async ads(m, q) {
      const A = await api.adm.ads(); let edit = q.id ? A.find(a => a.id === q.id) : null;
      m.innerHTML = head('ማስታወቂያዎች', 'በሆም ገጽ ላይ የሚታዩ የምስል / ቪዲዮ ማስታወቂያዎች') + `<form id="adf" class="panel" style="max-width:760px;margin-bottom:18px"><h3>${edit ? 'ማስታወቂያ አስተካክል' : 'አዲስ ማስታወቂያ'}</h3><input type="hidden" name="id" value="${edit ? edit.id : ''}">
        <div class="frow">${fld('ርዕስ (የአስተዋዋቂ ስም)', `<input type="text" name="title" required value="${esc(edit ? edit.title : '')}">`)}${fld('አይነት', `<select name="kind"><option value="image" ${edit && edit.kind === 'image' ? 'selected' : ''}>🖼️ ምስል</option><option value="video" ${edit && edit.kind === 'video' ? 'selected' : ''}>🎬 ቪዲዮ</option></select>`)}</div>
        ${fld('ምስል / ቪዲዮ', `<input type="file" id="adfile" accept="image/*,video/*"><input type="url" name="media_url" id="adurl" placeholder="ወይም ሊንክ ይለጥፉ (https://…)" style="margin-top:8px" value="${esc(edit ? edit.media_url : '')}">`, api.mode === 'demo' ? 'ዴሞ: ፎቶ መስቀል ይቻላል፤ ቪዲዮ ለመጠቀም ሊንክ ይለጥፉ።' : 'ቪዲዮ እስከ 45MB')}
        <div class="frow">${fld('ዋና ርዕስ (በስላይድ ላይ)', `<input type="text" name="headline" value="${esc(edit ? edit.headline || '' : '')}">`)}${fld('ንዑስ ጽሑፍ', `<input type="text" name="subline" value="${esc(edit ? edit.subline || '' : '')}">`)}</div>
        <div class="frow">${fld('የአስተዋዋቂው ሊንክ', `<input type="url" name="link_url" placeholder="https://…" value="${esc(edit ? edit.link_url || '' : '')}">`)}${fld('የት ይታይ', `<select name="placement"><option value="hero" ${edit && edit.placement === 'hero' ? 'selected' : ''}>ሆም ዋና ስላይደር</option><option value="banner" ${edit && edit.placement === 'banner' ? 'selected' : ''}>ሆም ባነር</option></select>`)}</div>
        <div class="frow">${fld('ከ ቀን', `<input type="date" name="starts_on" value="${esc(edit ? edit.starts_on || '' : '')}">`)}${fld('እስከ ቀን', `<input type="date" name="ends_on" value="${esc(edit ? edit.ends_on || '' : '')}">`)}</div>
        <label class="chk" style="margin-bottom:12px"><input type="checkbox" name="active" ${!edit || edit.active ? 'checked' : ''}> ንቁ (ይታይ)</label><button class="btn" type="submit">አስቀምጥ</button> ${edit ? '<a class="btn line" href="#/dash/ads">ሰርዝ</a>' : ''}</form>` +
        tbl(['ቅድመ እይታ', 'ርዕስ', 'የት', 'ቀናት', 'ሁኔታ', ''], A.map(a => `<tr><td>${a.kind === 'video' ? '🎬' : `<img class="thumb" src="${esc(a.media_url)}" alt="">`}</td><td><b>${esc(a.title)}</b><div class="mut sm-t">${esc(a.headline || '')}</div></td><td>${a.placement === 'hero' ? 'ስላይደር' : 'ባነር'}</td><td class="sm-t">${esc(a.starts_on || '—')} → ${esc(a.ends_on || '—')}</td><td>${a.active ? '<span class="badge published">ንቁ</span>' : '<span class="badge draft">ጠፍቷል</span>'}</td><td><div class="acts"><button class="btn line sm" data-at="${esc(a.id)}">${a.active ? 'አጥፋ' : 'አብራ'}</button><a class="btn line sm" href="#/dash/ads?id=${esc(a.id)}">✏️</a><button class="btn danger sm" data-ad="${esc(a.id)}">🗑️</button></div></td></tr>`), 'ማስታወቂያ የለም');
      $('#adf').onsubmit = e => { e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f)), file = $('#adfile').files[0]; guard(f.querySelector('button[type=submit]'), async () => { let url = d.media_url; if (file) url = await api.adm.uploadAd(file); if (!url) throw new Error('ምስል/ቪዲዮ ወይም ሊንክ ያስገቡ'); const a = { title: d.title, kind: d.kind, media_url: url, link_url: d.link_url || null, headline: d.headline, subline: d.subline, placement: d.placement, active: !!d.active, starts_on: d.starts_on || null, ends_on: d.ends_on || null }; if (d.id) a.id = d.id; await api.adm.saveAd(a); toast('ተቀምጧል ✓', 'ok'); H.go('/dash/ads'); }); };
      m.onclick = e => { const t = e.target.closest('[data-at]'); if (t) { const a = A.find(x => x.id === t.dataset.at); guard(t, async () => { await api.adm.saveAd({ ...a, active: !a.active }); rerender(); }); } const d = e.target.closest('[data-ad]'); if (d && confirm('ማስታወቂያውን ሰርዝ?')) guard(d, async () => { await api.adm.delAd(d.dataset.ad); rerender(); }); };
    },
    async inquiries(m) {
      const I = await api.adm.inquiries();
      m.innerHTML = head('የማስታወቂያ ጥያቄዎች', 'ከ "ስለ እኛ" ቅጽ የመጡ መልዕክቶች') + tbl(['ቀን', 'ስም', 'ስልክ', 'መልዕክት', 'ሁኔታ', ''], I.map(i => `<tr><td class="sm-t">${fmtDT(i.created_at)}</td><td>${esc(i.name || '')}</td><td><a href="tel:${esc(H.tel(i.phone))}" style="font-weight:700;text-decoration:underline">${esc(i.phone)}</a></td><td style="max-width:360px">${esc(i.message)}</td><td>${i.handled ? '<span class="badge published">ተመልሷል</span>' : '<span class="badge pending">አዲስ</span>'}</td><td><div class="acts"><button class="btn line sm" data-ih="${esc(i.id)}|${i.handled ? 0 : 1}">${i.handled ? '↩ አዲስ አድርግ' : '✔ ተመልሷል'}</button><button class="btn danger sm" data-id="${esc(i.id)}">🗑️</button></div></td></tr>`), 'ጥያቄ የለም');
      m.onclick = e => { const h = e.target.closest('[data-ih]'); if (h) { const [id, v] = h.dataset.ih.split('|'); guard(h, async () => { await api.adm.setInquiry(id, v === '1'); rerender(); }); } const d = e.target.closest('[data-id]'); if (d && confirm('ሰርዝ?')) guard(d, async () => { await api.adm.delInquiry(d.dataset.id); rerender(); }); };
    },
    async reports(m) {
      const R = await api.adm.reports();
      m.innerHTML = head('ሪፖርቶች', 'ገዢዎች ያሳወቋቸው ዝርዝሮች') + tbl(['ቀን', 'እቃ', 'ምክንያት', 'ሁኔታ', ''], R.map(r => `<tr><td class="sm-t">${fmtDT(r.created_at)}</td><td>${r.listing_id ? `<a href="#/item/${esc(r.listing_id)}" style="text-decoration:underline">${esc(r.listing_title || r.listing_id)}</a>` : esc(r.listing_title || '')}</td><td>${esc(r.reason)}</td><td>${r.handled ? '<span class="badge published">ታይቷል</span>' : '<span class="badge pending">አዲስ</span>'}</td><td><button class="btn line sm" data-rh="${esc(r.id)}|${r.handled ? 0 : 1}">${r.handled ? '↩' : '✔ ታይቷል'}</button></td></tr>`), 'ሪፖርት የለም');
      m.onclick = e => { const h = e.target.closest('[data-rh]'); if (h) { const [id, v] = h.dataset.rh.split('|'); guard(h, async () => { await api.adm.setReport(id, v === '1'); rerender(); }); } };
    },
    async pricing(m, q, ST) {
      const S = await api.settings(), fee = effectiveFee(S), baseFee = Math.max(0, Number(S.publish_fee == null || S.publish_fee === '' ? 50 : S.publish_fee) || 0);
      const type = S.promo_type === 'fixed' ? 'fixed' : 'percent', v = (k, fallback = '') => esc(S[k] == null ? fallback : S[k]);
      const defaultBannerOffer = type === 'fixed' ? `የማስጫኛ ክፍያ ${Number(S.promo_value || 0).toLocaleString('en-US')} ብር ቅናሽ` : `የማስጫኛ ክፍያ ${Math.min(100, Number(S.promo_value || 0)).toLocaleString('en-US')}% ቅናሽ`;
      m.innerHTML = head('ክፍያዎችና ቅናሾች', 'የማስጫኛ ክፍያ፣ ቅናሾች፣ የፕሮዳክት ቅድሚያ አገልግሎቶችና በድረ-ገጹ ላይ የሚታዩ የክፍያ ጽሑፎችን ከዚህ ይቆጣጠሩ።') + `<form id="priceform" class="panel" style="max-width:820px">
        <h3>1. መደበኛ የማስጫኛ ክፍያ</h3>${fld('መደበኛ ክፍያ (ብር)', `<input type="number" name="publish_fee" min="0" step="0.01" required value="${baseFee}">`, '0 ብር ካደረጉት ነፃ ይሆናል፤ ግን አድሚን ከማጽደቁ በፊት አይታተምም።')}
        <hr><h3>2. የማስጫኛ ቅናሽ</h3><label class="chk"><input type="checkbox" name="promo_enabled" ${String(S.promo_enabled) === 'true' ? 'checked' : ''}> ቅናሹን አብራ</label><div class="frow">${fld('የቅናሽ አይነት', `<select name="promo_type"><option value="percent" ${type === 'percent' ? 'selected' : ''}>በመቶኛ (%)</option><option value="fixed" ${type === 'fixed' ? 'selected' : ''}>በብር (ቋሚ ቅናሽ)</option></select>`)}${fld('የቅናሽ መጠን', `<input type="number" name="promo_value" min="0" step="0.01" value="${v('promo_value', '0')}">`)}</div><div class="frow">${fld('የሚጀምርበት ቀን (አማራጭ)', `<input type="date" name="promo_start" value="${v('promo_start')}">`)}${fld('የሚያበቃበት ቀን (አማራጭ)', `<input type="date" name="promo_end" value="${v('promo_end')}">`)}</div>
        <hr><h3>3. ሆም ገጽ — የቅናሽ ማስታወቂያ ጽሑፍ</h3><div class="note info">ከታች የሚያስገቡት ጽሑፍ በሆም ገጽ ላይ ይታያል። በመጨረሻው ጽሑፍ <b>{{fee}}</b> ብለው ካስገቡ የቅናሹ በኋላ ያለው ክፍያ በራሱ ይታያል።</div>
        ${fld('የቅናሽ ማስታወቂያ — ርዕስ', `<input type="text" name="promo_banner_title" maxlength="100" value="${v('promo_banner_title', '🎉 ልዩ የዋጋ ቅናሽ')}">`)}
        ${fld('የቅናሽ ማስታወቂያ — ዋና ጽሑፍ', `<input type="text" name="promo_banner_offer" maxlength="180" value="${v('promo_banner_offer', defaultBannerOffer)}">`)}
        ${fld('የቅናሽ ማስታወቂያ — የመጨረሻ መግለጫ', `<input type="text" name="promo_banner_body" maxlength="220" value="${v('promo_banner_body', 'የማስጫኛ ክፍያ አሁን {{fee}} ብር ብቻ ነው።')}">`)}
        <div class="note info" id="feePreview">የሻጩ የመጨረሻ ክፍያ፦ ${fee.toLocaleString('en-US')} ብር</div>
        <hr><h3>4. ለሻጮች የተጨማሪ የማስታወቂያ አማራጮች</h3><div class="panel" style="background:var(--soft);margin-bottom:12px"><label class="chk"><input type="checkbox" name="boost_enabled" ${String(S.boost_enabled) === 'true' ? 'checked' : ''}> ⚡ በፍለጋ ውጤት ላይ ቅድሚያ መስጠትን አብራ</label><div class="frow">${fld('ዋጋ (ብር)', `<input type="number" name="boost_fee" min="0" step="0.01" value="${v('boost_fee', '25')}">`, '0 ብር ካደረጉት ነፃ ይሆናል፤ ግን አድሚን ያጸድቃል።')}${fld('የሚቆይበት ጊዜ (ቀን)', `<input type="number" name="boost_days" min="1" max="365" step="1" value="${v('boost_days', '7')}">`)}</div></div>
        <div class="panel" style="background:var(--soft);margin-bottom:12px"><label class="chk"><input type="checkbox" name="featured_enabled" ${String(S.featured_enabled) === 'true' ? 'checked' : ''}> ⭐ በሆም ገጽ ላይ ከላይ ማሳየትን አብራ</label><div class="frow">${fld('ዋጋ (ብር)', `<input type="number" name="featured_fee" min="0" step="0.01" value="${v('featured_fee', '50')}">`, '0 ብር ካደረጉት ነፃ ይሆናል፤ ግን አድሚን ያጸድቃል።')}${fld('የሚቆይበት ጊዜ (ቀን)', `<input type="number" name="featured_days" min="1" max="365" step="1" value="${v('featured_days', '7')}">`)}</div></div>
        <hr><h3>5. በድረ-ገጹ ላይ የሚታዩ ጽሑፎች</h3><div class="note info">በጽሑፉ ውስጥ <b>{{fee}}</b> ብለው ካስገቡ የአሁኑ የመጨረሻ ክፍያ (ቅናሽ ከተተገበረ በኋላ) በራሱ ይታያል።</div>
        ${fld('ሆም ገጽ — የሻጭ ማስታወቂያ ርዕስ', `<input type="text" name="copy_home_heading" value="${v('copy_home_heading', 'እቃ አለዎት? ዛሬ ይሽጡ!')}">`)}
        ${fld('ሆም ገጽ — የሻጭ ማስታወቂያ ጽሑፍ', `<textarea name="copy_home_body">${v('copy_home_body', 'ይመዝገቡ፣ እቃዎን ይለጥፉ፣ በ {{fee}} ብር ብቻ ለሺዎች ያሳዩ።')}</textarea>`)}
        ${fld('ግባ / ተመዝገብ — የግራ ጎን መግቢያ ጽሑፍ', `<input type="text" name="copy_auth_intro" value="${v('copy_auth_intro', 'ለሻጮች እና አድሚን')}">`)}
        ${fld('ግባ / ተመዝገብ — የክፍያ ጥቅም ጽሑፍ', `<input type="text" name="copy_auth_fee" value="${v('copy_auth_fee', 'በ {{fee}} ብር ዝርዝርዎን ያትሙ')}">`)}
        ${fld('ሆም — “እንዴት ይሰራል?” የክፍያ ርዕስ', `<input type="text" name="copy_howto_fee_title" value="${v('copy_howto_fee_title', '{{fee}} ብር ይክፈሉ')}">`)}
        ${fld('ሆም — “እንዴት ይሰራል?” የክፍያ መግለጫ', `<textarea name="copy_howto_fee_body">${v('copy_howto_fee_body', 'በቴሌብር ወይም ባንክ ከፍለው ደረሰኙን ይስቀሉ።')}</textarea>`)}
        ${fld('የሻጭ ዳሽቦርድ — የክፍያ ደረጃ ጽሑፍ', `<input type="text" name="copy_seller_fee_step" value="${v('copy_seller_fee_step', '{{fee}} ብር በቴሌብር/ባንክ ይክፈሉ')}">`)}
        ${fld('አዲስ እቃ — ወደ ክፍያ የመቀጠያ ቁልፍ', `<input type="text" name="copy_add_continue" value="${v('copy_add_continue', 'አስቀምጥ እና ወደ ክፍያ ቀጥል →')}">`)}
        ${fld('የክፍያ ገጽ — ዋና ርዕስ', `<input type="text" name="copy_payment_title" value="${v('copy_payment_title', 'የማሳተሚያ ክፍያ')}">`)}
        ${fld('የክፍያ ገጽ — የክፍያ ደረጃ ርዕስ', `<input type="text" name="copy_payment_step" value="${v('copy_payment_step', '① {{fee}} ብር ይክፈሉ')}">`)}
        ${fld('የክፍያ ገጽ — የክፍያ መመሪያ', `<textarea name="copy_payment_help">${v('copy_payment_help', 'ከታች ካሉት አካውንቶች ወደ አንዱ ይላኩ፤ ቁጥሩን ለመቅዳት 📋 ይጫኑ።')}</textarea>`)}
        ${fld('የክፍያ ገጽ — ደረሰኝ መላኪያ ቁልፍ', `<input type="text" name="copy_payment_button" value="${v('copy_payment_button', 'ደረሰኝ ላክ ({{fee}} ብር)')}">`)}
        ${fld('የአድሚን ግምገማ — የውድቅ ምክንያት ምሳሌ', `<input type="text" name="copy_reject_placeholder" value="${v('copy_reject_placeholder', 'ለምሳሌ፦ መጠኑ {{fee}} ብር አይደለም / ደረሰኙ አይነበብም')}">`)}
        ${fld('ነፃ ማስጫን — ርዕስ', `<input type="text" name="copy_free_title" value="${v('copy_free_title', 'ነፃ ማሳተም')}">`)}
        ${fld('ነፃ ማስጫን — መግለጫ', `<textarea name="copy_free_body">${v('copy_free_body', 'የማስጫኛ ክፍያ ነፃ ነው። እቃዎ ከመታተሙ በፊት አድሚን ያረጋግጠዋል።')}</textarea>`)}
        ${fld('ነፃ ማስጫን — የጥያቄ መላኪያ ቁልፍ', `<input type="text" name="copy_free_button" value="${v('copy_free_button', 'ነፃ ማስጫን ለአድሚን ላክ')}">`)}
        <button class="btn" type="submit">ሁሉንም ቅንብሮች አስቀምጥ</button></form>`;
      const f = $('#priceform');
      const preview = () => {
        const d = Object.fromEntries(new FormData(f)), base = Math.max(0, Number(d.publish_fee) || 0), val = Math.max(0, Number(d.promo_value) || 0);
        const cut = d.promo_type === 'fixed' ? val : base * Math.min(100, val) / 100;
        const today = new Date().toISOString().slice(0, 10), valid = (!d.promo_start || today >= d.promo_start) && (!d.promo_end || today <= d.promo_end);
        const final = f.elements.promo_enabled.checked && valid ? Math.max(0, base - cut) : base;
        $('#feePreview').textContent = `የሻጩ የመጨረሻ ክፍያ፦ ${final.toLocaleString('en-US')} ብር · የፍለጋ ቅድሚያ፦ ${Number(d.boost_fee || 0).toLocaleString('en-US')} ብር · የሆም ቅድሚያ፦ ${Number(d.featured_fee || 0).toLocaleString('en-US')} ብር`;
      };
      f.oninput = preview; f.onchange = preview; preview();
      f.onsubmit = e => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(f));
        d.promo_enabled = f.elements.promo_enabled.checked ? 'true' : 'false';
        d.boost_enabled = f.elements.boost_enabled.checked ? 'true' : 'false';
        d.featured_enabled = f.elements.featured_enabled.checked ? 'true' : 'false';
        if (d.promo_type === 'percent' && Number(d.promo_value) > 100) return toast('የመቶኛ ቅናሽ ከ100% መብለጥ አይችልም', 'bad');
        if (d.promo_end && d.promo_start && d.promo_end < d.promo_start) return toast('የመጨረሻ ቀን ከመጀመሪያ ቀን በፊት መሆን የለበትም', 'bad');
        if (![d.boost_days, d.featured_days].every(x => Number.isInteger(Number(x)) && Number(x) >= 1 && Number(x) <= 365)) return toast('የቅድሚያ ቆይታ ከ1 እስከ 365 ቀን መሆን አለበት', 'bad');
        guard(f.querySelector('button[type=submit]'), async () => { await api.adm.setSettings(d); ST.settings = await api.settings(); toast('የክፍያ፣ ቅናሽና ጽሑፍ ቅንብሮች ተቀምጠዋል ✓', 'ok'); rerender(); });
      };
    },
    async settings(m, q, ST) {
      const S = await api.settings(), v = k => esc(S[k] || '');
      m.innerHTML = head('ቅንብር', '') + `<form id="sf" class="panel" style="max-width:700px"><h3>መገናኛ (በ "ስለ እኛ" ገጽ ላይ ይታያል)</h3><div class="frow">${fld('ስልክ', `<input type="text" name="contact_phone" value="${v('contact_phone')}">`)}${fld('ኢሜይል', `<input type="text" name="contact_email" value="${v('contact_email')}">`)}</div>
        <h3>Google AdSense</h3><div class="note info">AdSense ፈቃድ በ Google ነው የሚሰጠው። ከተፈቀደልዎ በኋላ ከታች ያለውን ኮድ ያስገቡ — ማስታወቂያዎቹ በሆም ገጽ እና በእቃ ገጽ ይታያሉ። ዝርዝሩ በ README ውስጥ አለ።</div>
        ${fld('Publisher ID', `<input type="text" name="adsense_client" placeholder="ca-pub-XXXXXXXXXXXXXXXX" value="${v('adsense_client')}">`)}<div class="frow">${fld('Ad slot — ሆም', `<input type="text" name="adsense_slot_home" value="${v('adsense_slot_home')}">`)}${fld('Ad slot — እቃ ገጽ', `<input type="text" name="adsense_slot_item" value="${v('adsense_slot_item')}">`)}</div><button class="btn" type="submit">አስቀምጥ</button></form>`;
      $('#sf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); guard($('#sf button'), async () => { await api.adm.setSettings(d); ST.settings = await api.settings(); toast('ተቀምጧል ✓', 'ok'); }); };
    }
  };
  async function refreshCats(ST) { ST.cats = await api.categories(); }

  window.Dash = { render, cancel: () => { dashRenderToken++; } };
})();
