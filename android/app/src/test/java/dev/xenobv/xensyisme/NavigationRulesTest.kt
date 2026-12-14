package dev.xenobv.xensyisme
import org.junit.Assert.*
import org.junit.Test
class NavigationRulesTest {
 @Test fun officialHttpsAllowed() { assertTrue(NavigationRules.official("https://xensyismesupply.web.id/masuk")) }
 @Test fun officialWwwAllowed() { assertTrue(NavigationRules.official("https://www.xensyismesupply.web.id/")) }
 @Test fun cleartextRejected() { assertFalse(NavigationRules.official("http://xensyismesupply.web.id/")) }
 @Test fun unrelatedDomainRejected() { assertFalse(NavigationRules.official("https://example.com/")) }
 @Test fun suffixAttackRejected() { assertFalse(NavigationRules.official("https://xensyismesupply.web.id.example.com/")) }
 @Test fun nonstandardPortRejected() { assertFalse(NavigationRules.official("https://xensyismesupply.web.id:444/")) }
 @Test fun iframeCannotUseBridge() { assertFalse(NavigationRules.bridgeAllowed("https://xensyismesupply.web.id", false)) }
 @Test fun thirdPartyCannotUseBridge() { assertFalse(NavigationRules.bridgeAllowed("https://hcaptcha.com", true)) }
 @Test fun mainFrameCanUseBridge() { assertTrue(NavigationRules.bridgeAllowed("https://xensyismesupply.web.id", true)) }
 @Test fun whatsappChannelOpensExternally() { assertTrue(NavigationRules.channelAllowed("https://whatsapp.com/channel/example")) }
 @Test fun telegramChannelOpensExternally() { assertTrue(NavigationRules.channelAllowed("https://t.me/example")) }
 @Test fun unsafeChannelsRejected() {
  listOf("javascript:alert(1)", "intent://example", "http://whatsapp.com/channel/x", "https://whatsapp.com.evil.test/x", "https://user:pass@whatsapp.com/x", "https://whatsapp.com:444/x").forEach { assertFalse(NavigationRules.channelAllowed(it)) }
 }
 @Test fun emailLoginLinkOpensExternally() {
  assertTrue(NavigationRules.externalAllowed("https://alight-creative.firebaseapp.com/__/auth/action?mode=signIn&oobCode=example&continueUrl=https%3A%2F%2Falightcreative.com"))
 }
 @Test fun netflixDevicesOpenExternally() {
  listOf("https://www.netflix.com/?nftoken=example", "https://netflix.com/tv8", "https://www.netflix.com/account").forEach { assertTrue(NavigationRules.externalAllowed(it)) }
 }
 @Test fun externalUnsafeLinksRejected() {
  listOf("javascript:alert(1)", "intent://example", "file:///etc/passwd", "http://example.com/", "https://user:pass@example.com/", "https://example.com:444/", "https://127.0.0.1/", "https://[::1]/", "https://localhost/", "https://x.local/", "https://x.internal/", "https://example.com/" + "a".repeat(16384)).forEach { assertFalse(it, NavigationRules.externalAllowed(it)) }
 }
 @Test fun validTxtCanBeSaved() { assertTrue(NavigationRules.textFileAllowed("xensyisme-order-1.txt", "akun uji")) }
 @Test fun pathsAndNonTxtRejected() {
  listOf("../accounts.txt", "accounts.html", "/accounts.txt").forEach { assertFalse(NavigationRules.textFileAllowed(it, "uji")) }
 }
 @Test fun emptyOrOversizeTextRejected() {
  assertFalse(NavigationRules.textFileAllowed("accounts.txt", ""))
  assertFalse(NavigationRules.textFileAllowed("accounts.txt", "a".repeat(5 * 1024 * 1024 + 1)))
 }
}
