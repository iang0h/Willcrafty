# Optional account services

1. Run accounts.sql in Supabase. Use billing.sql for orders. Do not expose service credentials to the browser.
2. Set SUPABASE_URL (project URL without trailing slash), SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and WILLCRAFTY_ORIGIN (exact production HTTPS origin without trailing slash) in Vercel. Set ADMIN_USER_IDS to comma-separated verified Supabase user UUIDs for the operations team only. Redeploy. Use one canonical origin for sign-in.
3. Enable Google and Apple in Supabase Auth, configure each provider’s callback to Supabase and allow the WillCrafty origin with trailing slash as the redirect URL. Use the email OTP template with {{ .Token }} for both sign-up and sign-in. Configure SMTP and abuse limits before opening registration.
4. Test both provider tabs, email code delivery, cloud version restore from a second device, account deletion and admin permissions on staging. Cloud saves are manual and require explicit consent. The latest 50 versions are listed, and removing newer ones exposes older ones. The admin queue, customer and order lists show up to 50 entries each.
5. Login state lives only in the tab until reload or token expiry. Cloud decryption requires the original passphrase even after account recovery. Account deletion cascades to cloud versions and requests. Billing data is separate. Define and publish applicable billing retention, Supabase backup retention and contact details before launch.

## Optional Vault subscription
Only set VAULT_BILLING=enabled after configuring the Stripe customer portal for cancellations, testing the annual MYR 49 subscription in test mode, and confirming the public merchant name and renewal terms. This switch applies to new cloud writes. Reading and deleting existing versions does not require a paid subscription. The account panel checks Stripe directly. Keep billing enabled while subscriptions exist and handle refund and cancellation requests through Stripe. Local drafting remains free.
