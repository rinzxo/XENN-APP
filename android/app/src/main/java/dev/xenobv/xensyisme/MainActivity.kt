package dev.xenobv.xensyisme

import android.os.Bundle
import android.os.Message
import android.content.Intent
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.SslErrorHandler
import android.net.http.SslError
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.getcapacitor.BridgeActivity
import com.getcapacitor.BridgeWebViewClient
import com.getcapacitor.BridgeWebChromeClient
import com.getcapacitor.MessageHandler
import org.json.JSONObject

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(PlayBillingPlugin::class.java)
        registerPlugin(AppActionsPlugin::class.java)
        super.onCreate(savedInstanceState)
        val web = bridge.webView
        WebView.setWebContentsDebuggingEnabled(false)
        web.settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        // Never permit Capacitor's legacy addJavascriptInterface fallback, which reaches third-party frames.
        web.removeJavascriptInterface("androidBridge")
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            web.stopLoading()
            android.app.AlertDialog.Builder(this).setTitle("Xensyisme")
                .setMessage("Perbarui Android System WebView dan Chrome sebelum membuka aplikasi.")
                .setPositiveButton("Tutup") { _, _ -> finish() }.setCancelable(false).show()
            return
        }
        WebViewCompat.removeWebMessageListener(web, "androidBridge")
        val handler = MessageHandler(bridge, web, null)
        web.removeJavascriptInterface("androidBridge")
        WebViewCompat.removeWebMessageListener(web, "androidBridge")
        WebViewCompat.addWebMessageListener(web, "androidBridge", setOf("https://xensyismesupply.web.id", "https://www.xensyismesupply.web.id")) { _, message, origin, mainFrame, _ ->
            if (!NavigationRules.bridgeAllowed(origin.toString(), mainFrame)) return@addWebMessageListener
            // Filter the only native capability exposed by this shell; don't log bridge payloads.
            val raw = message.data ?: return@addWebMessageListener
            val obj = try { JSONObject(raw) } catch (_: Exception) { return@addWebMessageListener }
            if (obj.optString("type") == "js.error") return@addWebMessageListener
            val plugin = obj.optString("pluginId")
            if (plugin != "PlayBilling" && !(plugin == "AppActions" && obj.optString("methodName") in setOf("saveText", "openExternal"))) return@addWebMessageListener
            handler.postMessage(raw)
        }
        web.webViewClient = object : BridgeWebViewClient(bridge) {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.isForMainFrame && !official(request.url)) {
                    openExternal(request.url)
                    return true
                }
                return super.shouldOverrideUrlLoading(view, request)
            }
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                if (!official(Uri.parse(url))) { openExternal(Uri.parse(url)); return true }
                return super.shouldOverrideUrlLoading(view, url)
            }
            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) { handler.cancel() }
        }
        web.settings.setSupportMultipleWindows(true)
        web.webChromeClient = object : BridgeWebChromeClient(bridge) {
            override fun onCreateWindow(view: WebView, dialog: Boolean, userGesture: Boolean, result: Message): Boolean {
                if (!userGesture) return false
                // Only user-clicked HTTPS links leave the shell; frames never receive a native bridge.
                // This throwaway view has no JS or native bridge and never renders content.
                val target = WebView(this@MainActivity)
                target.settings.javaScriptEnabled = false
                target.settings.allowFileAccess = false
                target.settings.allowContentAccess = false
                target.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                        openExternal(request.url); v.destroy(); return true
                    }
                    override fun shouldOverrideUrlLoading(v: WebView, url: String): Boolean {
                        openExternal(Uri.parse(url)); v.destroy(); return true
                    }
                }
                (result.obj as WebView.WebViewTransport).webView = target
                result.sendToTarget()
                return true
            }
        }
    }
    private fun official(uri: Uri): Boolean = NavigationRules.official(uri.toString())
    private fun openExternal(uri: Uri) {
        if (!NavigationRules.externalAllowed(uri.toString())) return
        try { startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)) }
        catch (_: Exception) { android.widget.Toast.makeText(this, "Instal browser atau aplikasi tujuan untuk membuka tautan.", android.widget.Toast.LENGTH_LONG).show() }
    }
}
