import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { featureClosed, maintenanceMessage, type Feature } from './feature-rules';
import { cached } from './shared-cache.server';

export async function assertFeatureOpen(feature: Feature) {
  const value = await cached('feature_maintenance', 15_000, async () => {
    const { data, error } = await supabaseAdmin.from('site_settings').select('setting_value').eq('setting_key', 'feature_maintenance').maybeSingle();
    if (error) throw new Error('Status fitur belum dapat diperiksa. Coba lagi.');
    return data?.setting_value ?? null;
  });
  if (featureClosed(value, feature)) throw new Error(maintenanceMessage);
}