/* Native-only adapter: web visitors continue to use existing Kasera flows. */
(function () {
    function native() { return window.Capacitor && window.Capacitor.getPlatform() === 'android'; }
    function plugin() { return window.Capacitor.Plugins.PlayBilling; }
    window.isXensyAndroid = native;
    window.loadPlayPlans = async function () {
        if (!native()) return null;
        const token = localStorage.getItem('xensy_token') || '';
        const res = await fetch('/api/public/play-billing', { credentials: 'same-origin', headers: token ? { Authorization: 'Bearer ' + token } : {} });
        const account = await res.json();
        if (!res.ok || !account.ok) throw new Error(account.error || 'Masuk terlebih dahulu.');
        if (!account.configured) throw new Error('Langganan Google Play belum diaktifkan oleh admin.');
        await plugin().configure({ accountId: account.account_id });
        const result = await plugin().getProducts();
        if (!result.products.length) throw new Error('Paket Google Play belum tersedia untuk akun pengujian ini.');
        await plugin().addListener('purchaseState', async function (event) {
            if (event.status === 'active' || event.status === 'restored' || event.status === 'expired') {
                await refreshCatalog();
                if (state.activeTab === 'langganan') renderSubscriptionPage();
                showToast(event.status === 'active' ? 'Langganan Google Play aktif.' : event.status === 'expired' ? 'Masa aktif langganan telah berakhir.' : 'Pembelian sudah diperiksa kembali.');
            } else if (event.status === 'pending') showToast('Pembayaran Google Play masih menunggu. Akses aktif setelah terverifikasi.');
            else if (event.status === 'verification_pending') showToast('Verifikasi belum selesai. Jangan membeli ulang; pulihkan pembelian atau coba kembali nanti.', true);
            else if (event.status === 'error') showToast('Pembelian Google Play belum berhasil.', true);
        });
        plugin().restore().catch(function () {});
        return result.products;
    };
    window.purchasePlayPlan = async function (plan) { await plugin().purchase({ basePlan: plan.base_plan }); };
    window.restorePlayPurchases = async function () {
        try { await plugin().restore(); }
        catch (error) { showToast(error.message || 'Pemulihan pembelian belum tersedia.', true); }
    };
})();
