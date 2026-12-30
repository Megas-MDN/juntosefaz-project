import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { sign } from '../modules/webhooks/signature.js';

const { values } = parseArgs({
  options: {
    payment: { type: 'string' },
    amount: { type: 'string' },
    type: { type: 'string', default: 'payment.approved' },
    'event-id': { type: 'string', default: randomUUID() },
    url: { type: 'string', default: 'http://localhost:3000/api/v1/webhooks/payments' },
  },
});
const secret = process.env.WEBHOOK_SECRET;
if (!values.payment || !values.amount || !secret) {
  throw new Error('Uso: webhook:send --payment <id-no-gateway> --amount <centavos> (WEBHOOK_SECRET definido)');
}
const body = JSON.stringify({
  eventId: values['event-id'],
  type: values.type,
  gatewayPaymentId: values.payment,
  amountCents: Number(values.amount),
  occurredAt: new Date().toISOString(),
});
const timestamp = String(Math.floor(Date.now() / 1000));
const response = await fetch(values.url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Webhook-Timestamp': timestamp,
    'X-Webhook-Signature': sign(secret, timestamp, body),
  },
  body,
});
console.log(`event-id ${values['event-id']}: HTTP ${response.status}`, await response.text());
if (!response.ok) process.exitCode = 1;
