(function () {
  function navigatePpobFrame(payload, fallbackUrl) {
    var frame = document.getElementById('ppobFrame');
    if (!frame) return;
    if (frame.getAttribute('src') && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(Object.assign({ type: 'ppob-navigate' }, payload), location.origin);
        return;
      } catch (_) {}
    }
    frame.src = fallbackUrl;
  }
  window.openPpob = function (category, game) {
    if (!['pulsa', 'kuota', 'game', 'ppob'].includes(category)) return;
    if (window.showFeatureMaintenance && window.showFeatureMaintenance(category)) return;
    navigatePpobFrame(
      { category: category, game: game || '', wallet: false, history: false },
      '/ppob?category=' + category + (game ? '&game=' + encodeURIComponent(game) : '')
    );
    switchTab('ppob');
  };
  window.preloadPpob = async function () {
    if (window.xensyPpobCache && Date.now() - window.xensyPpobCache.at < 300000) return;
    try {
      var category = ['pulsa', 'kuota', 'game', 'ppob'].find(function(c) { return !window.xensyFeatureClosed(c); });
      if (!category) return;
      var response = await fetch('/api/public/ppob', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'catalog', category: category }) });
      var data = await response.json();
      if (data.ok && data.games) window.xensyPpobCache = { at: Date.now(), games: data.games };
    } catch (_) {}
  };
  window.preloadJaspay = async function () {
    if (window.xensyJaspayCache && Date.now() - window.xensyJaspayCache.at < 300000) return;
    try {
      if (window.xensyFeatureClosed && window.xensyFeatureClosed('jaspay')) return;
      var res = await fetch('/api/public/jaspay');
      var data = await res.json();
      if (res.ok && Array.isArray(data.products)) window.xensyJaspayCache = { at: Date.now(), products: data.products };
    } catch (_) {}
  };
  window.openXensyWallet = function () {
    navigatePpobFrame({ wallet: true, history: false }, '/ppob?wallet=true');
    switchTab('ppob');
  };
  window.openBalanceTopup = async function (amount) {
    const result = await api('topup', { amount: amount });
    if (!result.ok) return result.message || result.error || 'Gagal membuat QRIS isi saldo.';
    openCheckout(result.order);
    return null;
  };
  window.openPpobHistory = function () {
    navigatePpobFrame({ wallet: false, history: true }, '/ppob?history=true');
    switchTab('ppob');
  };
  window.addEventListener('message', function (event) {
    var frame = document.getElementById('ppobFrame');
    if (event.origin !== location.origin || !frame || event.source !== frame.contentWindow) return;
    if (event.data && event.data.type === 'ppob-close') switchTab('home');
  });
  document.addEventListener('DOMContentLoaded', function () {
    // Load service frames only when opened; hidden frames duplicate catalog requests.
    // PPOB is an additional service; the premium catalog stays in the storefront.
    setTimeout(async function () {
      var host = document.getElementById('ppobRecent');
      if (!host || !state.displayName || document.hidden || navigator.onLine === false) return;
      try {
        var token = localStorage.getItem('xensy_token');
        var response = await fetch('/api/public/ppob', { method: 'POST', credentials: 'same-origin', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify({ action: 'history' }) });
        var data = await response.json();
        if (!data.ok || !data.orders || !data.orders.length) return;
        host.replaceChildren();
        data.orders.slice(0, 3).forEach(function (order) {
          var b = document.createElement('button'); b.className = 'store-recent-order'; b.onclick = window.openPpobHistory;
          var label = document.createElement('span'), name = document.createElement('strong'), sub = document.createElement('small'), price = document.createElement('span');
          name.textContent = order.product; sub.textContent = order.target; price.textContent = 'Rp' + Number(order.total).toLocaleString('id-ID');
          label.append(name, sub); b.append(label, price); host.append(b);
        });
      } catch (_) { /* The catalog screen exposes any service error when opened. */ }
    }, 2000);
  });
})();