import { createFileRoute } from '@tanstack/react-router';
import { localCorsPreflight, withLocalCors } from '@/lib/cors.server';

export const Route = createFileRoute('/api/public/ppob')({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) => {
        const { handlePpob } = await import('@/lib/ppob.server');
        return withLocalCors(request, await handlePpob(request));
      },
    },
  },
});
