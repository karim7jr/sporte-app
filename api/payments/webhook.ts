import { processStripeWebhookPayload } from '../_lib/backendCore.js';
import {
  enforceApiSecurity,
  getVercelPaymentDeps,
  jsonResponse,
  publicErrorMessage,
} from '../_lib/http.js';
import { logError, logInfo, logWarn } from '../_lib/logger.js';

const MAX_WEBHOOK_BYTES = 256 * 1024;

export async function POST(request: Request) {
  const guard = await enforceApiSecurity(request, 'stripe_webhook', 120, {
    isWebhook: true,
    keyByIpOnly: true,
  });
  if (guard.ok === false) return guard.response;

  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
      return jsonResponse(
        { errorCode: 'PAYLOAD_TOO_LARGE', error: 'Webhook payload too large.' },
        413,
        guard
      );
    }
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
      return jsonResponse(
        { errorCode: 'PAYLOAD_TOO_LARGE', error: 'Webhook payload too large.' },
        413,
        guard
      );
    }

    const sigHeader = request.headers.get('stripe-signature');
    const result = await processStripeWebhookPayload(
      rawBody,
      sigHeader,
      getVercelPaymentDeps()
    );

    if (result.status === 200) {
      logInfo('stripe_webhook_processed', {
        requestId: guard.requestId,
        eventType: (result.body as { eventType?: string })?.eventType,
        handled: (result.body as { handled?: boolean })?.handled,
      });
    } else {
      logWarn('stripe_webhook_rejected', {
        requestId: guard.requestId,
        status: result.status,
        errorCode: (result.body as { errorCode?: string })?.errorCode,
      });
    }

    return jsonResponse(result.body, result.status, guard);
  } catch (err) {
    logError('api_stripe_webhook_failed', err, { requestId: guard.requestId });
    return jsonResponse(
      {
        errorCode: 'INTERNAL_ERROR',
        error: publicErrorMessage(err, 'Unable to process Stripe webhook.'),
      },
      500,
      guard
    );
  }
}
