import { adminRest, adminRpc, cashfreeBase, cashfreeHeaders, errorMessage, json } from "../_shared/cashfree.ts";
import { scheduleCashfreeSettlement } from "../_shared/easy_split.ts";

async function validSignature(timestamp: string, rawBody: string, signature: string): Promise<boolean> {
  const secret = Deno.env.get("CASHFREE_CLIENT_SECRET");
  if (!secret) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + rawBody));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  if (expected.length !== signature.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const rawBody = await request.text();
    const timestamp = request.headers.get("x-webhook-timestamp") ?? "";
    const signature = request.headers.get("x-webhook-signature") ?? "";
    if (!timestamp || !signature || !await validSignature(timestamp, rawBody, signature)) return json({ error: "Invalid webhook signature" }, 401);
    const event = JSON.parse(rawBody) as Record<string, any>;
    const orderId = String(event.data?.order?.order_id ?? "");
    if (!/^BT_[a-f0-9]{32}$/.test(orderId)) return json({ received: true });

    const lookup = await adminRest(`/app_payment_orders?select=id,booking_id,order_id,amount,currency&order_id=eq.${encodeURIComponent(orderId)}&limit=1`);
    const savedText = await lookup.text();
    if (!lookup.ok) throw new Error("Could not find linked payment order");
    const savedRows = savedText ? JSON.parse(savedText) as Record<string, unknown>[] : [];
    if (!savedRows.length) return json({ received: true });

    // Treat the signed webhook as a signal, then independently confirm status with Cashfree.
    const paymentResponse = await fetch(`${cashfreeBase()}/orders/${encodeURIComponent(orderId)}/payments`, { headers: cashfreeHeaders() });
    const paymentText = await paymentResponse.text();
    if (!paymentResponse.ok) throw new Error("Could not confirm payment with Cashfree");
    const attempts = paymentText ? JSON.parse(paymentText) as Record<string, unknown>[] : [];
    const paidAttempt = attempts.find((payment) => String(payment.payment_status ?? "").toUpperCase() === "SUCCESS");
    if (!paidAttempt || Math.abs(Number(paidAttempt.payment_amount) - Number(savedRows[0].amount)) >= 0.01
      || String(paidAttempt.payment_currency ?? "INR") !== String(savedRows[0].currency ?? "INR")) return json({ received: true });

    const update = await adminRest(`/app_payment_orders?id=eq.${encodeURIComponent(String(savedRows[0].id))}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        payment_status: "SUCCESS",
        order_status: "PAID",
        payment_group: String(paidAttempt.payment_group ?? "").trim().toLowerCase() || "cashfree",
        updated_at: new Date().toISOString(),
      }),
    });
    if (!update.ok) throw new Error("Could not record verified payment");
    await adminRpc("app_customer_finalize_cashfree_booking", { p_order_id: orderId });
    scheduleCashfreeSettlement(orderId);
    return json({ received: true });
  } catch (error) {
    console.error("Cashfree webhook processing failed", errorMessage(error));
    return json({ error: "Webhook processing failed" }, 400);
  }
});
