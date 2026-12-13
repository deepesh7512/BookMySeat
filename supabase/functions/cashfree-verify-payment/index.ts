import { adminRest, adminRpc, cashfreeBase, cashfreeHeaders, corsHeaders, getAuthenticatedUser, json } from "../_shared/cashfree.ts";
import { scheduleCashfreeSettlement } from "../_shared/easy_split.ts";

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  const body = await response.text();
  if (!response.ok) throw new Error(body || `Cashfree request failed (${response.status})`);
  return body ? JSON.parse(body) : {};
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await getAuthenticatedUser(request);
    const { order_id: orderId } = await request.json();
    if (typeof orderId !== "string" || !/^BT_[a-f0-9]{32}$/.test(orderId)) return json({ error: "Invalid payment order" }, 400);
    const lookup = await adminRest(`/app_payment_orders?select=id,booking_id,customer_user_id,order_id,payment_status,amount,currency&order_id=eq.${encodeURIComponent(orderId)}&limit=1`);
    const savedText = await lookup.text();
    if (!lookup.ok) throw new Error("Could not look up the payment order");
    const savedRows = savedText ? JSON.parse(savedText) as Record<string, unknown>[] : [];
    const saved = savedRows[0];
    if (!saved || saved.customer_user_id !== user.id) return json({ error: "Payment order not found" }, 404);

    const cashfreeResponse = await fetch(`${cashfreeBase()}/orders/${encodeURIComponent(orderId)}/payments`, {
      headers: cashfreeHeaders(),
    });
    const payments = await responseJson(cashfreeResponse);
    const attempts = Array.isArray(payments) ? payments as Record<string, unknown>[] : [];
    const success = attempts.find((payment) => String(payment.payment_status ?? "").toUpperCase() === "SUCCESS");
    const paymentGroup = success ? (String(success.payment_group ?? "").trim().toLowerCase() || "cashfree") : null;
    if (success && (Math.abs(Number(success.payment_amount) - Number(saved.amount)) >= 0.01 || String(success.payment_currency ?? "INR") !== String(saved.currency ?? "INR"))) {
      return json({ error: "Cashfree payment amount did not match the saved order" }, 409);
    }
    const statuses = attempts.map((payment) => String(payment.payment_status ?? "").toUpperCase());
    const gatewayStatus = success ? "SUCCESS"
      : statuses.some((state) => state === "PENDING" || state === "NOT_ATTEMPTED") ? "PENDING"
      : statuses.some((state) => state === "USER_DROPPED") ? "CANCELLED"
      : statuses.some((state) => state === "FAILED") ? "FAILED"
      : String((payments as Record<string, unknown>).order_status ?? "PENDING").toUpperCase();

    const update = await adminRest(`/app_payment_orders?id=eq.${encodeURIComponent(String(saved.id))}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        payment_status: gatewayStatus,
        order_status: gatewayStatus === "SUCCESS" ? "PAID" : gatewayStatus,
        ...(gatewayStatus === "SUCCESS" ? { payment_group: paymentGroup } : {}),
        updated_at: new Date().toISOString(),
      }),
    });
    if (!update.ok) throw new Error("Could not save the verified payment state");
    if (gatewayStatus !== "SUCCESS") return json({ status: gatewayStatus });

    const finalRows = await adminRpc("app_customer_finalize_cashfree_booking", { p_order_id: orderId });
    scheduleCashfreeSettlement(orderId);
    const booking = Array.isArray(finalRows) ? finalRows[0] as Record<string, unknown> | undefined : undefined;
    if (!booking?.booking_pnr) return json({ status: "SUCCESS", error: "Payment verified; booking finalization is still processing" }, 202);
    return json({
      status: "SUCCESS",
      booking_id: booking.booking_id,
      booking_pnr: booking.booking_pnr,
      total_fare: booking.total_fare,
      payment_status: booking.payment_status,
      payment_method: booking.payment_method || paymentGroup || "cashfree",
    });
  } catch (error) {
    console.error("Cashfree payment verification failed", error instanceof Error ? error.name : "unknown_error");
    return json({ error: "Could not verify Cashfree payment status. Please check My Trips or contact support." }, 500);
  }
});
