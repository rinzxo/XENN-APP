import { OrderPayload } from './api';

let activeOrder: OrderPayload | null = null;

export function setActiveOrder(order: OrderPayload | null) {
  activeOrder = order;
}

export function getActiveOrder(): OrderPayload | null {
  return activeOrder;
}

