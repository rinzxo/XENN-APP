import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChatBubbleIcon, ExternalLinkIcon } from '@/components/StoreIcons';
import { useAuth } from '@/lib/auth';
import { useThemeColors } from '@/lib/theme';

/** 1:1 exact match of #page-tutorial in src/customer/app.html */
export default function TutorialScreen() {
  const c = useThemeColors();
  const { bootstrap } = useAuth();
  const channels = bootstrap?.channels ?? [];
  const tutorialUrl =
    (typeof bootstrap?.settings?.whatsapp_channel_url === 'string' &&
      bootstrap.settings.whatsapp_channel_url) ||
    channels[0]?.url ||
    '';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>PANDUAN LOGIN</Text>
        <Text style={styles.sub}>Petunjuk resmi aktivasi dan tata cara login aplikasi.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.waBox}>
            <ChatBubbleIcon size={26} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>TUTORIAL LOGIN VIA SALURAN WHATSAPP LENGKAP</Text>
            <Text style={styles.cardSub}>Saluran Resmi XENSYISME</Text>
          </View>
        </View>

        <Text style={styles.desc}>
          Ikuti panduan lengkap melalui saluran WhatsApp resmi XENSYISME untuk mengetahui cara
          login, penggantian cookies, dan aktivasi lisensi aplikasi secara mendalam.
        </Text>

        {tutorialUrl ? (
          <Pressable
            onPress={() => void Linking.openURL(tutorialUrl)}
            style={({ pressed }) => [styles.openBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
            <ExternalLinkIcon size={16} color={c.primary} />
            <Text style={styles.openBtnText}>Buka Tutorial</Text>
          </Pressable>
        ) : null}

        {channels.length > 0 ? (
          <View style={styles.channelList}>
            {channels.map((ch) => (
              <Pressable
                key={ch.id}
                onPress={() => void Linking.openURL(ch.url)}
                style={({ pressed }) => [
                  styles.channelBtn,
                  pressed && { transform: [{ scale: 0.98 }] },
                ]}>
                <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700', flex: 1 }}>
                  {ch.title}
                </Text>
                <Text style={{ color: c.primary, fontSize: 12, fontWeight: '700' }}>Buka →</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 145,
    gap: 18,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: -0.2 },
  sub: { color: '#777A80', fontSize: 12, marginTop: 3 },
  card: {
    maxWidth: 680,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 24,
    padding: 22,
    gap: 16,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  waBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', lineHeight: 22 },
  cardSub: { color: '#777A80', fontSize: 12, marginTop: 2 },
  desc: { color: '#A7A9AE', fontSize: 12, lineHeight: 19 },
  openBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  openBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  channelList: { gap: 8, marginTop: 4 },
  channelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
});
