import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/public/ppob')({
  server: { handlers: { POST: async ({ request }) => {
    const { handlePpob } = await import('@/lib/ppob.server');
    return handlePpob(request);
  } } },
});