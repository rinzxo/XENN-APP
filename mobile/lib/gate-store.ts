export type GatePayload = {
  title?: string;
  message?: string;
  hideTrial?: boolean;
};

type Listener = (payload: GatePayload | null) => void;

const listeners = new Set<Listener>();

export function openSubscriptionGate(payload: GatePayload = {}) {
  for (const fn of listeners) fn(payload);
}

export function closeSubscriptionGate() {
  for (const fn of listeners) fn(null);
}

export function subscribeGate(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
