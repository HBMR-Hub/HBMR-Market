/* HBMR ማርኬት — public site (router, home, browse, item, login, about) */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n || 0).toLocaleString('en-US') + ' ብር';
  const tel = p => String(p || '').replace(/[^\d+]/g, '');
  const CITIES = ['አዲስ አበባ', 'ባህር ዳር', 'ሀዋሳ', 'ድሬዳዋ', 'መቀሌ', 'ጎንደር', 'አዳማ', 'ጅማ', 'ደሴ', 'ሐረር', 'ሌላ'];
  const cityOptions = selected => CITIES.map(c => `<option value="${c === 'ሌላ' ? '__other' : esc(c)}" ${selected === c ? 'selected' : ''}>${c}</option>`).join('');
  function ago(iso) {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'አሁን'; if (s < 3600) return `ከ${Math.floor(s / 60)} ደቂቃ በፊት`; if (s < 86400) return `ከ${Math.floor(s / 3600)} ሰዓት በፊት`;
    if (s < 604800) return `ከ${Math.floor(s / 86400)} ቀን በፊት`; if (s < 2592000) return `ከ${Math.floor(s / 604800)} ሳምንት በፊት`;
    if (s < 31536000) return `ከ${Math.floor(s / 2592000)} ወር በፊት`; return `ከ${Math.floor(s / 31536000)} ዓመት በፊት`;
  }
  const fmtDate = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  const fmtDT = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

  function toast(msg, kind) {
    const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg; $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  function modal(html, wide) {
    $('#modalBody').innerHTML = html; $('.modal-box').classList.toggle('wide', !!wide); $('#modal').hidden = false;
    setTimeout(() => { const f = $('#modalBody input,#modalBody textarea,#modalBody button'); f && f.focus(); }, 30);
  }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (_) { } t.remove(); }
    toast('ተቀድቷል ✓ ' + text, 'ok');
  }
  async function guard(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); } catch (e) { toast(e.message || String(e), 'bad'); } finally { if (btn) btn.disabled = false; }
  }

  // Theme preference is presentation-only; it does not touch authentication or user data.
  const THEME_KEY = 'hbmr_theme';
  function applyTheme(theme) {
    const mode = theme === 'dark' ? 'dark' : 'light';
    const root = document.documentElement;
    root.setAttribute('data-theme', mode);
    root.style.colorScheme = mode;
    if (document.body) document.body.setAttribute('data-theme', mode);
    const button = $('#themeToggle');
    if (button) {
      const dark = mode === 'dark';
      button.innerHTML = `<span aria-hidden="true">${dark ? '☀️' : '🌙'}</span>`;
      button.setAttribute('aria-label', dark ? 'ወደ ብርሃን ሞድ ቀይር' : 'ወደ ጨለማ ሞድ ቀይር');
      button.setAttribute('aria-pressed', String(dark));
      button.title = dark ? 'Light Mode' : 'Dark Mode';
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === 'dark' ? '#11151b' : '#F28A1E';
  }
  function toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }
  let savedTheme = 'light';
  try { savedTheme = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch (_) {}
  applyTheme(savedTheme);

  // Theme preference is presentation-only; it does not touch authentication or user data.
  const ST = { session: null, settings: {}, cats: [], timer: null };
  const publishFee = settings => {
    const base = Math.max(0, Number(settings.publish_fee == null || settings.publish_fee === '' ? 50 : settings.publish_fee) || 0);
    if (String(settings.promo_enabled) !== 'true') return base;
    const today = new Date().toISOString().slice(0, 10);
    if ((settings.promo_start && today < settings.promo_start) || (settings.promo_end && today > settings.promo_end)) return base;
    const value = Math.max(0, Number(settings.promo_value) || 0);
    const cut = settings.promo_type === 'fixed' ? value : base * Math.min(100, value) / 100;
    return Math.max(0, Math.round((base - cut) * 100) / 100);
  };
  const copyText = (key, fallback, fee = publishFee(ST.settings)) => { const value = ST.settings[key] == null ? (fallback || '') : ST.settings[key]; return String(value).replace(/\{\{\s*fee\s*\}\}/g, Number(fee || 0).toLocaleString('en-US')); };
  const favs = { get() { try { return JSON.parse(localStorage.getItem('hbmr_fav') || '[]'); } catch (e) { return []; } }, set(a) { try { localStorage.setItem('hbmr_fav', JSON.stringify(a)); } catch (e) { } }, has(id) { return this.get().includes(id); }, toggle(id) { const a = this.get(), i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); this.set(a); return i < 0; } };
  const catOf = id => ST.cats.find(c => c.id === id);
  const catName = l => { const c = catOf(l.category_id); return c ? c.name_am : (l.custom_category || 'ሌላ'); };
  const catIcon = l => { const c = catOf(l.category_id); return c ? c.icon : '🏷️'; };
  const condBadge = c => c === 'new' ? '<span class="badge new">አዲስ</span>' : '<span class="badge used">ያገለገለ</span>';
  const NOIMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#f4f1ec"/><text x="200" y="215" font-size="64" text-anchor="middle">📦</text></svg>');
  const img0 = l => (l.images && l.images[0]) || NOIMG;

  function card(l) {
    return `<article class="card"><div class="tl">${condBadge(l.condition)}${l.is_featured ? '<span class="badge featured">⭐ ተለይቶ</span>' : ''}${l.is_boosted ? '<span class="badge featured">⚡ ቅድሚያ</span>' : ''}</div>
      <button class="fav ${favs.has(l.id) ? 'on' : ''}" data-fav="${esc(l.id)}" aria-label="ወደ ተወዳጆች አክል">${favs.has(l.id) ? '♥' : '♡'}</button>
      <a href="#/item/${esc(l.id)}" class="iw"><img src="${esc(img0(l))}" alt="${esc(l.title)}" loading="lazy" onerror="this.src='${NOIMG}'"></a>
      <div class="b"><a href="#/item/${esc(l.id)}"><h3>${esc(l.title)}</h3></a>
      <div class="price">${money(l.price)}${l.negotiable ? ' <small>· ድርድር ይቻላል</small>' : ''}</div>
      <div class="meta"><span>📍 ${esc(l.city || '—')}</span><span>${ago(l.published_at || l.created_at)}</span></div>
      <div class="callrow"><button class="btn ghost sm" data-copy="${esc(l.phone)}" title="ቁጥሩን ቅዳ">📋 <span>ቅዳ</span></button><a class="btn sm" href="tel:${esc(tel(l.phone))}" title="ደውል">📞 <span>ደውል</span></a></div></div></article>`;
  }

  /* ---------- ads ---------- */
  let adsenseLoaded = !!document.querySelector("script[src*='pagead2.googlesyndication.com/pagead/js/adsbygoogle.js']");
  function adsenseSlot(kind) {
    const c = ST.settings.adsense_client, s = ST.settings['adsense_slot_' + kind];
    if (c && s) {
      if (!adsenseLoaded) { adsenseLoaded = true; const sc = document.createElement('script'); sc.async = true; sc.crossOrigin = 'anonymous'; sc.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(c); document.head.appendChild(sc); }
      setTimeout(() => { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { } }, 50);
      return `<div class="adwrap"><div class="adlabel">ማስታወቂያ</div><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(c)}" data-ad-slot="${esc(s)}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`;
    }
    return window.CFG.SHOW_DEMO_HINTS && api.mode === 'demo' ? `<div class="adbox"><div><div class="adlabel">Google AdSense ቦታ</div>AdSense ሲገናኝ እዚህ ይታያል (አድሚን → ቅንብር)</div></div>` : '';
  }
  function adMedia(a) {
    const inner = a.kind === 'video' ? `<video src="${esc(a.media_url)}" autoplay muted loop playsinline></video>` : `<img src="${esc(a.media_url)}" alt="${esc(a.title)}" loading="lazy">`;
    return a.link_url ? `<a href="${esc(a.link_url)}" target="_blank" rel="noopener sponsored">${inner}</a>` : inner;
  }

  /* ---------- hero ---------- */
  const DEF_SLIDES = [
    { img: 'https://images.unsplash.com/photo-1545127398-5aae47194b22?w=1600&q=70', tag: 'አዲስ ማርኬት', h: 'ይሽጡ፣ ይግዙ — በአንድ ቦታ', p: 'አዲስ እና ያገለገሉ እቃዎች ከሻጩ ጋር በስልክ በቀጥታ። ምዝገባ ለገዢ አያስፈልግም።', cta: ['ሁሉንም እቃዎች ይመልከቱ', '#/browse'], cta2: ['ሻጭ ይሁኑ', '#/login?tab=register'] },
    { img: 'https://images.unsplash.com/photo-1498049860654-af1a5c566876?w=1600&q=70', tag: 'ኮምፒውተር እና ኤሌክትሮኒክስ', h: 'ላፕቶፕ፣ ስልክ እና ሌሎችም', p: 'ያገለገሉ የሚመስሉ ዋጋዎች — ከታማኝ ሻጮች።', cta: ['ኤሌክትሮኒክስ ይመልከቱ', '#/browse?cat=electronics'] },
    { img: 'https://images.unsplash.com/photo-1542272604-78d13c1f741a?w=1600&q=70', tag: 'ፋሽን', h: 'ጫማ፣ ልብስ እና ጌጣጌጥ', p: 'ለራስዎ ወይም ለስጦታ — ዛሬ ይምረጡ።', cta: ['ፋሽን ይመልከቱ', '#/browse?cat=fashion'] }
  ];
  function heroHTML(ads) {
    const s = [];
    ads.filter(a => a.placement === 'hero').forEach(a => {
      const m = a.kind === 'video' ? `<video src="${esc(a.media_url)}" autoplay muted loop playsinline></video>` : `<img src="${esc(a.media_url)}" alt="${esc(a.title)}">`;
      s.push(`<div class="slide">${m}<div class="slide-c"><span class="tag">ማስታወቂያ</span><h2>${esc(a.headline || a.title)}</h2><p>${esc(a.subline || '')}</p>${a.link_url ? `<div class="row"><a class="btn" href="${esc(a.link_url)}" target="_blank" rel="noopener sponsored">ዝርዝር ይመልከቱ</a></div>` : ''}</div></div>`);
    });
    DEF_SLIDES.forEach(d => s.push(`<div class="slide"><img src="${d.img}" alt="" ${s.length ? 'loading="lazy"' : ''}><div class="slide-c"><span class="tag">${esc(d.tag)}</span><h2>${esc(d.h)}</h2><p>${esc(d.p)}</p><div class="row"><a class="btn" href="${d.cta[1]}">${esc(d.cta[0])} →</a>${d.cta2 ? `<a class="btn line" href="${d.cta2[1]}">${esc(d.cta2[0])}</a>` : ''}</div></div></div>`));
    return `<section class="hero" id="hero" aria-roledescription="carousel" aria-label="ማስታወቂያ እና ዜና">${s.join('')}<button class="arw l" aria-label="ቀዳሚ" data-sl="-1">‹</button><button class="arw rr" aria-label="ቀጣይ" data-sl="1">›</button><div class="dots">${s.map((_, i) => `<button data-dot="${i}" aria-label="ስላይድ ${i + 1}"></button>`).join('')}</div></section>`;
  }
  function initHero() {
    clearInterval(ST.timer); const h = $('#hero'); if (!h) return;
    const sl = $$('.slide', h), dots = $$('[data-dot]', h); let i = 0;
    const show = n => { i = (n + sl.length) % sl.length; sl.forEach((x, k) => { x.classList.toggle('on', k === i); const v = $('video', x); if (v) { k === i ? v.play().catch(() => { }) : v.pause(); } }); dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
    h.addEventListener('click', e => { const b = e.target.closest('[data-sl],[data-dot]'); if (!b) return; show(b.dataset.dot != null ? +b.dataset.dot : i + +b.dataset.sl); restart(); });
    let tx = 0; h.addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true }); h.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) { show(i + (d < 0 ? 1 : -1)); restart(); } });
    const restart = () => { clearInterval(ST.timer); if (!matchMedia('(prefers-reduced-motion:reduce)').matches) ST.timer = setInterval(() => { if (document.hidden || !document.body.contains(h)) return; show(i + 1); }, 5500); };
    show(0); restart();
  }

  /* ---------- views ---------- */
  const app = () => $('#app');
  const wrap = html => `<div class="wrap">${html}</div>`;

  async function vHome(token) {
    const [ads, cnt, fresh, used, newer, featured] = await Promise.all([api.ads(), api.categoryCounts(), api.listings({ limit: 12 }), api.listings({ cond: 'used', limit: 8 }), api.listings({ cond: 'new', limit: 8, sort: 'views' }), api.listings({ featured: true, limit: 8 })]);
    if (token !== rendering) return;
    const banner = ads.find(a => a.placement === 'banner');
    const fee = publishFee(ST.settings);
    const today = new Date().toISOString().slice(0, 10);
    const campaignActive = String(ST.settings.promo_enabled) === 'true' && (!ST.settings.promo_start || today >= ST.settings.promo_start) && (!ST.settings.promo_end || today <= ST.settings.promo_end) && Number(ST.settings.promo_value) > 0;
    const campaignTitle = String(ST.settings.promo_banner_title || '🎉 ልዩ የዋጋ ቅናሽ');
    const campaignOffer = String(ST.settings.promo_banner_offer || (ST.settings.promo_type === 'fixed'
      ? `የማስጫኛ ክፍያ ${Number(ST.settings.promo_value).toLocaleString('en-US')} ብር ቅናሽ`
      : `የማስጫኛ ክፍያ ${Math.min(100, Number(ST.settings.promo_value)).toLocaleString('en-US')}% ቅናሽ`));
    const campaignBody = String(ST.settings.promo_banner_body || 'የማስጫኛ ክፍያ አሁን {{fee}} ብር ብቻ ነው።').replace(/\{\{\s*fee\s*\}\}/g, fee.toLocaleString('en-US'));
    app().innerHTML = wrap(`
      ${heroHTML(ads)}
      ${campaignActive ? `<section class="sec"><div class="panel" style="background:linear-gradient(120deg,var(--soft),#fff);border:1px solid var(--line);text-align:center"><div style="font-size:24px">${esc(campaignTitle)}</div><h2 style="margin:6px 0">${esc(campaignOffer)}</h2><div class="mut">${esc(campaignBody)}</div></div></section>` : ''}
      <div class="trust"><div><i>📞</i><span><b>ቀጥታ ከሻጭ ጋር</b><span>በስልክ ይደውሉ</span></span></div><div><i>🆓</i><span><b>ለገዢ ነጻ</b><span>ምዝገባ አያስፈልግም</span></span></div><div><i>✅</i><span><b>በአድሚን የተረጋገጡ</b><span>እያንዳንዱ ዝርዝር ይፈተሻል</span></span></div><div><i>🏷️</i><span><b>አዲስ እና ያገለገሉ</b><span>ሁሉም በአንድ ቦታ</span></span></div></div>
      <section class="sec"><div class="sec-h"><h2>በምድብ ይፈልጉ</h2><a href="#/browse">ሁሉም →</a></div>
        <div class="cats">${ST.cats.map(c => `<a class="cat" href="#/browse?cat=${c.id}"><i>${esc(c.icon)}</i>${esc(c.name_am)}<small>${cnt[c.id] || 0} እቃ</small></a>`).join('')}${cnt._other ? `<a class="cat" href="#/browse?cat=_other"><i>🏷️</i>ሌላ<small>${cnt._other} እቃ</small></a>` : ''}</div></section>
      ${adsenseSlot('home')}
      ${featured.items.length ? `<section class="sec"><div class="sec-h"><h2>⭐ በተለየ ቅድሚያ የታዩ እቃዎች</h2><a href="#/browse">ሁሉንም ይመልከቱ →</a></div><div class="grid">${featured.items.map(card).join('')}</div></section>` : ''}
      <section class="sec"><div class="sec-h"><h2>አዲስ የተለጠፉ</h2><a href="#/browse">ሁሉንም ይመልከቱ →</a></div>${fresh.items.length ? `<div class="grid">${fresh.items.map(card).join('')}</div>` : emptyHTML()}</section>
      ${banner ? `<section class="sec"><div class="adbox"><div style="width:100%"><div class="adlabel">ማስታወቂያ</div>${adMedia(banner)}</div></div></section>` : ''}
      ${newer.items.length ? `<section class="sec"><div class="sec-h"><h2>🔥 በብዛት የታዩ አዳዲስ እቃዎች</h2><a href="#/browse?cond=new&sort=views">ተጨማሪ →</a></div><div class="grid">${newer.items.map(card).join('')}</div></section>` : ''}
      ${used.items.length ? `<section class="sec"><div class="sec-h"><h2>♻️ ያገለገሉ — ቅናሽ ዋጋ</h2><a href="#/browse?cond=used">ተጨማሪ →</a></div><div class="grid">${used.items.map(card).join('')}</div></section>` : ''}
      <section class="sec"><div class="panel" style="background:var(--soft);border:0;display:flex;gap:18px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div><h2 style="margin-bottom:4px">${esc(ST.settings.copy_home_heading || 'እቃ አለዎት? ዛሬ ይሽጡ!')}</h2><div class="mut">${esc(copyText('copy_home_body', 'ይመዝገቡ፣ እቃዎን ይለጥፉ፣ በ {{fee}} ብር ብቻ ለሺዎች ያሳዩ።', fee))}</div></div><a class="btn" href="#/login?tab=register">ሻጭ ይሁኑ →</a></div></section>`);
    initHero();
  }
  const emptyHTML = (m) => `<div class="empty"><i>🔍</i><b>${m || 'እቃ አልተገኘም'}</b><div>ሌላ ቃል ወይም ምድብ ይሞክሩ።</div></div>`;

  async function vBrowse(q, token) {
    const f = { q: q.q || '', cat: q.cat || '', cond: q.cond || '', min: q.min || '', max: q.max || '', city: q.city || '', sort: q.sort || 'new', boostedFirst: true };
    const lim = 24, page = Math.max(1, +q.p || 1);
    const r = await api.listings({ ...f, limit: lim, offset: (page - 1) * lim });
    if (token !== rendering) return;
    const cn = await api.categoryCounts();
    if (token !== rendering) return;
    const qs = o => '#/browse?' + Object.entries({ ...f, ...o }).filter(([k, v]) => v && !(k === 'sort' && v === 'new')).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
    const pages = Math.ceil(r.total / lim);
    app().innerHTML = wrap(`<div class="bhead"><h1 style="margin:0;font-size:24px">${f.q ? `«${esc(f.q)}» ፍለጋ` : f.cat ? esc((catOf(f.cat) || { name_am: 'ሌላ' }).name_am) : 'ሁሉም እቃዎች'}</h1><span class="mut">${r.total} እቃ</span></div>
      <div class="pillrow"><button class="pill ${!f.cat ? 'on' : ''}" data-go="${qs({ cat: '', p: '' })}">ሁሉም</button>${ST.cats.map(c => `<button class="pill ${f.cat === c.id ? 'on' : ''}" data-go="${qs({ cat: c.id, p: '' })}">${esc(c.icon)} ${esc(c.name_am)}</button>`).join('')}${cn._other ? `<button class="pill ${f.cat === '_other' ? 'on' : ''}" data-go="${qs({ cat: '_other', p: '' })}">🏷️ ሌላ</button>` : ''}</div>
      <form class="filters" id="ff" style="margin-top:12px"><div class="f" style="flex:2;min-width:180px"><label>ፍለጋ</label><input type="search" name="q" value="${esc(f.q)}" placeholder="ቃል ይጻፉ…"></div>
        <div class="f"><label>ሁኔታ</label><select name="cond"><option value="">ሁሉም</option><option value="new" ${f.cond === 'new' ? 'selected' : ''}>አዲስ</option><option value="used" ${f.cond === 'used' ? 'selected' : ''}>ያገለገለ</option></select></div>
        <div class="f"><label>ከተማ</label><select name="city"><option value="">ሁሉም</option>${CITIES.map(c => `<option ${f.city === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="f" style="min-width:100px"><label>ዝቅተኛ ዋጋ</label><input type="number" name="min" min="0" value="${esc(f.min)}" inputmode="numeric"></div>
        <div class="f" style="min-width:100px"><label>ከፍተኛ ዋጋ</label><input type="number" name="max" min="0" value="${esc(f.max)}" inputmode="numeric"></div>
        <div class="f"><label>ደርድር</label><select name="sort"><option value="new">አዲስ መጀመሪያ</option><option value="low" ${f.sort === 'low' ? 'selected' : ''}>ዋጋ: ዝቅተኛ→ከፍተኛ</option><option value="high" ${f.sort === 'high' ? 'selected' : ''}>ዋጋ: ከፍተኛ→ዝቅተኛ</option><option value="views" ${f.sort === 'views' ? 'selected' : ''}>በብዛት የታዩ</option></select></div>
        <div class="f" style="justify-content:end;flex:0"><button class="btn" type="submit">አጣራ</button></div></form>
      ${r.items.length ? `<div class="grid">${r.items.map(card).join('')}</div>` : emptyHTML()}
      ${pages > 1 ? `<div class="c" style="margin:24px 0;display:flex;gap:8px;justify-content:center;align-items:center">${page > 1 ? `<button class="btn line sm" data-go="${qs({ p: page - 1 })}">‹ ቀዳሚ</button>` : ''}<span class="mut">ገጽ ${page} / ${pages}</span>${page < pages ? `<button class="btn line sm" data-go="${qs({ p: page + 1 })}">ቀጣይ ›</button>` : ''}</div>` : ''}
      ${adsenseSlot('home')}`);
    $('#ff').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); location.hash = qs({ ...d, p: '' }); };
  }

  async function vFav(token) {
    const ids = favs.get(); const items = (await Promise.all(ids.map(id => api.listing(id)))).filter(l => l && l.status === 'published');
    if (token !== rendering) return;
    app().innerHTML = wrap(`<div class="bhead"><h1 style="margin:0;font-size:24px">♥ የወደድኳቸው</h1><span class="mut">${items.length} እቃ</span></div>${items.length ? `<div class="grid">${items.map(card).join('')}</div>` : `<div class="empty"><i>♡</i><b>ገና ምንም አልወደዱም</b><div>በእቃው ላይ ያለውን ♡ ይጫኑ።</div></div>`}`);
  }

  async function vItem(id, token) {
    const l = await api.listing(id);
    if (token !== rendering) return;
    if (!l) { app().innerHTML = wrap(`<div class="empty"><i>😕</i><b>ይህ እቃ አልተገኘም ወይም ተሽጧል</b><p><a class="btn" href="#/browse">ወደ እቃዎች</a></p></div>`); return; }
    if (l.status === 'published') {
      api.view(id);
      if (api.analyticsTrack) api.analyticsTrack('product_view', { listingId: id });
    }
    const imgs = l.images && l.images.length ? l.images : [NOIMG];
    const sim = (await api.listings({ cat: l.category_id || '', limit: 9 })).items.filter(x => x.id !== l.id).slice(0, 8);
    if (token !== rendering) return;
    const url = location.href.split('#')[0] + '#/item/' + l.id, txt = `${l.title} — ${money(l.price)} | HBMR ማርኬት`;
    const notPub = l.status !== 'published';
    document.body.classList.add('hasitem');
    app().innerHTML = wrap(`<div class="crumbs"><a href="#/">ሆም</a> › <a href="#/browse${l.category_id ? '?cat=' + l.category_id : ''}">${esc(catName(l))}</a> › ${esc(l.title)}</div>
      ${notPub ? `<div class="note warn">ይህ ዝርዝር በአሁኑ ጊዜ ለሁሉም አይታይም (ሁኔታ: ${esc(l.status)})። እርስዎ ብቻ (ሻጩ/አድሚን) ነው የሚያዩት።</div>` : ''}
      <div class="item"><div><div class="gal-main"><img id="gm" src="${esc(imgs[0])}" alt="${esc(l.title)}" onerror="this.src='${NOIMG}'"></div>
        ${imgs.length > 1 ? `<div class="gal-th">${imgs.map((s, i) => `<button class="${i ? '' : 'on'}" data-th="${esc(s)}" aria-label="ፎቶ ${i + 1}"><img src="${esc(s)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
        <div class="panel" style="margin-top:16px"><h3>መግለጫ</h3><div style="white-space:pre-wrap">${esc(l.description || 'መግለጫ አልተጻፈም።')}</div></div></div>
      <div><div class="panel"><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">${condBadge(l.condition)}<span class="badge draft">${esc(catIcon(l))} ${esc(catName(l))}</span></div>
        <h1>${esc(l.title)}</h1><div class="big">${money(l.price)}</div><div class="mut sm-t">${l.negotiable ? '✔ ድርድር ይቻላል' : 'ቋሚ ዋጋ'}</div>
        <div class="facts"><div><b>ሁኔታ</b>${l.condition === 'new' ? 'አዲስ' : 'ያገለገለ'}</div><div><b>ከተማ</b>${esc(l.city || '—')}</div><div><b>የተለጠፈው</b>${ago(l.published_at || l.created_at)}</div><div><b>ተመልካች</b>${l.views || 0}</div></div>
        <div class="sellerbox"><div class="avatar">${esc((l.seller_name || 'ሻ').trim().charAt(0))}</div><div><b>${esc(l.seller_name || 'ሻጭ')}</b><div class="mut sm-t">ሻጭ · 📍 ${esc(l.city || '—')}</div></div></div>
        <div class="sm-t mut">የሻጩ ስልክ ቁጥር:</div>
        <div class="phonebox"><b>${esc(l.phone)}</b><button class="iconbtn" data-copy="${esc(l.phone)}" title="ቁጥሩን ቅዳ" aria-label="ቁጥሩን ቅዳ">📋</button><a class="iconbtn call" href="tel:${esc(tel(l.phone))}" title="ደውል" aria-label="ደውል">📞</a></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn block" href="tel:${esc(tel(l.phone))}">📞 አሁን ይደውሉ</a></div>
        <div class="sm-t mut" style="margin-top:8px">ክፍያ እና ርክክብ ከሻጩ ጋር በስልክ ይስማሙ — በዚህ ድህረ ገጽ ላይ ክፍያ የለም።</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn line sm" data-fav="${esc(l.id)}">${favs.has(l.id) ? '♥ ተወዷል' : '♡ ወደ ተወዳጆች'}</button><a class="btn line sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt + ' ' + url)}">WhatsApp</a><a class="btn line sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(txt)}">Telegram</a><button class="btn line sm" data-copy="${esc(url)}">🔗 ሊንክ ቅዳ</button><button class="btn line sm" id="rep">🚩 ሪፖርት</button></div></div>
        <div class="safety"><b>🛡️ የደህንነት ምክሮች</b><ul><li>እቃውን በአካል ሳያዩ አይክፈሉ።</li><li>በህዝብ ቦታ ይገናኙ።</li><li>ቅድሚያ ገንዘብ አይላኩ።</li></ul></div>
        <div style="margin-top:14px">${adsenseSlot('item')}</div></div></div>
      ${sim.length ? `<section class="sec"><div class="sec-h"><h2>ተመሳሳይ እቃዎች</h2></div><div class="grid">${sim.map(card).join('')}</div></section>` : ''}`)
      + `<div class="stickycall"><button class="btn line" data-copy="${esc(l.phone)}">📋 ቅዳ</button><a class="btn" href="tel:${esc(tel(l.phone))}">📞 ደውል ${esc(l.phone)}</a></div>`;
    $('#rep').onclick = () => modal(`<h3>ይህን ዝርዝር ሪፖርት ያድርጉ</h3><div class="fld"><label>ምክንያት</label><select id="rr"><option>አጭበርባሪ ሊሆን ይችላል</option><option>የተሳሳተ ዋጋ ወይም መረጃ</option><option>የተከለከለ እቃ</option><option>ተሽጧል / አይገኝም</option><option>ሌላ</option></select></div><button class="btn block" id="rs">ላክ</button>`) || ($('#rs').onclick = e => guard(e.target, async () => { await api.report(l.id, $('#rr').value); closeModal(); toast('ሪፖርትዎ ደርሶናል፣ እናመሰግናለን', 'ok'); }));
  }

  function vAbout() {
    app().innerHTML = wrap(`<div class="prose"><h1>ስለ HBMR ማርኬት</h1>
      <p>HBMR ማርኬት አዲስ እና ያገለገሉ እቃዎችን ለመሸጥ እና ለመግዛት የተሰራ ቀላል የገበያ መድረክ ነው። ገዢዎች ምዝገባ ሳያስፈልጋቸው እቃዎችን ያያሉ፣ ሻጩን በስልክ ያገኛሉ፣ ክፍያ እና ርክክብን ከሻጩ ጋር ይስማማሉ።</p>
      <h2>እንዴት ይሰራል?</h2><div class="steps"><div class="s"><div class="n">1</div><b>ይመዝገቡ</b><div class="mut sm-t">በነጻ ይመዝገቡ — ወዲያውኑ ሻጭ ይሆናሉ።</div></div><div class="s"><div class="n">2</div><b>እቃ ይለጥፉ</b><div class="mut sm-t">ፎቶ፣ ዋጋ፣ ሁኔታ እና ስልክ ይሙሉ።</div></div><div class="s"><div class="n">3</div><b>${esc(copyText('copy_howto_fee_title', '{{fee}} ብር ይክፈሉ', publishFee(ST.settings)))}</b><div class="mut sm-t">${esc(ST.settings.copy_howto_fee_body || 'በቴሌብር ወይም ባንክ ከፍለው ደረሰኙን ይስቀሉ።')}</div></div><div class="s"><div class="n">4</div><b>አድሚን ያጸድቃል</b><div class="mut sm-t">ደረሰኙ ሲረጋገጥ ዝርዝርዎ ወዲያው ይታተማል።</div></div></div>
      <h2>ለገዢዎች</h2><p>ምዝገባ የለም፣ ክፍያ የለም። በምድብ ያስሱ ወይም ይፈልጉ፣ እቃ ይክፈቱ፣ የሻጩን ስልክ ይቅዱ ወይም በ 📞 ይደውሉ።</p>
      <h2 id="ads">ማስታወቂያ ማስነገር ይፈልጋሉ?</h2><p>ንግድዎን ለሺዎች በሆም ገጽ ላይ በምስል ወይም በቪዲዮ ማስታወቂያ ያሳዩ። ቅጹን ይሙሉ፣ እኛ እንደውልልዎታለን።</p>
      <form class="panel" id="cf"><div class="frow"><div class="fld"><label>ስም / ድርጅት</label><input type="text" name="name" required></div><div class="fld"><label>ስልክ <span class="req">*</span></label><input type="tel" name="phone" required></div></div><div class="fld"><label>መልዕክት</label><textarea name="message" required placeholder="ምን ማስታወቂያ ማስነገር ይፈልጋሉ?"></textarea></div><button class="btn" type="submit">መልዕክት ላክ</button></form>
      <h2>አግኙን</h2><p>📞 ${esc(ST.settings.contact_phone || '')} &nbsp; ✉️ ${esc(ST.settings.contact_email || '')}</p><p class="sm-t mut"><a href="#/privacy" style="text-decoration:underline">የግላዊነት ፖሊሲ</a></p></div>`);
    $('#cf').onsubmit = e => { e.preventDefault(); const f = e.target; guard(f.querySelector('button'), async () => { await api.inquiry(Object.fromEntries(new FormData(f))); f.reset(); toast('መልዕክትዎ ተልኳል ✓', 'ok'); }); };
  }
  function vPrivacy() {
    app().innerHTML = wrap(`<div class="prose"><h1>የግላዊነት ፖሊሲ</h1><p>HBMR ማርኬት የሚሰበስበው መረጃ፦ ሻጮች ሲመዘገቡ ስም፣ ስልክ፣ ኢሜይል እና የለጠፉት እቃ መረጃ። ይህ መረጃ ለአገልግሎቱ ብቻ ነው የሚውለው። የእቃ ስልክ ቁጥር ለገዢዎች በይፋ ይታያል።</p><p>ገዢዎች ምንም የግል መረጃ አይሰጡም። ድረ ገጹ እንደ Google AdSense ያሉ የሶስተኛ ወገን ማስታወቂያዎችን ሊያሳይ ይችላል፤ እነዚህ ኩኪዎችን ሊጠቀሙ ይችላሉ።</p><p>የክፍያ ደረሰኞች በግል ማከማቻ ውስጥ ይቀመጣሉ፤ አድሚን እና ባለቤቱ ሻጭ ብቻ ያያቸዋል።</p><p class="mut">ይህን ጽሑፍ ከመክፈትዎ በፊት በራስዎ ንግድ ዝርዝር ያስተካክሉ።</p></div>`);
  }

  function vLogin(q) {
    if (ST.session) { return go('/dash'); }
    const tab = q.tab === 'register' ? 'register' : 'login';
    const fee = publishFee(ST.settings);
    app().innerHTML = wrap(`<div class="authwrap"><div class="authside"><h2>HBMR ማርኬት</h2><p>${esc(ST.settings.copy_auth_intro || 'ለሻጮች እና አድሚን')}</p><ul><li>✔ ይመዝገቡ — ወዲያው ሻጭ ይሆናሉ</li><li>✔ እቃዎን ይለጥፉ፣ ያስተካክሉ፣ ይሰርዙ</li><li>✔ ${esc(copyText('copy_auth_fee', 'በ {{fee}} ብር ዝርዝርዎን ያትሙ', fee))}</li><li>✔ ገዢዎች በቀጥታ ይደውሉልዎታል</li></ul><p class="sm-t">ገዢ ከሆኑ መግባት አያስፈልግዎትም — ዝም ብለው ያስሱ።</p></div>
      <div class="authform"><div class="tabs" role="tablist"><button class="${tab === 'login' ? 'on' : ''}" data-t="login" role="tab">ግባ</button><button class="${tab === 'register' ? 'on' : ''}" data-t="register" role="tab">ተመዝገብ</button></div>
      ${q.need ? '<div class="note info">የሻጭ ዳሽቦርዱን ለመጠቀም መጀመሪያ ይግቡ ወይም ይመዝገቡ።</div>' : ''}
      <form id="lf" ${tab === 'login' ? '' : 'class="hide"'}><div class="fld"><label>ኢሜይል</label><input type="email" name="email" required autocomplete="username"></div><div class="fld"><label>የይለፍ ቃል</label><div class="password-wrap"><input id="loginPassword" type="password" name="password" required autocomplete="current-password"><button type="button" class="password-toggle" data-password-toggle="#loginPassword" aria-label="የይለፍ ቃል አሳይ" aria-pressed="false">👁️</button></div></div><button class="btn block" type="submit">ግባ</button>
        ${api.mode === 'demo' ? `<div class="demobox"><b>ዴሞ ሁነታ</b> (ዳታው በዚህ አሳሽ ውስጥ ብቻ ነው)<br>አድሚን: <code>admin@hbmr.market</code> / <code>admin123</code><br>ሻጭ: <code>s1@demo.hbmr</code> / <code>demo123</code> &nbsp;<button type="button" class="btn ghost sm" id="fill">ሙላ (ሻጭ)</button> <button type="button" class="btn ghost sm" id="fillA">ሙላ (አድሚን)</button></div>` : ''}</form>
      <form id="rf" ${tab === 'register' ? '' : 'class="hide"'}><div class="fld"><label>ሙሉ ስም <span class="req">*</span></label><input type="text" name="full_name" required minlength="3" autocomplete="name"></div><div class="frow"><div class="fld"><label>ስልክ <span class="req">*</span></label><input type="tel" name="phone" required placeholder="+2519…" autocomplete="tel"></div><div class="fld"><label>ከተማ</label><select name="city_choice" id="regcity">${cityOptions('')}</select><input class="hide" type="text" name="city_other" id="regcityother" maxlength="100" placeholder="ያሉበትን ከተማ ይጻፉ" style="margin-top:8px"></div></div><div class="fld"><label>ኢሜይል <span class="req">*</span></label><input type="email" name="email" required autocomplete="username"></div><div class="fld"><label>የይለፍ ቃል <span class="req">*</span></label><div class="password-wrap"><input id="registerPassword" type="password" name="password" required minlength="6" autocomplete="new-password"><button type="button" class="password-toggle" data-password-toggle="#registerPassword" aria-label="የይለፍ ቃል አሳይ" aria-pressed="false">👁️</button></div><div class="hint">ቢያንስ 6 ፊደል/ቁጥር</div></div><button class="btn block" type="submit">ተመዝገብ እና ሻጭ ሁን</button></form></div></div>`);
    $$('.tabs button').forEach(b => b.onclick = () => { $$('.tabs button').forEach(x => x.classList.toggle('on', x === b)); $('#lf').classList.toggle('hide', b.dataset.t !== 'login'); $('#rf').classList.toggle('hide', b.dataset.t !== 'register'); });
    $$('[data-password-toggle]').forEach(b => b.onclick = () => { const input = $(b.dataset.passwordToggle); if (!input) return; const show = input.type === 'password'; input.type = show ? 'text' : 'password'; b.textContent = show ? '🙈' : '👁️'; b.setAttribute('aria-pressed', String(show)); b.setAttribute('aria-label', show ? 'የይለፍ ቃል ደብቅ' : 'የይለፍ ቃል አሳይ'); });
    const regCity = $('#regcity'), regCityOther = $('#regcityother');
    const syncRegCity = () => { const other = regCity.value === '__other'; regCityOther.classList.toggle('hide', !other); regCityOther.required = other; if (!other) regCityOther.value = ''; };
    regCity.onchange = syncRegCity; syncRegCity();
    const fill = (e, p) => { $('#lf [name=email]').value = e; $('#lf [name=password]').value = p; };
    if ($('#fill')) { $('#fill').onclick = () => fill('s1@demo.hbmr', 'demo123'); $('#fillA').onclick = () => fill('admin@hbmr.market', 'admin123'); }
    $('#lf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); guard(e.target.querySelector('button[type=submit]'), async () => { ST.session = await api.login(d.email, d.password); afterAuth(); toast('እንኳን ደህና መጡ ✓', 'ok'); go('/dash'); }); };
    $('#rf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); d.city = d.city_choice === '__other' ? (d.city_other || '').trim() : d.city_choice; if (!d.city) return toast('ከተማዎን ይምረጡ ወይም ይጻፉ', 'bad'); guard(e.target.querySelector('button[type=submit]'), async () => { ST.session = await api.register(d); afterAuth(); toast('ተመዝግበዋል — አሁን ሻጭ ነዎት ✓', 'ok'); go('/dash'); }); };
  }

  /* ---------- router ---------- */
  function go(p) { location.hash = '#' + p; }
  function parse() {
    const h = location.hash.replace(/^#/, '') || '/', [path, qs] = h.split('?'); const q = {};
    (qs || '').split('&').filter(Boolean).forEach(kv => { const [k, v] = kv.split('='); q[decodeURIComponent(k)] = decodeURIComponent((v || '').replace(/\+/g, ' ')); });
    return { parts: path.split('/').filter(Boolean), q };
  }
  function afterAuth() {
    const s = ST.session, nl = $('#navLogin'), bl = $('#bnavLogin');
    nl.textContent = s ? 'ውጣ' : 'ግባ'; bl.innerHTML = `<i>${s ? '🚪' : '👤'}</i>${s ? 'ውጣ' : 'ግባ'}`;
    nl.setAttribute('href', s ? '#/logout' : '#/login'); bl.setAttribute('href', s ? '#/logout' : '#/login');
  }
  let rendering = 0;
  async function route() {
    const my = ++rendering, { parts, q } = parse(), r = parts[0] || 'home';
    // Public traffic only; do not count admin/seller dashboard navigation.
    if (r !== 'dash' && r !== 'logout' && api.analyticsTrack) {
      api.analyticsTrack('page_view');
    }
    document.body.classList.remove('hasitem'); $('.stickycall') && $('.stickycall').remove();
    const key = r === 'home' ? 'home' : r === 'dash' ? 'dash' : r === 'about' ? 'about' : r === 'login' || r === 'logout' ? 'login' : '';
    $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === key));
    clearInterval(ST.timer); $('#burger').hidden = r !== 'dash' || !ST.session; $('#foot').classList.toggle('hide', r === 'dash');
    window.scrollTo(0, 0);
    try {
      if (r !== 'dash' && window.Dash && window.Dash.cancel) window.Dash.cancel();
      if (r === 'logout') { await api.logout(); ST.session = null; afterAuth(); toast('ወጥተዋል'); return go('/'); }
      if (r === 'dash') {
        if (!ST.session) return go('/login?need=1');
        if (ST.session.profile && ST.session.profile.status === 'suspended' && !ST.session.isAdmin) { app().innerHTML = wrap('<div class="empty"><i>⛔</i><b>መለያዎ ታግዷል</b><div>እባክዎ አድሚኑን ያነጋግሩ።</div></div>'); return; }
        await window.Dash.render(parts.slice(1), q, ST, app()); return;
      }
      if (r === 'home') await vHome(my); else if (r === 'browse') await vBrowse(q, my); else if (r === 'item') await vItem(parts[1], my); else if (r === 'about') vAbout(); else if (r === 'privacy') vPrivacy(); else if (r === 'login') vLogin(q); else if (r === 'favorites') await vFav(my); else await vHome(my);
    } catch (e) { if (my !== rendering) return; console.error(e); app().innerHTML = wrap(`<div class="empty"><i>⚠️</i><b>ስህተት ተፈጥሯል</b><div>${esc(e.message || e)}</div><p><button class="btn" onclick="location.reload()">እንደገና ሞክር</button></p></div>`); }
  }

  /* ---------- global events ---------- */
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-copy]'); if (c) { e.preventDefault(); copy(c.dataset.copy); return; }
    const f = e.target.closest('[data-fav]'); if (f) { e.preventDefault(); const on = favs.toggle(f.dataset.fav); $$(`[data-fav="${f.dataset.fav}"]`).forEach(b => { b.classList.toggle('on', on); if (b.classList.contains('fav')) b.textContent = on ? '♥' : '♡'; else b.textContent = on ? '♥ ተወዷል' : '♡ ወደ ተወዳጆች'; }); toast(on ? 'ወደ ተወዳጆች ተጨምሯል ♥' : 'ከተወዳጆች ወጥቷል'); return; }
    const g = e.target.closest('[data-go]'); if (g) { location.hash = g.dataset.go; return; }
    const th = e.target.closest('[data-th]'); if (th) { $('#gm').src = th.dataset.th; $$('[data-th]').forEach(b => b.classList.toggle('on', b === th)); }
  });
  $('#modalX').onclick = closeModal; $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  $('#gsearch').onsubmit = e => {
    e.preventDefault();
    const v = $('#gq').value.trim();
    if (v && api.analyticsTrack) api.analyticsTrack('search', { query: v });
    location.hash = '#/browse' + (v ? '?q=' + encodeURIComponent(v) : '');
  };
  $('#yr').textContent = new Date().getFullYear();
  $('#themeToggle').onclick = toggleTheme;
  $('#burger').onclick = () => { const s = $('.side'), sc = $('.scrim'); if (s) { s.classList.toggle('open'); sc && sc.classList.toggle('open'); } };

  /* PWA install */
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
  $('#installBtn').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#installBtn').hidden = true; };
  if (/iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) { $('#installBtn').hidden = false; $('#installBtn').onclick = () => modal('<h3>በ iPhone ላይ ለመጫን</h3><p>Safari ውስጥ <b>Share ⬆️</b> ይጫኑ → <b>Add to Home Screen</b> ይምረጡ።</p>'); }
  window.addEventListener('appinstalled', () => {
    $('#installBtn').hidden = true;
    if (api.analyticsTrack) api.analyticsTrack('pwa_install');
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });

  window.HBMR = {
    $, $$, esc, money, tel, ago, fmtDate, fmtDT, toast, modal, closeModal, copy, guard, card, catName, catOf, condBadge, CITIES, NOIMG, ST, go, favs, route, publishFee, copyText,
    refreshSession: async () => { ST.session = await api.getSession(); afterAuth(); },
    async start() {
      try {
        [ST.session, ST.settings, ST.cats] = await Promise.all([api.getSession(), api.settings(), api.categories()]);
      } catch (e) { console.error(e); ST.cats = ST.cats || []; app().innerHTML = wrap(`<div class="empty"><i>⚠️</i><b>ከዳታቤዝ ጋር መገናኘት አልተቻለም</b><div>${esc(e.message)}</div></div>`); return; }
      afterAuth(); window.addEventListener('hashchange', route); route();
    }
  };
})();
