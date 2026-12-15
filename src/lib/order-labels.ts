/**
 * How an order's two axes read, for the order list and the order page.
 *
 * 'shipped' on `orders.status` is LEGACY: until #249 a shipment overwrote the
 * payment axis with it, so old rows still carry the value and must keep
 * rendering. It is deliberately absent from ORDER_PAYMENT_STATUS_OPTIONS —
 * offering it in a status picker is offering a human the same overwrite by hand.
 */
export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  paid: 'Paid',
  shipped: 'Shipped',
  completed: 'Completed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  failed: 'Failed',
};

/** The money/lifecycle axis — the only values a status picker may write. */
export const ORDER_PAYMENT_STATUS_OPTIONS = (['pending', 'paid', 'completed', 'cancelled', 'refunded', 'failed'] as const)
  .map((k) => [k, ORDER_STATUS_LABELS[k]] as const);

export const ORDER_FULFILLMENT_LABELS: Record<string, string> = {
  unfulfilled: 'Unfulfilled',
  picked: 'Picked',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
};

/** What the customer's mail and portal call the order: "#" and the id's first eight characters. */
export const orderNumber = (id: string) => `#${id.slice(0, 8)}`;
