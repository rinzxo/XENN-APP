import { ActivityIndicator, View } from 'react-native';
import { Tabs } from 'expo-router';
import { GlobalOverlays } from '@/components/GlobalOverlays';
import { LiquidBottomNav } from '@/components/LiquidBottomNav';
import { OnboardingGate } from '@/components/OnboardingGate';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { SubscriptionGateModal } from '@/components/SubscriptionGateModal';
import { SupportLauncherAndSheet } from '@/components/SupportSheet';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { XENSY_COLORS } from '@/lib/theme';

export default function TabLayout() {
  const { lang } = useI18n();
  const { bootstrap, isLoading } = useAuth();

  if (isLoading && !bootstrap) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: XENSY_COLORS.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <ActivityIndicator size="large" color={XENSY_COLORS.primary} />
      </View>
    );
  }

  if (!bootstrap?.customer) {
    return <OnboardingGate />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: XENSY_COLORS.bg }}>
      <StorefrontHeader />
      <Tabs
        tabBar={(props) => <LiquidBottomNav {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: XENSY_COLORS.bg },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="library" options={{ title: 'Library' }} />
        <Tabs.Screen name="tutorial" options={{ title: lang === 'en' ? 'Guide' : 'Panduan' }} />
        <Tabs.Screen name="tools" options={{ title: 'Tools' }} />
        <Tabs.Screen name="developer" options={{ title: 'Developer' }} />
        <Tabs.Screen name="profile" options={{ title: lang === 'en' ? 'Profile' : 'Profil' }} />
        {/* Sub-storefront pages inside persistent Shell (header + floating bottom nav stay visible 1:1 with web!) */}
        <Tabs.Screen name="langganan" options={{ href: null }} />
        <Tabs.Screen name="auto-create" options={{ href: null }} />
        <Tabs.Screen name="methods" options={{ href: null }} />
        <Tabs.Screen name="ppob" options={{ href: null }} />
        <Tabs.Screen name="jaspay" options={{ href: null }} />
        <Tabs.Screen name="referral" options={{ href: null }} />
        <Tabs.Screen name="wallet" options={{ href: null }} />
      </Tabs>
      <SupportLauncherAndSheet />
      <GlobalOverlays />
      <SubscriptionGateModal />
    </View>
  );
}
