# BusTrip Web Portal

Static bus ticket booking portal for BusTrip, with passenger booking, account, ticket and admin management flows.

The customer booking flow uses authenticated Supabase Edge Functions for Cashfree and Razorpay order creation and server-side payment verification. The browser never creates bookings or confirms a ticket based on checkout callbacks alone. Keep gateway secrets out of this repository and browser bundle. Cashfree mode must be explicitly set to `SANDBOX` for testing or `PRODUCTION` for live payments.

Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` as Supabase secrets before enabling Razorpay, then deploy its order and verification functions from this folder:

```powershell
npx.cmd supabase secrets set RAZORPAY_KEY_ID="<key-id>" RAZORPAY_KEY_SECRET="<secret>"
npx.cmd supabase functions deploy razorpay-create-order
npx.cmd supabase functions deploy razorpay-verify-payment
```

The Cashfree functions used by the website are `cashfree-create-order`, `cashfree-verify-payment`, and `cashfree-webhook`. Use the linked production Supabase project and production gateway credentials before launch.
