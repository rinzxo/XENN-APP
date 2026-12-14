import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/public/play-billing')({ server: { handlers: {
 GET: async ({ request }) => (await import('@/lib/play-billing.server')).handlePlayBilling(request),
 POST: async ({ request }) => (await import('@/lib/play-billing.server')).handlePlayBilling(request),
} } });
