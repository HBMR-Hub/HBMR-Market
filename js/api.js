/* HBMR ማርኬት — data layer.
   Two interchangeable back-ends with the same interface:
   • "supabase" — real database (when config.js has SUPABASE_URL + SUPABASE_ANON_KEY)
   • "demo"     — everything saved in this browser (localStorage) so the whole flow can be tried without a server */
(function () {
  const CFG = window.CFG || {};
  const MODE = (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase) ? 'supabase' : 'demo';
  const rid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9));
  const nowISO = () => new Date().toISOString();
  const publishFee = settings => {
    const base = Math.max(0, Number(settings.publish_fee == null || settings.publish_fee === '' ? 50 : settings.publish_fee) || 0);
    if (String(settings.promo_enabled) !== 'true') return base;
    const today = new Date().toISOString().slice(0, 10);
    if ((settings.promo_start && today < settings.promo_start) || (settings.promo_end && today > settings.promo_end)) return base;
    const value = Math.max(0, Number(settings.promo_value) || 0);
    const cut = settings.promo_type === 'fixed' ? value : base * Math.min(100, value) / 100;
    return Math.max(0, Math.round((base - cut) * 100) / 100);
  };

  /* ---------- image helpers ---------- */
  function resize(file, max, q) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type)) return rej(new Error('ፎቶ ብቻ ያስገቡ'));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(b => b ? res(b) : rej(new Error('ፎቶውን ማንበብ አልተቻለም')), 'image/jpeg', q);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('ፎቶውን ማንበብ አልተቻለም')); };
      img.src = url;
    });
  }
  const blobToDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });

  /* =====================================================================
     DEMO back-end
     ===================================================================== */
  function demoApi() {
    const KEY = 'hbmr_demo_v2';
    let S = null;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('demo storage full', e); } };
    const receiptSvg = (amt, who) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560"><rect width="420" height="560" fill="#fff"/><rect x="0" y="0" width="420" height="70" fill="#F28A1E"/><text x="24" y="44" font-family="Arial" font-size="24" font-weight="700" fill="#1b1206">DEMO RECEIPT</text><text x="24" y="130" font-family="Arial" font-size="16" fill="#333">Amount: ${amt} ETB</text><text x="24" y="165" font-family="Arial" font-size="16" fill="#333">From: ${who}</text><text x="24" y="200" font-family="Arial" font-size="16" fill="#333">To: HBMR Market</text><text x="24" y="235" font-family="Arial" font-size="16" fill="#333">Status: Success</text><text x="24" y="520" font-family="Arial" font-size="12" fill="#999">(sample image for demo)</text></svg>`);

    function seed() {
      const D = window.SEED, now = Date.now(), H = 36e5, DAY = 864e5;
      const users = [{ id: 'admin', email: 'admin@hbmr.market', password: 'admin123' }];
      const profiles = {};
      D.sellers.forEach((s, i) => {
        users.push({ id: s.id, email: s.id + '@demo.hbmr', password: 'demo123' });
        profiles[s.id] = { id: s.id, full_name: s.full_name, shop_name: s.shop_name, phone: s.phone, city: s.city, telebirr_number: s.phone, bank_name: i % 2 ? 'CBE' : 'Awash Bank', bank_account: '1000' + String(1000000 + i * 137).slice(0, 8), status: 'active', created_at: new Date(now - (60 - i * 6) * DAY).toISOString() };
      });
      profiles.admin = { id: 'admin', full_name: 'HBMR Admin', phone: '+251900000000', status: 'active', created_at: nowISO() };
      const listings = D.listings.map(l => {
        const t = new Date(now - l.days_ago * DAY - l.hours_ago * H).toISOString();
        return { ...l, status: 'published', created_at: t, published_at: t, updated_at: t };
      });
      const payments = [];
      const acc = ['Telebirr', 'CBE'];
      listings.forEach((l, i) => {
        const p = profiles[l.seller_id];
        payments.push({ id: rid(), listing_id: l.id, listing_title: l.title, seller_id: l.seller_id, seller_name: p.full_name, seller_phone: p.phone, amount: 50, method: i % 3 ? 'telebirr' : 'bank', paid_to: acc[i % 2], payer_account: i % 3 ? p.telebirr_number : p.bank_account, reference: 'TX' + (700000 + i * 31), receipt_path: receiptSvg(50, p.full_name), status: 'accepted', admin_note: null, reviewed_at: l.published_at, created_at: new Date(new Date(l.published_at).getTime() - 2 * H).toISOString() });
      });
      // extra older accepted + rejected payments so the audit has history
      for (let i = 0; i < 26; i++) {
        const sid = D.sellers[i % D.sellers.length].id, p = profiles[sid], d = new Date(now - (30 + i * 9) * DAY - i * H).toISOString();
        payments.push({ id: rid(), listing_id: null, listing_title: 'የቀድሞ ዝርዝር #' + (i + 1), seller_id: sid, seller_name: p.full_name, seller_phone: p.phone, amount: 50, method: i % 2 ? 'telebirr' : 'bank', paid_to: acc[i % 2], payer_account: p.telebirr_number, reference: 'TX' + (500000 + i * 17), receipt_path: receiptSvg(50, p.full_name), status: i % 6 === 5 ? 'rejected' : 'accepted', admin_note: i % 6 === 5 ? 'ደረሰኙ ግልጽ አይደለም' : null, reviewed_at: d, created_at: d });
      }
      // two listings waiting for the admin
      [['P1', 's1', 'Samsung ቴሌቪዥን 43 ኢንች'], ['P2', 's2', 'የሴቶች ቦርሳ (ያገለገለ)']].forEach(([id, sid, title], i) => {
        const p = profiles[sid], img = D.listings[i * 3].images[0];
        listings.push({ id, seller_id: sid, seller_name: p.shop_name, title, category_id: i ? 'fashion' : 'electronics', custom_category: null, condition: i ? 'used' : 'new', price: i ? 1800 : 21000, negotiable: true, description: 'በክፍያ ማረጋገጫ ላይ የሚገኝ ናሙና ዝርዝር።', phone: p.phone, city: p.city, images: [img], status: 'pending', views: 0, created_at: nowISO(), published_at: null, updated_at: nowISO() });
        payments.push({ id: rid(), listing_id: id, listing_title: title, seller_id: sid, seller_name: p.full_name, seller_phone: p.phone, amount: 50, method: 'telebirr', paid_to: 'Telebirr', payer_account: p.telebirr_number, reference: 'TX9000' + i, receipt_path: receiptSvg(50, p.full_name), status: 'pending', admin_note: null, reviewed_at: null, created_at: new Date(now - (i + 1) * H).toISOString() });
      });
      return {
        users, profiles, session: null, listings, payments,
        categories: D.categories,
        accounts: [{ id: 'a1', kind: 'telebirr', label: 'Telebirr', number: '+251 9XX XXX XXX', holder: 'HBMR Market (demo)', active: true, sort: 1 }, { id: 'a2', kind: 'bank', label: 'Commercial Bank of Ethiopia (CBE)', number: '1000 0000 0000 0', holder: 'HBMR Market (demo)', active: true, sort: 2 }],
        ads: [], inquiries: [{ id: rid(), name: 'ናሙና ደንበኛ', phone: '+251911000099', message: 'የምስል ማስታወቂያ በሆም ገጽ ማሳየት እፈልጋለሁ። ዋጋው ስንት ነው?', handled: false, created_at: new Date(now - 5 * H).toISOString() }],
        reports: [{ id: rid(), listing_id: 'L03', listing_title: listings[2].title, reason: 'ዋጋው አጠራጣሪ ነው', handled: false, created_at: new Date(now - 9 * H).toISOString() }],
        settings: {
          publish_fee: '50', promo_enabled: 'false', promo_type: 'percent', promo_value: '0', promo_start: '', promo_end: '',
          boost_enabled: 'false', boost_fee: '25', boost_days: '7', featured_enabled: 'false', featured_fee: '50', featured_days: '7',
          copy_home_heading: 'እቃ አለዎት? ዛሬ ይሽጡ!', copy_home_body: 'ይመዝገቡ፣ እቃዎን ይለጥፉ፣ በ {{fee}} ብር ብቻ ለሺዎች ያሳዩ።',
          copy_auth_intro: 'ለሻጮች እና አድሚን', copy_auth_fee: 'በ {{fee}} ብር ዝርዝርዎን ያትሙ',
          copy_howto_fee_title: '{{fee}} ብር ይክፈሉ', copy_howto_fee_body: 'በቴሌብር ወይም ባንክ ከፍለው ደረሰኙን ይስቀሉ።',
          copy_seller_fee_step: '{{fee}} ብር በቴሌብር/ባንክ ይክፈሉ', copy_add_continue: 'አስቀምጥ እና ወደ ክፍያ ቀጥል →',
          copy_payment_title: 'የማሳተሚያ ክፍያ', copy_payment_step: '① {{fee}} ብር ይክፈሉ',
          copy_payment_help: 'ከታች ካሉት አካውንቶች ወደ አንዱ ይላኩ፤ ቁጥሩን ለመቅዳት 📋 ይጫኑ።',
          copy_payment_button: 'ደረሰኝ ላክ ({{fee}} ብር)', copy_reject_placeholder: 'ለምሳሌ፦ መጠኑ {{fee}} ብር አይደለም / ደረሰኙ አይነበብም',
          copy_free_title: 'ነፃ ማሳተም', copy_free_body: 'የማስጫኛ ክፍያ ነፃ ነው። እቃዎ ከመታተሙ በፊት አድሚን ያረጋግጠዋል።',
          copy_free_button: 'ነፃ ማስጫን ለአድሚን ላክ',
          contact_phone: '+251 9XX XXX XXX', contact_email: 'info@hbmr.market', adsense_client: '', adsense_slot_home: '', adsense_slot_item: ''
        }
      };
    }
    function load() {
      if (S) return;
      try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
      if (!S) { S = seed(); save(); }
      else {
        const defaults = {
          publish_fee: '50', promo_enabled: 'false', promo_type: 'percent', promo_value: '0', promo_start: '', promo_end: '',
          boost_enabled: 'false', boost_fee: '25', boost_days: '7', featured_enabled: 'false', featured_fee: '50', featured_days: '7',
          copy_home_heading: 'እቃ አለዎት? ዛሬ ይሽጡ!', copy_home_body: 'ይመዝገቡ፣ እቃዎን ይለጥፉ፣ በ {{fee}} ብር ብቻ ለሺዎች ያሳዩ።',
          copy_auth_intro: 'ለሻጮች እና አድሚን', copy_auth_fee: 'በ {{fee}} ብር ዝርዝርዎን ያትሙ',
          copy_howto_fee_title: '{{fee}} ብር ይክፈሉ', copy_howto_fee_body: 'በቴሌብር ወይም ባንክ ከፍለው ደረሰኙን ይስቀሉ።',
          copy_seller_fee_step: '{{fee}} ብር በቴሌብር/ባንክ ይክፈሉ', copy_add_continue: 'አስቀምጥ እና ወደ ክፍያ ቀጥል →',
          copy_payment_title: 'የማሳተሚያ ክፍያ', copy_payment_step: '① {{fee}} ብር ይክፈሉ',
          copy_payment_help: 'ከታች ካሉት አካውንቶች ወደ አንዱ ይላኩ፤ ቁጥሩን ለመቅዳት 📋 ይጫኑ።',
          copy_payment_button: 'ደረሰኝ ላክ ({{fee}} ብር)', copy_reject_placeholder: 'ለምሳሌ፦ መጠኑ {{fee}} ብር አይደለም / ደረሰኙ አይነበብም',
          copy_free_title: 'ነፃ ማሳተም', copy_free_body: 'የማስጫኛ ክፍያ ነፃ ነው። እቃዎ ከመታተሙ በፊት አድሚን ያረጋግጠዋል።',
          copy_free_button: 'ነፃ ማስጫን ለአድሚን ላክ', contact_phone: '+251 9XX XXX XXX', contact_email: 'info@hbmr.market',
          adsense_client: '', adsense_slot_home: '', adsense_slot_item: ''
        };
        S.settings = { ...defaults, ...(S.settings || {}) };
        S.payments = (S.payments || []).map(p => ({ purpose: 'publish', ...p })); save();
      }
    }
    const A = (fn) => async (...a) => { load(); return fn(...a); };
    const cur = () => S.session && S.users.find(u => u.id === S.session);
    const needUser = () => { const u = cur(); if (!u) throw new Error('እባክዎ ይግቡ'); return u; };
    const isAdmin = () => { const u = cur(); return !!u && u.id === 'admin'; };
    const needAdmin = () => { if (!isAdmin()) throw new Error('የአድሚን መብት ያስፈልጋል'); };
    const catName = l => (S.categories.find(c => c.id === l.category_id) || {}).name_am || l.custom_category || '';
    const pub = () => S.listings.filter(l => l.status === 'published').map(l => ({
      ...l,
      is_boosted: !!l.boosted_until && new Date(l.boosted_until).getTime() > Date.now(),
      is_featured: !!l.featured_until && new Date(l.featured_until).getTime() > Date.now()
    }));

    const api = {
      mode: 'demo',
      reset: () => { localStorage.removeItem(KEY); S = null; load(); },
      getSession: A(() => { const u = cur(); if (!u) return null; return { user: { id: u.id, email: u.email }, profile: S.profiles[u.id], isAdmin: u.id === 'admin' }; }),
      register: A(d => {
        if (S.users.some(u => u.email.toLowerCase() === d.email.toLowerCase())) throw new Error('ይህ ኢሜይል ቀድሞ ተመዝግቧል');
        const id = rid(); S.users.push({ id, email: d.email, password: d.password });
        S.profiles[id] = { id, full_name: d.full_name, phone: d.phone, city: d.city || '', shop_name: '', telebirr_number: '', bank_name: '', bank_account: '', status: 'active', created_at: nowISO() };
        S.session = id; save(); return api.getSession();
      }),
      login: A((email, password) => {
        const u = S.users.find(x => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
        if (!u) throw new Error('ኢሜይል ወይም የይለፍ ቃል ትክክል አይደለም');
        S.session = u.id; save(); return api.getSession();
      }),
      logout: A(() => { S.session = null; save(); }),
      updateProfile: A(patch => { const u = needUser(), p = S.profiles[u.id]; ['full_name', 'phone', 'shop_name', 'city', 'telebirr_number', 'bank_name', 'bank_account'].forEach(k => { if (k in patch) p[k] = patch[k]; }); save(); return p; }),

      categories: A(() => S.categories.filter(c => c.active !== false).sort((a, b) => a.sort - b.sort)),
      categoryCounts: A(() => { const m = {}; pub().forEach(l => { const k = l.category_id || '_other'; m[k] = (m[k] || 0) + 1; }); return m; }),
      listings: A((f = {}) => {
        let a = pub();
        if (f.q) { const q = f.q.toLowerCase(); a = a.filter(l => (l.title + ' ' + (l.description || '') + ' ' + catName(l) + ' ' + (l.city || '')).toLowerCase().includes(q)); }
        if (f.cat === '_other') a = a.filter(l => !l.category_id); else if (f.cat) a = a.filter(l => l.category_id === f.cat);
        if (f.cond) a = a.filter(l => l.condition === f.cond);
        if (f.min) a = a.filter(l => l.price >= +f.min);
        if (f.max) a = a.filter(l => l.price <= +f.max);
        if (f.city) a = a.filter(l => l.city === f.city);
        if (f.seller) a = a.filter(l => l.seller_id === f.seller);
        if (f.featured) a = a.filter(l => l.is_featured);
        const s = f.sort || 'new';
        a = [...a].sort((x, y) => (f.boostedFirst ? Number(y.is_boosted) - Number(x.is_boosted) : 0) || (s === 'low' ? x.price - y.price : s === 'high' ? y.price - x.price : s === 'views' ? y.views - x.views : new Date(y.published_at) - new Date(x.published_at)));
        const total = a.length, off = f.offset || 0;
        return { items: a.slice(off, off + (f.limit || 24)), total };
      }),
      listing: A(id => { const l = S.listings.find(x => x.id === id && (x.status === 'published' || (cur() && (isAdmin() || x.seller_id === cur().id)))); return l ? { ...l, is_boosted: !!l.boosted_until && new Date(l.boosted_until).getTime() > Date.now(), is_featured: !!l.featured_until && new Date(l.featured_until).getTime() > Date.now() } : null; }),
      view: A(id => { const l = S.listings.find(x => x.id === id && x.status === 'published'); if (l) { l.views++; save(); } }),
      ads: A(() => { const t = new Date().toISOString().slice(0, 10); return S.ads.filter(a => a.active && (!a.starts_on || a.starts_on <= t) && (!a.ends_on || a.ends_on >= t)); }),
      settings: A(() => ({ ...S.settings })),
      accounts: A(() => S.accounts.filter(a => a.active).sort((a, b) => a.sort - b.sort)),
      report: A((id, reason) => { const l = S.listings.find(x => x.id === id); S.reports.push({ id: rid(), listing_id: id, listing_title: l && l.title, reason, handled: false, created_at: nowISO() }); save(); }),
      inquiry: A(d => { if (!d.phone) throw new Error('ስልክ ያስፈልጋል'); S.inquiries.push({ id: rid(), name: d.name, phone: d.phone, message: d.message, handled: false, created_at: nowISO() }); save(); }),

      /* seller */
      myListings: A(() => { const u = needUser(); return S.listings.filter(l => l.seller_id === u.id).map(l => ({ ...l, is_boosted: !!l.boosted_until && new Date(l.boosted_until).getTime() > Date.now(), is_featured: !!l.featured_until && new Date(l.featured_until).getTime() > Date.now() })).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)); }),
      saveListing: A(d => {
        const u = needUser(), p = S.profiles[u.id]; if (p.status !== 'active') throw new Error('መለያዎ ታግዷል');
        const row = { title: d.title, category_id: d.category_id || null, custom_category: d.custom_category || null, condition: d.condition, price: +d.price, negotiable: !!d.negotiable, description: d.description || '', phone: d.phone, city: d.city || '', images: d.images || [], seller_name: p.shop_name || p.full_name };
        if (d.id) { const l = S.listings.find(x => x.id === d.id && x.seller_id === u.id); if (!l) throw new Error('ዝርዝሩ አልተገኘም'); Object.assign(l, row, { updated_at: nowISO() }); save(); return l; }
        const l = { id: rid(), seller_id: u.id, ...row, status: 'draft', views: 0, created_at: nowISO(), published_at: null, updated_at: nowISO() }; S.listings.push(l); save(); return l;
      }),
      removeListing: A(id => { const u = needUser(); S.listings = S.listings.filter(l => !(l.id === id && (l.seller_id === u.id || isAdmin()))); save(); }),
      setStatus: A((id, status) => {
        const u = needUser(), l = S.listings.find(x => x.id === id && x.seller_id === u.id); if (!l) throw new Error('ዝርዝሩ አልተገኘም');
        const ok = [['published', 'sold'], ['published', 'hidden'], ['hidden', 'published'], ['sold', 'published'], ['rejected', 'draft']].some(([a, b]) => a === l.status && b === status);
        if (!ok) throw new Error('ይህ ለውጥ አይፈቀድም'); l.status = status; l.updated_at = nowISO(); save();
      }),
      uploadImage: A(async file => blobToDataURL(await resize(file, 800, 0.72))),
      submitPayment: A(async d => {
        const u = needUser(), p = S.profiles[u.id], l = S.listings.find(x => x.id === d.listing_id && x.seller_id === u.id);
        if (!l) throw new Error('ዝርዝሩ አልተገኘም'); if (!['draft', 'rejected'].includes(l.status)) throw new Error('ይህ ዝርዝር ክፍያ አያስፈልገውም');
        const amount = publishFee(S.settings);
        let receipt = null, method = null;
        if (amount > 0) {
          if (!d.paid_to || !(d.payer_account || '').trim()) throw new Error('የከፈሉበትን አካውንት እና ቁጥር ያስገቡ');
          if (!d.file) throw new Error('የክፍያ ደረሰኝ ያስፈልጋል');
          receipt = await blobToDataURL(await resize(d.file, 700, 0.7)); method = d.method;
        }
        S.payments.push({ id: rid(), listing_id: l.id, listing_title: l.title, seller_id: u.id, seller_name: p.full_name, seller_phone: p.phone, amount, method, paid_to: amount > 0 ? d.paid_to : null, payer_account: amount > 0 ? d.payer_account : null, reference: amount > 0 ? d.reference : null, receipt_path: receipt, purpose: 'publish', status: 'pending', admin_note: null, reviewed_at: null, created_at: nowISO() });
        l.status = 'pending'; save();
      }),
      submitPromotionPayment: A(async d => {
        const u = needUser(), p = S.profiles[u.id], l = S.listings.find(x => x.id === d.listing_id && x.seller_id === u.id);
        if (!l || l.status !== 'published') throw new Error('የታተመ የእርስዎ እቃ ብቻ ቅድሚያ ሊያገኝ ይችላል');
        const type = d.promotion_type === 'featured' ? 'featured' : 'boost', enabled = S.settings[type + '_enabled'] === 'true';
        if (!enabled) throw new Error('ይህ የቅድሚያ አገልግሎት አሁን አይገኝም');
        if (S.payments.some(x => x.listing_id === l.id && x.purpose === 'promotion' && x.promotion_type === type && x.status === 'pending')) throw new Error('ይህ እቃ ላይ ተመሳሳይ የቅድሚያ ጥያቄ አስቀድሞ ተልኳል');
        const amount = Math.max(0, Number(S.settings[type + '_fee']) || 0), days = Math.max(1, Math.min(365, Number(S.settings[type + '_days']) || 7));
        let receipt = null, method = null;
        if (amount > 0) { if (!d.paid_to || !(d.payer_account || '').trim()) throw new Error('የከፈሉበትን አካውንት እና ቁጥር ያስገቡ'); if (!d.file) throw new Error('የክፍያ ደረሰኝ ያስፈልጋል'); receipt = await blobToDataURL(await resize(d.file, 700, 0.7)); method = d.method; }
        S.payments.push({ id: rid(), listing_id: l.id, listing_title: l.title, seller_id: u.id, seller_name: p.full_name, seller_phone: p.phone, amount, method, paid_to: amount > 0 ? d.paid_to : null, payer_account: amount > 0 ? d.payer_account : null, reference: amount > 0 ? d.reference : null, receipt_path: receipt, purpose: 'promotion', promotion_type: type, promotion_days: days, status: 'pending', admin_note: null, reviewed_at: null, created_at: nowISO() });
        save();
      }),
      myPayments: A(() => { const u = needUser(); return S.payments.filter(p => p.seller_id === u.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); }),
      receiptUrl: A(async path => path),

      /* admin */
      adm: {
        payments: A(() => { needAdmin(); return [...S.payments].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); }),
        badges: A(() => { needAdmin(); return { review: S.payments.filter(x => x.status === 'pending').length, inquiries: S.inquiries.filter(x => !x.handled).length, reports: S.reports.filter(x => !x.handled).length }; }),
        pendingPayments: A(() => { needAdmin(); return S.payments.filter(x => x.status === 'pending').sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); }),
        review: A((id, accept, note) => {
          needAdmin(); const p = S.payments.find(x => x.id === id); if (!p) throw new Error('ክፍያው አልተገኘም');
          if (!accept && !(note || '').trim()) throw new Error('ውድቅ ለማድረግ ምክንያት ይጻፉ');
          p.status = accept ? 'accepted' : 'rejected'; p.admin_note = note || null; p.reviewed_at = nowISO();
          const l = S.listings.find(x => x.id === p.listing_id);
          if (l && p.purpose === 'promotion') {
            if (accept) { const field = p.promotion_type === 'featured' ? 'featured_until' : 'boosted_until'; const base = Math.max(Date.now(), l[field] ? new Date(l[field]).getTime() : 0); l[field] = new Date(base + Math.max(1, Number(p.promotion_days) || 7) * 86400000).toISOString(); }
          } else if (l) { if (accept) { l.status = 'published'; l.published_at = nowISO(); } else l.status = 'rejected'; }
          save();
        }),
        listings: A(() => { needAdmin(); return [...S.listings].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)); }),
        setListing: A((id, patch) => { needAdmin(); const l = S.listings.find(x => x.id === id); Object.assign(l, patch, { updated_at: nowISO() }); save(); }),
        delListing: A(id => { needAdmin(); S.listings = S.listings.filter(l => l.id !== id); save(); }),
        sellers: A(() => { needAdmin(); return Object.values(S.profiles).filter(p => p.id !== 'admin').map(p => ({ ...p, email: (S.users.find(u => u.id === p.id) || {}).email })); }),
        setSeller: A((id, status) => { needAdmin(); S.profiles[id].status = status; save(); }),
        saveCategory: A(c => { needAdmin(); const i = S.categories.findIndex(x => x.id === c.id); if (i >= 0) S.categories[i] = { ...S.categories[i], ...c }; else S.categories.push({ active: true, sort: S.categories.length + 1, ...c }); save(); }),
        delCategory: A(id => { needAdmin(); S.categories = S.categories.filter(c => c.id !== id); S.listings.forEach(l => { if (l.category_id === id) { l.custom_category = l.custom_category || id; l.category_id = null; } }); save(); }),
        accounts: A(() => { needAdmin(); return [...S.accounts].sort((a, b) => a.sort - b.sort); }),
        saveAccount: A(a => { needAdmin(); if (a.id) { Object.assign(S.accounts.find(x => x.id === a.id), a); } else S.accounts.push({ id: rid(), active: true, sort: S.accounts.length + 1, ...a }); save(); }),
        delAccount: A(id => { needAdmin(); S.accounts = S.accounts.filter(a => a.id !== id); save(); }),
        ads: A(() => { needAdmin(); return [...S.ads].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); }),
        saveAd: A(a => { needAdmin(); if (a.id) Object.assign(S.ads.find(x => x.id === a.id), a); else S.ads.push({ id: rid(), created_at: nowISO(), active: true, ...a }); save(); }),
        delAd: A(id => { needAdmin(); S.ads = S.ads.filter(a => a.id !== id); save(); }),
        uploadAd: A(async file => { if (!/^image\//.test(file.type)) throw new Error('በዴሞ ሁነታ ፎቶ ብቻ መስቀል ይቻላል (ቪዲዮ ሊንክ ይጠቀሙ)'); return blobToDataURL(await resize(file, 1400, 0.75)); }),
        inquiries: A(() => { needAdmin(); return [...S.inquiries].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); }),
        setInquiry: A((id, handled) => { needAdmin(); S.inquiries.find(x => x.id === id).handled = handled; save(); }),
        delInquiry: A(id => { needAdmin(); S.inquiries = S.inquiries.filter(x => x.id !== id); save(); }),
        reports: A(() => { needAdmin(); return [...S.reports].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); }),
        setReport: A((id, handled) => { needAdmin(); S.reports.find(x => x.id === id).handled = handled; save(); }),
        setSetting: A((k, v) => { needAdmin(); S.settings[k] = String(v); save(); }),
        setSettings: A(patch => { needAdmin(); Object.entries(patch || {}).forEach(([k, v]) => { S.settings[k] = String(v); }); save(); })
      }
    };
    return api;
  }

  /* =====================================================================
     SUPABASE back-end
     ===================================================================== */
  function sbApi() {
    const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    const E = r => { if (r.error) throw new Error(r.error.message || String(r.error)); return r.data; };
    const uid = async () => { const { data } = await sb.auth.getSession(); if (!data.session) throw new Error('እባክዎ ይግቡ'); return data.session.user.id; };
    const ilike = s => s.replace(/[%,()]/g, ' ').trim();
    let catCache = null;

    const api = {
      mode: 'supabase', sb,
      getSession: async () => {
        const { data } = await sb.auth.getSession(); const s = data.session; if (!s) return null;
        const [p, a] = await Promise.all([sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle(), sb.from('admins').select('user_id').eq('user_id', s.user.id).maybeSingle()]);
        return { user: { id: s.user.id, email: s.user.email }, profile: p.data || { id: s.user.id, full_name: '', phone: '', status: 'active' }, isAdmin: !!a.data };
      },
      register: async d => {
        const r = await sb.auth.signUp({ email: d.email, password: d.password, options: { data: { full_name: d.full_name, phone: d.phone, city: d.city || '' } } });
        if (r.error) throw new Error(r.error.message);
        if (!r.data.session) throw new Error('ምዝገባው ተሳክቷል — እባክዎ ኢሜይልዎን ከፍተው ያረጋግጡ፣ ከዚያ ይግቡ።');
        return api.getSession();
      },
      login: async (email, password) => { const r = await sb.auth.signInWithPassword({ email, password }); if (r.error) throw new Error('ኢሜይል ወይም የይለፍ ቃል ትክክል አይደለም'); return api.getSession(); },
      logout: async () => { await sb.auth.signOut(); },
      updateProfile: async patch => { const id = await uid(); const keep = {}; ['full_name', 'phone', 'shop_name', 'city', 'telebirr_number', 'bank_name', 'bank_account'].forEach(k => { if (k in patch) keep[k] = patch[k]; }); return E(await sb.from('profiles').update(keep).eq('id', id).select().single()); },

      categories: async () => { if (!catCache) catCache = E(await sb.from('categories').select('*').eq('active', true).order('sort')); return catCache; },
      categoryCounts: async () => { const rows = E(await sb.rpc('category_counts')); const m = {}; rows.forEach(r => { const k = r.category_id || '_other'; m[k] = Number(r.listing_count) || 0; }); return m; },
      listings: async (f = {}) => {
        let q = sb.from('listings_public').select('*', { count: 'exact' });
        if (f.q) {
          const t = ilike(f.q), cats = (await api.categories()).filter(c => (c.name_am + ' ' + (c.name_en || '')).toLowerCase().includes(t.toLowerCase())).map(c => c.id);
          q = q.or(['title.ilike.%' + t + '%', 'description.ilike.%' + t + '%', 'custom_category.ilike.%' + t + '%', 'city.ilike.%' + t + '%'].concat(cats.length ? ['category_id.in.(' + cats.join(',') + ')'] : []).join(','));
        }
        if (f.cat === '_other') q = q.is('category_id', null); else if (f.cat) q = q.eq('category_id', f.cat);
        if (f.cond) q = q.eq('condition', f.cond);
        if (f.min) q = q.gte('price', +f.min); if (f.max) q = q.lte('price', +f.max);
        if (f.city) q = q.eq('city', f.city); if (f.seller) q = q.eq('seller_id', f.seller);
        if (f.featured) q = q.eq('is_featured', true);
        const s = f.sort || 'new';
        if (f.boostedFirst) q = q.order('is_boosted', { ascending: false });
        q = s === 'low' ? q.order('price', { ascending: true }) : s === 'high' ? q.order('price', { ascending: false }) : s === 'views' ? q.order('views', { ascending: false }) : q.order('published_at', { ascending: false });
        const off = f.offset || 0, n = f.limit || 24; q = q.range(off, off + n - 1);
        const r = await q; if (r.error) throw new Error(r.error.message); return { items: r.data, total: r.count || 0 };
      },
      listing: async id => (await sb.from('listings').select('*').eq('id', id).maybeSingle()).data || null,
      view: async id => { try { await sb.rpc('inc_view', { p_id: id }); } catch (e) { } },
      ads: async () => { const r = await sb.from('ads').select('*').order('created_at', { ascending: false }); return r.data || []; },
      settings: async () => { const r = await sb.from('settings').select('*'); const m = {}; (r.data || []).forEach(x => m[x.key] = x.value); return m; },
      accounts: async () => E(await sb.from('pay_accounts').select('*').eq('active', true).order('sort')),
      report: async (id, reason) => E(await sb.rpc('report_listing', { p_listing: id, p_reason: reason })),
      inquiry: async d => E(await sb.rpc('send_inquiry', { p_name: d.name, p_phone: d.phone, p_message: d.message })),

      myListings: async () => {
        const rows = E(await sb.from('listings').select('*').eq('seller_id', await uid()).order('updated_at', { ascending: false }));
        const now = Date.now();
        return rows.map(l => ({ ...l, is_boosted: !!l.boosted_until && new Date(l.boosted_until).getTime() > now, is_featured: !!l.featured_until && new Date(l.featured_until).getTime() > now }));
      },
      saveListing: async d => {
        const id = await uid(), prof = E(await sb.from('profiles').select('full_name,shop_name').eq('id', id).single());
        const row = { title: d.title, category_id: d.category_id || null, custom_category: d.custom_category || null, condition: d.condition, price: +d.price, negotiable: !!d.negotiable, description: d.description || '', phone: d.phone, city: d.city || '', images: d.images || [], seller_name: prof.shop_name || prof.full_name };
        if (d.id) return E(await sb.from('listings').update(row).eq('id', d.id).select().single());
        return E(await sb.from('listings').insert({ ...row, seller_id: id }).select().single());
      },
      removeListing: async id => E(await sb.from('listings').delete().eq('id', id)),
      setStatus: async (id, status) => E(await sb.from('listings').update({ status }).eq('id', id)),
      uploadImage: async file => {
        const id = await uid(), blob = await resize(file, 1400, 0.82), path = id + '/' + Date.now() + '-' + rid().slice(0, 6) + '.jpg';
        const up = await sb.storage.from('listings').upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw new Error(up.error.message);
        return sb.storage.from('listings').getPublicUrl(path).data.publicUrl;
      },
      submitPayment: async d => {
        const id = await uid(); let path = null;
        if (d.file) {
          const blob = await resize(d.file, 1400, 0.82); path = id + '/' + Date.now() + '-' + rid().slice(0, 6) + '.jpg';
          const up = await sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw new Error(up.error.message);
        }
        return E(await sb.rpc('submit_payment', { p_listing: d.listing_id, p_method: d.method || null, p_paid_to: d.paid_to || null, p_payer: d.payer_account || null, p_ref: d.reference || null, p_receipt: path }));
      },
      submitPromotionPayment: async d => {
        const id = await uid(); let path = null;
        if (d.file) {
          const blob = await resize(d.file, 1400, 0.82); path = id + '/' + Date.now() + '-' + rid().slice(0, 6) + '.jpg';
          const up = await sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw new Error(up.error.message);
        }
        return E(await sb.rpc('submit_promotion_payment', { p_listing: d.listing_id, p_type: d.promotion_type, p_method: d.method || null, p_paid_to: d.paid_to || null, p_payer: d.payer_account || null, p_ref: d.reference || null, p_receipt: path }));
      },
      myPayments: async () => E(await sb.from('payments').select('*').eq('seller_id', await uid()).order('created_at', { ascending: false })),
      receiptUrl: async path => { const r = await sb.storage.from('receipts').createSignedUrl(path, 3600); if (r.error) throw new Error(r.error.message); return r.data.signedUrl; },

      adm: {
        badges: async () => {
          const [p, i, r] = await Promise.all([
            sb.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
            sb.from('inquiries').select('id', { count: 'exact', head: true }).eq('handled', false),
            sb.from('reports').select('id', { count: 'exact', head: true }).eq('handled', false)
          ]);
          if (p.error) throw new Error(p.error.message); if (i.error) throw new Error(i.error.message); if (r.error) throw new Error(r.error.message);
          return { review: p.count || 0, inquiries: i.count || 0, reports: r.count || 0 };
        },
        payments: async () => E(await sb.from('payments').select('*').order('created_at', { ascending: false }).limit(5000)),
        pendingPayments: async () => E(await sb.from('payments').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(5000)),
        review: async (id, accept, note) => E(await sb.rpc('review_payment', { p_payment: id, p_accept: accept, p_note: note || '' })),
        listings: async () => E(await sb.from('listings').select('*').order('updated_at', { ascending: false }).limit(5000)),
        setListing: async (id, patch) => E(await sb.from('listings').update(patch).eq('id', id)),
        delListing: async id => E(await sb.from('listings').delete().eq('id', id)),
        sellers: async () => E(await sb.from('profiles').select('*').order('created_at', { ascending: false })),
        setSeller: async (id, status) => E(await sb.from('profiles').update({ status }).eq('id', id)),
        saveCategory: async c => { catCache = null; E(await sb.from('categories').upsert(c)); },
        delCategory: async id => { catCache = null; E(await sb.from('categories').delete().eq('id', id)); },
        accounts: async () => E(await sb.from('pay_accounts').select('*').order('sort')),
        saveAccount: async a => E(await sb.from('pay_accounts').upsert(a)),
        delAccount: async id => E(await sb.from('pay_accounts').delete().eq('id', id)),
        ads: async () => E(await sb.from('ads').select('*').order('created_at', { ascending: false })),
        saveAd: async a => E(await sb.from('ads').upsert(a)),
        delAd: async id => E(await sb.from('ads').delete().eq('id', id)),
        uploadAd: async file => {
          const isV = /^video\//.test(file.type); if (!isV && !/^image\//.test(file.type)) throw new Error('ፎቶ ወይም ቪዲዮ ያስገቡ');
          if (isV && file.size > 45 * 1024 * 1024) throw new Error('ቪዲዮው ከ 45MB መብለጥ የለበትም');
          const body = isV ? file : await resize(file, 1800, 0.82), ext = isV ? (file.name.split('.').pop() || 'mp4') : 'jpg', path = Date.now() + '-' + rid().slice(0, 6) + '.' + ext;
          const up = await sb.storage.from('ads').upload(path, body, { contentType: isV ? file.type : 'image/jpeg' }); if (up.error) throw new Error(up.error.message);
          return sb.storage.from('ads').getPublicUrl(path).data.publicUrl;
        },
        inquiries: async () => E(await sb.from('inquiries').select('*').order('created_at', { ascending: false })),
        setInquiry: async (id, handled) => E(await sb.from('inquiries').update({ handled }).eq('id', id)),
        delInquiry: async id => E(await sb.from('inquiries').delete().eq('id', id)),
        reports: async () => E(await sb.from('reports').select('*').order('created_at', { ascending: false })),
        setReport: async (id, handled) => E(await sb.from('reports').update({ handled }).eq('id', id)),
        setSetting: async (k, v) => E(await sb.from('settings').upsert({ key: k, value: String(v) })),
        setSettings: async patch => {
          const rows = Object.entries(patch || {}).map(([key, value]) => ({ key, value: String(value) }));
          return E(await sb.from('settings').upsert(rows));
        }
      }
    };
    return api;
  }

  window.api = MODE === 'supabase' ? sbApi() : demoApi();

  /* ---------- Marketing Analytics ---------- */
  window.api.analyticsTrack = async function (eventName, data = {}) {
    try {
      if (window.api.mode !== 'supabase' || !window.api.sb) return false;

      const makeId = () => {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
          return window.crypto.randomUUID();
        }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 3 | 8)).toString(16);
        });
      };

      let visitorId = localStorage.getItem('hbmr_analytics_visitor');
      if (!visitorId) {
        visitorId = makeId();
        localStorage.setItem('hbmr_analytics_visitor', visitorId);
      }

      let sessionId = sessionStorage.getItem('hbmr_analytics_session');
      if (!sessionId) {
        sessionId = makeId();
        sessionStorage.setItem('hbmr_analytics_session', sessionId);
      }

      let source = 'direct';
      try {
        const params = new URLSearchParams(location.search);
        source = params.get('utm_source') || '';
        if (!source && document.referrer) source = new URL(document.referrer).hostname;
        if (!source) source = 'direct';
      } catch (_) {
        source = 'direct';
      }

      const { error } = await window.api.sb.rpc('analytics_track_event', {
        p_event: eventName,
        p_visitor: visitorId,
        p_session: sessionId,
        p_listing: data.listingId || null,
        p_query: data.query || null,
        p_source: source
      });
      if (error) {
        console.warn('Analytics event was not saved:', error.message);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('Analytics tracking unavailable:', e);
      return false;
    }
  };

  window.api.adm.analyticsSummary = async function (days = 30) {
    const range = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
    if (window.api.mode !== 'supabase' || !window.api.sb) {
      return {
        days: range, page_views: 0, unique_visitors: 0, sessions: 0,
        product_views: 0, searches: 0, installs: 0,
        daily: [], top_products: [], top_searches: [], sources: []
      };
    }
    const { data, error } = await window.api.sb.rpc('analytics_admin_summary', {
      p_days: range
    });
    if (error) throw new Error(error.message);
    return data || {};
  };
  window.imgTools = { resize, blobToDataURL };
})();
