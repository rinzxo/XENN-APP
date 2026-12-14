package dev.xenobv.xensyisme

import android.app.Activity
import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "AppActions")
class AppActionsPlugin : Plugin() {
    private fun trusted() = NavigationRules.official(bridge.webView.url ?: "")

    @PluginMethod fun openExternal(call: PluginCall) {
        activity.runOnUiThread {
            val url = call.getString("url") ?: ""
            if (!trusted() || !NavigationRules.externalAllowed(url)) {
                call.reject("Tautan HTTPS tidak diizinkan."); return@runOnUiThread
            }
            try {
                activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE))
                call.resolve()
            } catch (_: Exception) { call.reject("Tidak ada aplikasi untuk membuka tautan. Instal browser atau aplikasi tujuan.") }
        }
    }

    @PluginMethod fun saveText(call: PluginCall) {
        activity.runOnUiThread {
            val content = call.getString("content") ?: ""
            val filename = call.getString("filename") ?: ""
            if (!trusted() || !NavigationRules.textFileAllowed(filename, content)) {
                call.reject("File TXT tidak valid atau terlalu besar."); return@runOnUiThread
            }
            try {
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/plain").putExtra(Intent.EXTRA_TITLE, filename)
                startActivityForResult(call, intent, "textFileSelected")
            } catch (_: Exception) { call.reject("Pilihan Simpan File tidak tersedia di HP ini.") }
        }
    }

    @ActivityCallback
    private fun textFileSelected(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK) {
            call.resolve(JSObject().put("cancelled", true)); return
        }
        val uri = result.data?.data
        if (uri == null || uri.scheme != "content") { call.reject("Lokasi file tidak valid."); return }
        try {
            val output = context.contentResolver.openOutputStream(uri, "wt") ?: throw IllegalStateException()
            output.use { it.write((call.getString("content") ?: "").toByteArray(Charsets.UTF_8)) }
            call.resolve(JSObject().put("saved", true))
        } catch (_: Exception) { call.reject("File gagal disimpan. Pilih folder lain dan coba lagi.") }
    }
}