import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, SupportContact } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { XENSY_COLORS } from '@/lib/theme';
import { HeadsetIcon, SupportRobotIcon } from './StoreIcons';

type ChatMsg = { role: 'user' | 'assistant'; content: string; handoff?: boolean };

/** Persistent 2-piece CS Admin + AI Robot launcher and in-app bottom sheet matching #supportActions */
export function SupportLauncherAndSheet() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'ai' | 'cs'>('ai');
  const [contacts, setContacts] = useState<SupportContact[]>([]);
  const [loadingCs, setLoadingCs] = useState(false);

  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      content:
        'Halo! Saya Asisten AI Xensyisme. Ada yang bisa saya bantu soal produk, langganan, atau transaksi?',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || contacts.length > 0) return;
    setLoadingCs(true);
    api
      .supportContacts()
      .then((res) => setContacts(res.contacts ?? []))
      .catch(() => {})
      .finally(() => setLoadingCs(false));
  }, [open, contacts.length]);

  function openMode(nextTab: 'ai' | 'cs') {
    setTab(nextTab);
    setOpen(true);
  }

  async function sendChat() {
    const text = draft.trim();
    if (!text || sending) return;
    const nextHistory: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(nextHistory);
    setDraft('');
    setSending(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);

    try {
      const res = await api.supportChat(
        nextHistory.map((m) => ({ role: m.role, content: m.content })),
        token,
      );
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.reply, handoff: res.handoff },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            e instanceof Error
              ? `${e.message} Kamu juga bisa langsung hubungi CS Admin.`
              : 'Layanan AI sedang sibuk. Silakan hubungi CS Admin.',
          handoff: true,
        },
      ]);
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    }
  }

  function openTelegram(c: SupportContact) {
    const url =
      c.url || (c.telegram ? `https://t.me/${c.telegram.replace(/^@/, '')}` : '');
    if (url) void Linking.openURL(url);
  }

  return (
    <>
      <View
        pointerEvents="box-none"
        style={[styles.fabStack, { bottom: Math.max(88, insets.bottom + 82) }]}>
        <Pressable
          onPress={() => openMode('cs')}
          style={({ pressed }) => [styles.csPill, pressed && { transform: [{ scale: 0.94 }] }]}>
          <HeadsetIcon size={15} color="#F1F1F2" strokeWidth={1.8} />
          <Text style={styles.csPillText}>CS Admin</Text>
        </Pressable>

        <Pressable
          onPress={() => openMode('ai')}
          style={({ pressed }) => [styles.botOrb, pressed && { transform: [{ scale: 0.92 }] }]}>
          <SupportRobotIcon size={34} color="#F1F1F2" />
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={styles.tabSwitch}>
                <Pressable
                  onPress={() => setTab('ai')}
                  style={[styles.tabBtn, tab === 'ai' && styles.tabBtnOn]}>
                  <Text style={[styles.tabTxt, tab === 'ai' && { color: '#101113' }]}>
                    Xensyisme AI
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setTab('cs')}
                  style={[styles.tabBtn, tab === 'cs' && styles.tabBtnOn]}>
                  <Text style={[styles.tabTxt, tab === 'cs' && { color: '#101113' }]}>CS Admin</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => setOpen(false)} style={styles.closeBtn}>
                <Text style={{ color: '#A7A9AE', fontSize: 16, fontWeight: '700' }}>✕</Text>
              </Pressable>
            </View>

            {tab === 'cs' ? (
              <ScrollView contentContainerStyle={styles.csList}>
                <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
                  Hubungi CS Admin Telegram
                </Text>
                <Text style={{ color: '#8A9395', fontSize: 12, lineHeight: 18 }}>
                  Pilih admin aktif di bawah untuk komplain transaksi, kendala akun, atau bantuan
                  langsung.
                </Text>
                {loadingCs ? (
                  <ActivityIndicator color={XENSY_COLORS.text} style={{ marginTop: 20 }} />
                ) : contacts.length === 0 ? (
                  <View style={styles.csEmpty}>
                    <Text style={{ color: '#777A80', fontSize: 12 }}>
                      Kontak CS belum diatur oleh admin.
                    </Text>
                  </View>
                ) : (
                  contacts.map((ct, idx) => (
                    <Pressable
                      key={ct.id || ct.name || String(idx)}
                      onPress={() => openTelegram(ct)}
                      style={({ pressed }) => [
                        styles.csCard,
                        pressed && { transform: [{ scale: 0.98 }] },
                      ]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 14 }}>
                          {ct.name}
                        </Text>
                        <Text style={{ color: '#8A9395', fontSize: 12, marginTop: 2 }}>
                          {ct.role || ct.telegram || 'Customer Support'}
                        </Text>
                      </View>
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                        Chat →
                      </Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            ) : (
              <View style={{ flex: 1 }}>
                <ScrollView
                  ref={scrollRef}
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.chatList}>
                  {messages.map((m, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.bubble,
                        m.role === 'user' ? styles.userBubble : styles.aiBubble,
                      ]}>
                      <Text
                        style={{
                          color: m.role === 'user' ? '#101113' : '#F1F1F2',
                          fontSize: 13,
                          lineHeight: 19,
                        }}>
                        {m.content}
                      </Text>
                      {m.handoff ? (
                        <Pressable onPress={() => setTab('cs')} style={styles.handoffBtn}>
                          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                            Buka Menu CS Admin →
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                  {sending ? (
                    <View style={[styles.bubble, styles.aiBubble]}>
                      <ActivityIndicator size="small" color="#F1F1F2" />
                    </View>
                  ) : null}
                </ScrollView>

                <View style={styles.inputBar}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Tulis pertanyaan kamu..."
                    placeholderTextColor="#777A80"
                    style={styles.chatInput}
                    onSubmitEditing={() => void sendChat()}
                  />
                  <Pressable
                    disabled={sending || !draft.trim()}
                    onPress={() => void sendChat()}
                    style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.45 }]}>
                    <Text style={{ color: '#101113', fontWeight: '800', fontSize: 12 }}>Kirim</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fabStack: {
    position: 'absolute',
    right: 14,
    alignItems: 'flex-end',
    gap: 8,
    zIndex: 45,
  },
  csPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 10,
  },
  csPillText: { color: '#F1F1F2', fontSize: 11.5, fontWeight: '600' },
  botOrb: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.55,
    shadowRadius: 16,
    elevation: 14,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    height: '84%',
    maxHeight: 620,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: '#17181B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 9,
    backgroundColor: '#777A80',
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: '#101113',
    borderRadius: 999,
    padding: 3,
    gap: 4,
  },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  tabBtnOn: { backgroundColor: '#FFFFFF' },
  tabTxt: { color: '#8A9395', fontSize: 12, fontWeight: '700' },
  closeBtn: { padding: 6 },
  csList: { padding: 16, gap: 12 },
  csEmpty: {
    backgroundColor: '#101113',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
  },
  csCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  chatList: { padding: 14, gap: 10 },
  bubble: { maxWidth: '84%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#FFFFFF' },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  handoffBtn: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  inputBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#101113',
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    color: '#F1F1F2',
    fontSize: 13,
  },
  sendBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    borderRadius: 999,
    justifyContent: 'center',
  },
});
