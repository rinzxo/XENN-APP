import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/public/play-rtdn')({ server: { handlers: {
 POST: async ({ request }) => (await import('@/lib/play-billing.server')).handlePlayRtdn(request),
} } });
