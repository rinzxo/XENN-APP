package dev.xenobv.xensyisme
import java.net.URI
object NavigationRules {
 fun official(value: String): Boolean {
  val uri = try { URI(value) } catch (_: Exception) { return false }
  return uri.scheme == "https" && uri.rawUserInfo == null && (uri.port == -1 || uri.port == 443) && uri.host in setOf("xensyismesupply.web.id", "www.xensyismesupply.web.id")
 }
 fun bridgeAllowed(origin: String, mainFrame: Boolean): Boolean = mainFrame && official(origin)
 fun externalAllowed(value: String): Boolean {
  if (value.length > 16384) return false
  val uri = try { URI(value) } catch (_: Exception) { return false }
  val host = uri.host?.lowercase() ?: return false
  return uri.scheme == "https" && uri.rawUserInfo == null && (uri.port == -1 || uri.port == 443) &&
   host.length <= 253 && host.contains('.') && !host.matches(Regex("[0-9.]+")) &&
   !host.endsWith(".localhost") && !host.endsWith(".local") && !host.endsWith(".internal") &&
   host.split('.').all { it.matches(Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")) }
 }
 fun channelAllowed(value: String): Boolean {
  val uri = try { URI(value) } catch (_: Exception) { return false }
  return uri.scheme == "https" && uri.rawUserInfo == null && (uri.port == -1 || uri.port == 443) && uri.host in setOf("whatsapp.com", "www.whatsapp.com", "chat.whatsapp.com", "wa.me", "t.me", "telegram.me")
 }
 fun textFileAllowed(filename: String, content: String): Boolean =
  filename.matches(Regex("[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\\.txt")) && content.isNotEmpty() && content.toByteArray(Charsets.UTF_8).size <= 5 * 1024 * 1024
}
