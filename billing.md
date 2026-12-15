# WillCrafty Plus billing

1. Apply billing.sql using the Supabase SQL editor. Only server functions should access the order table. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.
2. Set STRIPE_SECRET_KEY. Create a Stripe snapshot webhook endpoint at /api/webhook on your production domain for checkout.session.completed and checkout.session.async_payment_succeeded. Set STRIPE_WEBHOOK_SECRET to that endpoint’s signing secret. Use separate Stripe environments and databases for testing and production.
3. Set SITE_URL to the public HTTPS origin, RESEND_API_KEY to a sending key and RESEND_FROM to a sender on your verified domain. Disable link tracking for recovery links. Verify that hello@willcrafty.com receives customer replies. Redeploy after setting variables.
4. In Stripe test mode, complete Plus checkout, save the receipt and HTML companion, confirm an order appears in Supabase and sign in using the same verified email to reopen the purchase. Test events never send live email. Check signed webhook delivery in Stripe before launch. Monitor live bounces in Resend and failed webhook deliveries in Stripe.

## Operations

The payment return verifies the Checkout Session directly with Stripe. It works without accounts or email setup. Keep the receipt and pack until delivery is confirmed. The email link grants access to that order only. Avoid sharing it or logging session identifiers. Account history shows up to 100 recent purchases by verified email and checks Stripe again on opening an order. Purchases made before webhook setup are not backfilled.

Webhook failures return a retryable response. Restore missing configuration, then replay failed events through Stripe. The payment ID prevents duplicate rows. Resend's idempotency window limits duplicate delivery if the database update fails after mail acceptance. An emailed_at value records acceptance by Resend, not inbox delivery. To recover a lost link, sign in with the verified checkout email. If account access is unavailable, contact support with the payment reference and verify ownership separately.

Review refunds and disputes manually in Stripe. Previously downloaded files cannot be recalled, and a refund does not revoke these links automatically. Keep operational access to the orders table restricted and define order retention according to accounting and privacy requirements.
