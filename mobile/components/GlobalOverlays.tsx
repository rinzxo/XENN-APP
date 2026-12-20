import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { api, PromoPopup } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/config';
import { notifyLocalRestock } from '@/lib/push';
import { NoticePayload, subscribeNotice } from '@/lib/notify';
import { XENSY_COLORS } from '@/lib/theme';

/** Handles background restock toast polling, cross-platform notices, and active promo popups */
export function GlobalOverlays() {
  const { bootstrap } = useAuth();
  const [notice, setNotice] = useState<NoticePayload | null>(null);
  const [activePopup, setActivePopup] = useState<PromoPopup | null>(null);
  const seenRestock = useRef<Set<string>>(new Set());
  const seenPopup = useRef<Set<string>>(new Set());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeNotice((payload) => {
      setNotice(payload);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setNotice(null), payload.onAction ? 7500 : 4500);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Show first unseen promo popup on session load
  useEffect(() => {
    const popups = bootstrap?.popups ?? [];
    if (!bootstrap?.customer || !popups.length) return;
    const next = popups.find((p) => !seenPopup.current.has(`${p.id}:${p.updated_at}`));
    if (next) {
      seenPopup.current.add(`${next.id}:${next.updated_at}`);
      setActivePopup(next);
    }
  }, [bootstrap?.customer, bootstrap?.popups]);

  // Poll restock_feed every 90-120s (jittered) and pause while backgrounded/hidden
  useEffect(() => {
    if (!bootstrap?.customer) return;
    let alive = true;
    let initialized = false;
    let appActive = AppState.currentState === 'active';

    const isVisible = () => {
      if (!appActive) return false;
      if (Platform.OS === 'web' && typeof document !== 'undefined' && document.hidden) return false;
      return true;
    };

    const poll = async () => {
      if (!isVisible()) return;
      try {
        const res = await api.restockFeed();
        if (!alive) return;
        if (!initialized) {
          res.items.forEach((i) => seenRestock.current.add(i.id));
          initialized = true;
          return;
        }
        const fresh = res.items.find((i) => !seenRestock.current.has(i.id));
        if (fresh) {
          seenRestock.current.add(fresh.id);
          void notifyLocalRestock(fresh.name);
          setNotice({
            id: Date.now(),
            title: `Restock baru: ${fresh.name}`,
            tone: 'info',
          });
          setTimeout(() => {
            if (alive) setNotice((cur) => (cur?.title === `Restock baru: ${fresh.name}` ? null : cur));
          }, 4500);
        }
      } catch {
        // Ignore transient network errors on background poll.
      }
    };

    const sub = AppState.addEventListener('change', (next) => {
      appActive = next === 'active';
    });
    const initTimer = setTimeout(() => void poll(), 8_000 + Math.floor(Math.random() * 12_000));
    const id = setInterval(() => void poll(), 90_000 + Math.floor(Math.random() * 30_000));
    return () => {
      alive = false;
      sub.remove();
      clearTimeout(initTimer);
      clearInterval(id);
    };
  }, [bootstrap?.customer]);

  const popupImg = resolveMediaUrl(activePopup?.image_url);

  return (
    <>
      {notice ? (
        <View pointerEvents="box-none" style={styles.toastWrap}>
          <Pressable
            onPress={() => setNotice(null)}
            style={[styles.toast, notice.tone === 'error' && styles.toastError]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={[
                  styles.toastMsg,
                  notice.tone === 'error' && { color: '#FCA5A5' },
                ]}>
                {notice.title}
              </Text>
              {notice.message ? <Text style={styles.toastSub}>{notice.message}</Text> : null}
            </View>
            {notice.actionLabel && notice.onAction ? (
              <Pressable
                onPress={() => {
                  const fn = notice.onAction;
                  setNotice(null);
                  fn?.();
                }}
                style={styles.toastAction}>
                <Text style={styles.toastActionTxt}>{notice.actionLabel}</Text>
              </Pressable>
            ) : null}
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={Boolean(activePopup)}
        transparent
        animationType="fade"
        onRequestClose={() => setActivePopup(null)}>
        <View style={styles.backdrop}>
          <View style={styles.popupCard}>
            {popupImg ? (
              <Image source={{ uri: popupImg }} style={styles.popupImg} resizeMode="cover" />
            ) : null}
            <View style={{ padding: 18, gap: 10 }}>
              <Text style={styles.popupTitle}>{activePopup?.title}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={() => setActivePopup(null)} style={styles.closeBtn}>
                  <Text style={{ color: '#F1F1F2', fontWeight: '600', fontSize: 12 }}>Tutup</Text>
                </Pressable>
                {activePopup?.target_url ? (
                  <Pressable
                    onPress={() => {
                      const url = activePopup.target_url!;
                      setActivePopup(null);
                      void WebBrowser.openBrowserAsync(url);
                    }}
                    style={styles.ctaBtn}>
                    <Text style={{ color: '#101113', fontWeight: '800', fontSize: 12 }}>Buka</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    top: 56,
    left: 16,
    right: 16,
    zIndex: 90,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    maxWidth: 440,
    width: '100%',
    backgroundColor: 'rgba(28, 30, 35, 0.97)',
    borderWidth: 1,
    borderColor: 'rgba(61, 190, 154, 0.35)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
  },
  toastError: {
    borderColor: 'rgba(248, 113, 113, 0.42)',
  },
  toastMsg: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  toastSub: { color: '#C4C7CC', fontSize: 12, lineHeight: 17 },
  toastAction: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  toastActionTxt: { color: '#101113', fontSize: 12, fontWeight: '800' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  popupCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 24,
    overflow: 'hidden',
  },
  popupImg: { width: '100%', height: 220, backgroundColor: '#101113' },
  popupTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  closeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  ctaBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
});
