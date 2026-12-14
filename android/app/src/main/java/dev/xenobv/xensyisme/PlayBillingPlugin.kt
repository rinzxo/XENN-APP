package dev.xenobv.xensyisme

import android.webkit.CookieManager
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.android.billingclient.api.*
import java.net.HttpURLConnection
import java.net.URI
import java.util.concurrent.Executors
import org.json.JSONObject

@CapacitorPlugin(name = "PlayBilling")
class PlayBillingPlugin : Plugin(), PurchasesUpdatedListener {
    private lateinit var billing: BillingClient
    private val executor = Executors.newSingleThreadExecutor()
    private val productId = "xensy_reseller"
    private val plans = setOf("reseller-monthly", "reseller-quarterly", "reseller-yearly")
    private var accountId: String? = null
    private var product: ProductDetails? = null
    private var syncing = false

    override fun load() {
        billing = BillingClient.newBuilder(context).setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().enablePrepaidPlans().build())
            .enableAutoServiceReconnection().build()
    }
    private fun trusted(): Boolean {
        val u = try { URI(bridge.webView.url ?: "") } catch (_: Exception) { return false }
        return u.scheme == "https" && (u.port == -1 || u.port == 443) && u.host in setOf("xensyismesupply.web.id", "www.xensyismesupply.web.id")
    }
    private fun ready(call: PluginCall, run: () -> Unit) {
        activity.runOnUiThread { readyOnUiThread(call, run) }
    }
    private fun readyOnUiThread(call: PluginCall, run: () -> Unit) {
        if (!trusted()) { call.reject("Halaman tidak diizinkan."); return }
        if (billing.isReady) { run(); return }
        billing.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) run()
                else call.reject("Google Play belum tersedia. Instal melalui pengujian Google Play.")
            }
            override fun onBillingServiceDisconnected() { /* Auto-reconnection on next call. */ }
        })
    }
    @PluginMethod fun configure(call: PluginCall) {
        activity.runOnUiThread { configureOnUiThread(call) }
    }
    private fun configureOnUiThread(call: PluginCall) {
        val id = call.getString("accountId")
        if (!trusted() || id == null || !id.matches(Regex("[a-f0-9]{64}"))) { call.reject("Masuk terlebih dahulu."); return }
        accountId = id; call.resolve()
    }
    @PluginMethod fun getProducts(call: PluginCall) = ready(call) {
        val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(
            QueryProductDetailsParams.Product.newBuilder().setProductId(productId).setProductType(BillingClient.ProductType.SUBS).build()
        )).build()
        billing.queryProductDetailsAsync(params) { result, details ->
            if (result.responseCode != BillingClient.BillingResponseCode.OK) { call.reject("Harga Google Play belum tersedia."); return@queryProductDetailsAsync }
            product = details.productDetailsList.firstOrNull { it.productId == productId }
            val output = JSArray()
            product?.subscriptionOfferDetails?.filter { it.basePlanId in plans && it.offerId == null }?.forEach { offer ->
                val phase = offer.pricingPhases.pricingPhaseList.singleOrNull()
                if (phase != null && phase.recurrenceMode == ProductDetails.RecurrenceMode.NON_RECURRING) {
                    output.put(JSObject().put("id", offer.basePlanId).put("base_plan", offer.basePlanId)
                        .put("name", when(offer.basePlanId) { "reseller-monthly" -> "Bulanan"; "reseller-quarterly" -> "3 Bulan"; else -> "Tahunan" })
                        .put("price_text", phase.formattedPrice).put("period", phase.billingPeriod).put("native", true))
                }
            }
            call.resolve(JSObject().put("products", output))
        }
    }
    @PluginMethod fun purchase(call: PluginCall) = ready(call) {
        val plan = call.getString("basePlan")
        val id = accountId
        val item = product
        val offer = item?.subscriptionOfferDetails?.firstOrNull { it.basePlanId == plan && it.offerId == null && it.pricingPhases.pricingPhaseList.singleOrNull()?.recurrenceMode == ProductDetails.RecurrenceMode.NON_RECURRING }
        if (id == null || item == null || offer == null || plan !in plans) { call.reject("Paket Google Play belum tersedia."); return@ready }
        activity.runOnUiThread {
            val params = BillingFlowParams.newBuilder().setObfuscatedAccountId(id).setProductDetailsParamsList(listOf(
                BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(item).setOfferToken(offer.offerToken).build()
            )).build()
            // Prepaid extension is a new top-up flow, not an auto-renewing replacement.
            val result = billing.launchBillingFlow(activity, params)
            if (result.responseCode == BillingClient.BillingResponseCode.OK) call.resolve()
            else call.reject("Pembelian belum dimulai. Coba kembali dari Google Play.")
        }
    }
    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        when(result.responseCode) {
            BillingClient.BillingResponseCode.OK -> purchases?.forEach { process(it, false) }
            BillingClient.BillingResponseCode.USER_CANCELED -> event("canceled")
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> query(null)
            else -> event("error")
        }
    }
    private fun event(state: String) { activity.runOnUiThread { notifyListeners("purchaseState", JSObject().put("status", state)) } }
    private fun process(purchase: Purchase, restore: Boolean) {
        if (productId !in purchase.products) return
        if (purchase.purchaseState == Purchase.PurchaseState.PENDING) { event("pending"); return }
        if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED || accountId == null) return
        executor.execute {
            try {
                val body = JSONObject().put("purchase_token", purchase.purchaseToken).put("restore", restore)
                val response = request(body)
                event(if (response.optBoolean("active")) "active" else if (response.optString("status") == "pending") "pending" else "expired")
            } catch (_: Exception) { event("verification_pending") }
        }
    }
    private fun request(body: JSONObject): JSONObject {
        // Session is existing HttpOnly customer cookie. Never persist auth or purchase tokens in preferences.
        val url = "https://xensyismesupply.web.id/api/public/play-billing"
        val cookie = CookieManager.getInstance().getCookie("https://xensyismesupply.web.id/") ?: throw IllegalStateException("Sign in required")
        val conn = URI(url).toURL().openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"; conn.instanceFollowRedirects = false
            conn.connectTimeout = 15000; conn.readTimeout = 30000; conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json"); conn.setRequestProperty("Cookie", cookie)
            conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            if (conn.responseCode != 200) throw IllegalStateException("Verification pending")
            return JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
        } finally { conn.disconnect() }
    }
    @PluginMethod fun restore(call: PluginCall) = ready(call) { query(call) }
    private fun query(call: PluginCall?) {
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { result, purchases ->
            if (result.responseCode != BillingClient.BillingResponseCode.OK) { call?.reject("Pembelian belum dapat dipulihkan."); return@queryPurchasesAsync }
            purchases.forEach { process(it, true) }
            executor.execute {
                try { request(JSONObject().put("restore", true)); activity.runOnUiThread { call?.resolve() }; event("restored") }
                catch (_: Exception) { activity.runOnUiThread { call?.reject("Verifikasi belum tersedia. Coba kembali nanti.") } }
            }
        }
    }
    override fun handleOnResume() {
        super.handleOnResume()
        if (::billing.isInitialized && billing.isReady && accountId != null && trusted() && !syncing) { syncing = true; query(null); syncing = false }
    }
    override fun handleOnDestroy() { if (::billing.isInitialized) billing.endConnection(); executor.shutdown(); super.handleOnDestroy() }
}
