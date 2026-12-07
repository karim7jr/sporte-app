import { corsPreflightResponse, jsonResponse } from './_lib/http.js';

export function OPTIONS() {
  return corsPreflightResponse();
}

export function GET() {
  try {
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    );
    const stripeConfigured = Boolean(
      process.env.STRIPE_SECRET_KEY?.trim().startsWith('sk_')
    );
    return jsonResponse({
      ok: true,
      env: {
        GEMINI_API_KEY: geminiConfigured,
        STRIPE_SECRET_KEY: stripeConfigured,
      },
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        errorCode: 'INTERNAL_ERROR',
        error: err instanceof Error ? err.message : 'Health check failed.',
      },
      500
    );
  }
}
