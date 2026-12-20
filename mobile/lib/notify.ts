export type NoticePayload = {
  id: number;
  title: string;
  message?: string;
  tone: 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
};

type Listener = (payload: NoticePayload) => void;
const listeners = new Set<Listener>();
let nextId = 1;

export function showNotice(
  title: string,
  message?: string,
  opts?: { tone?: 'info' | 'error'; actionLabel?: string; onAction?: () => void },
) {
  const payload: NoticePayload = {
    id: nextId++,
    title,
    message,
    tone: opts?.tone ?? (title === 'Gagal' ? 'error' : 'info'),
    actionLabel: opts?.actionLabel,
    onAction: opts?.onAction,
  };
  listeners.forEach((fn) => fn(payload));
}

export function subscribeNotice(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
