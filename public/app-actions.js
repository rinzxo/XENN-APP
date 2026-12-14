/* Only official main-frame Android pages receive this narrowly scoped plugin. */
(function () {
    function native() { return window.Capacitor && window.Capacitor.getPlatform() === 'android'; }
    function plugin() {
        if (!window.Capacitor.isPluginAvailable('AppActions')) throw new Error('Perbarui aplikasi Xensyisme untuk membuka saluran dan menyimpan TXT.');
        return window.Capacitor.Plugins.AppActions;
    }
    window.openXensyChannel = function (url) {
        let parsed;
        try { parsed = new URL(url); } catch (_) { return Promise.reject(new Error('Tautan saluran tidak valid.')); }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return Promise.reject(new Error('Tautan saluran tidak valid.'));
        if (native()) {
            try { return plugin().openExternal({ url: parsed.href }); } catch (error) { return Promise.reject(error); }
        }
        // Run synchronously within the tap; never defer window.open to a timer.
        window.open(parsed.href, '_blank', 'noopener,noreferrer');
        return Promise.resolve();
    };
    window.saveXensyText = async function (content, filename) {
        if (native()) return plugin().saveText({ content: content, filename: filename });
        const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url; link.download = filename;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return { downloaded: true };
    };
})();