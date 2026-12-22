/* ============================================================
   Educ Market — Suivi des affiliés sur le tunnel de vente
   ------------------------------------------------------------
   Injection dans index.html (juste avant </body>) :
     <script src="ref-tracking.js" defer></script>
   Le script est différé et ne fait aucun travail bloquant :
   l'animation d'entrée et le premier défilement ne sont pas touchés.
   ============================================================ */
(function () {
  'use strict';

  /* ===== CONFIG — à remplir avec les valeurs du projet Supabase ===== */
  var CONFIG = {
    SUPABASE_URL: 'https://ztcvtmfopdguytsswprf.supabase.co', // ex. https://abcd1234.supabase.co
    SUPABASE_ANON_KEY: 'sb_publishable_Dt2AuG18l3b4bxPtloI73Q_UHRRy6r8',
    TUNNEL_URL: 'https://educmarket113-design.github.io/pack-bureautique-educ/'
  };
  /* ================================================================== */

  var DEFAULT_PAY_URL = 'https://educ-market.myficsell.com/adeehaj9u/payer';
  var DEFAULT_WHATSAPP = '2290167147258';

  var params = new URLSearchParams(window.location.search);
  var slug = (params.get('ref') || 'principal').toLowerCase().trim();
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(slug)) slug = 'principal';

  var configured =
    CONFIG.SUPABASE_URL.indexOf('VOTRE-PROJET') === -1 &&
    CONFIG.SUPABASE_ANON_KEY.indexOf('VOTRE_CLE') === -1;

  function deviceType() {
    var w = window.innerWidth || 0;
    if (w < 768) return 'mobile';
    if (w < 1100) return 'tablette';
    return 'ordinateur';
  }

  function rest(path, options) {
    options = options || {};
    var headers = {
      apikey: CONFIG.SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    };
    headers.Authorization = 'Bearer ' + CONFIG.SUPABASE_ANON_KEY;
    options.headers = Object.assign(headers, options.headers || {});
    return fetch(CONFIG.SUPABASE_URL + '/rest/v1/' + path, options);
  }

  var countryPromise = null;
  function getCountry() {
    if (countryPromise) return countryPromise;
    countryPromise = new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (!done) { done = true; resolve(null); }
      }, 2500);
      fetch('https://ipapi.co/json/')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(d && d.country_name ? String(d.country_name).slice(0, 60) : null);
          }
        })
        .catch(function () {
          if (!done) { done = true; clearTimeout(timer); resolve(null); }
        });
    });
    return countryPromise;
  }

  function recordEvent(type) {
    if (!configured) return;
    getCountry().then(function (country) {
      rest('events', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          affiliate_slug: slug,
          type: type,
          country: country,
          device: deviceType(),
          page_url: window.location.href.slice(0, 500)
        }),
        keepalive: true
      }).catch(function () { /* silencieux : ne jamais gêner le client */ });
    });
  }

  function applyAffiliateLinks(ficsellUrl, whatsapp) {
    if (ficsellUrl) {
      document.querySelectorAll('a[href="' + DEFAULT_PAY_URL + '"]').forEach(function (a) {
        a.href = ficsellUrl;
      });
    }
    if (whatsapp) {
      var digits = String(whatsapp).replace(/\D/g, '');
      if (digits.length >= 8) {
        document
          .querySelectorAll('a[href*="wa.me/' + DEFAULT_WHATSAPP + '"]')
          .forEach(function (a) {
            a.href = a.href.replace('wa.me/' + DEFAULT_WHATSAPP, 'wa.me/' + digits);
          });
      }
    }
  }

  function attachClickTracking() {
    document.addEventListener(
      'click',
      function (e) {
        var a = e.target.closest ? e.target.closest('a') : null;
        if (!a || !a.href) return;
        if (a.href.indexOf('myficsell.com') !== -1) recordEvent('clic_achat');
        else if (a.href.indexOf('wa.me/') !== -1) recordEvent('clic_whatsapp');
      },
      { capture: true, passive: true }
    );
  }

  function init() {
    attachClickTracking();

    /* Visite : une seule fois par session et par affilié */
    try {
      var key = 'em-visite-' + slug;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        recordEvent('visite');
      }
    } catch (err) {
      recordEvent('visite');
    }

    /* Liens de l'affilié (seulement si ?ref= est présent et Supabase configuré) */
    if (slug !== 'principal' && configured) {
      rest(
        'affiliate_public?slug=eq.' + encodeURIComponent(slug) +
          '&select=slug,ficsell_url,whatsapp',
        { method: 'GET' }
      )
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (rows) {
          if (rows && rows.length) {
            applyAffiliateLinks(rows[0].ficsell_url, rows[0].whatsapp);
          }
          /* affilié inconnu ou inactif : on garde les liens du principal */
        })
        .catch(function () { /* repli silencieux sur les liens par défaut */ });
    }
  }

  /* Démarrage après le chargement complet, en temps mort du navigateur :
     aucun impact sur l'animation d'entrée ni sur le premier scroll. */
  function schedule() {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(init, { timeout: 3000 });
    } else {
      setTimeout(init, 800);
    }
  }
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
})();
