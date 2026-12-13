import {
  adminRest,
  adminRpc,
  corsHeaders,
  getAuthenticatedUser,
  json,
  razorpayAuthHeader,
  razorpayCredentials,
} from "../_shared/razorpay.ts";

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBuffer = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { keySecret } = razorpayCredentials();
    const user = await getAuthenticatedUser(request);
    const input = await request.json();

    const razorpayOrderId = String(input.razorpay_order_id ?? input.order_id ?? "").trim();
    const razorpayPaymentId = String(input.razorpay_payment_id ?? "").trim();
    const razorpaySignature = String(input.razorpay_signature ?? "").trim();

    if (!/^order_[A-Za-z0-9]+$/.test(razorpayOrderId)) {
      return json({ error: "Invalid Razorpay order ID" }, 400);
    }

    const lookup = await adminRest(
      `/app_payment_orders?select=id,booking_id,customer_user_id,order_id,payment_status,amount,currency&order_id=eq.${encodeURIComponent(razorpayOrderId)}&limit=1`
    );
    const savedText = await lookup.text();
    if (!lookup.ok) throw new Error("Could not look up the payment order");
    const savedRows = savedText ? (JSON.parse(savedText) as Record<string, unknown>[]) : [];
    const saved = savedRows[0];
    if (!saved || saved.customer_user_id !== user.id) {
      return json({ error: "Payment order not found" }, 404);
    }

    if (saved.booking_id) {
      const existingRows = await adminRpc("app_customer_finalize_cashfree_booking", { p_order_id: razorpayOrderId });
      const booking = Array.isArray(existingRows) ? (existingRows[0] as Record<string, unknown> | undefined) : undefined;
      if (booking?.booking_pnr) {
        return json({
          status: "SUCCESS",
          success: true,
          order_id: razorpayOrderId,
          payment_id: razorpayPaymentId || null,
          booking_id: booking.booking_id,
          booking_pnr: booking.booking_pnr,
          total_fare: booking.total_fare,
          payment_status: booking.payment_status,
          payment_method: booking.payment_method ?? "razorpay",
        });
      }
    }

    let verifiedPayment: Record<string, unknown> | null = null;
    if (razorpayPaymentId && razorpaySignature) {
      const generatedSignature = await computeHmacHex(keySecret, `${razorpayOrderId}|${razorpayPaymentId}`);
      if (!constantTimeEquals(generatedSignature, razorpaySignature)) {
        return json({ status: "FAILED", success: false, error: "Razorpay signature verification failed." }, 400);
      }

      const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
        headers: { Authorization: razorpayAuthHeader() },
      });
      const payBody = await payRes.json().catch(() => ({})) as Record<string, unknown>;
      if (!payRes.ok) {
        return json({ error: "Could not confirm payment with Razorpay" }, 502);
      }
      verifiedPayment = payBody;
    } else {
      // Fallback status check (e.g., user tapped "Check payment status" after checkout)
      const listRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}/payments`, {
        headers: { Authorization: razorpayAuthHeader() },
      });
      const listBody = await listRes.json().catch(() => ({})) as Record<string, unknown>;
      if (!listRes.ok) {
        return json({ error: "Could not fetch Razorpay payment status" }, 502);
      }
      const items = Array.isArray(listBody.items) ? (listBody.items as Record<string, unknown>[]) : [];
      verifiedPayment = items.find((p) => String(p.status ?? "").toLowerCase() === "captured") ?? null;

      if (!verifiedPayment) {
      const hasFailed = items.some((p) => String(p.status ?? "").toLowerCase() === "failed");
        const gatewayStatus = hasFailed ? "FAILED" : "PENDING";
        const stateUpdate = await adminRest(`/app_payment_orders?id=eq.${encodeURIComponent(String(saved.id))}`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            payment_status: gatewayStatus,
            order_status: gatewayStatus,
            updated_at: new Date().toISOString(),
          }),
        });
        if (!stateUpdate.ok) throw new Error("Could not save the checked Razorpay payment state");
        return json({ status: gatewayStatus, success: false });
      }
    }

    const paymentStatus = String(verifiedPayment.status ?? "").toLowerCase();
    const paymentOrderId = String(verifiedPayment.order_id ?? "");
    const paymentAmountPaise = Number(verifiedPayment.amount ?? 0);
    const expectedAmountPaise = Math.round(Number(saved.amount) * 100);
    const paymentCurrency = String(verifiedPayment.currency ?? "INR");

    if (
      paymentOrderId !== razorpayOrderId ||
      paymentAmountPaise !== expectedAmountPaise ||
      paymentCurrency !== String(saved.currency ?? "INR")
    ) {
      return json({ status: "FAILED", success: false, error: "Razorpay payment did not match the saved order." }, 409);
    }

    if (paymentStatus === "authorized") {
      const stateUpdate = await adminRest(`/app_payment_orders?id=eq.${encodeURIComponent(String(saved.id))}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ payment_status: "PENDING", order_status: "PENDING", payment_group: "razorpay", updated_at: new Date().toISOString() }),
      });
      if (!stateUpdate.ok) throw new Error("Could not save the authorized Razorpay payment state");
      return json({ status: "PENDING", success: false });
    }
    if (paymentStatus !== "captured") {
      const gatewayStatus = paymentStatus === "failed" ? "FAILED" : "PENDING";
      const stateUpdate = await adminRest(`/app_payment_orders?id=eq.${encodeURIComponent(String(saved.id))}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ payment_status: gatewayStatus, order_status: gatewayStatus, payment_group: "razorpay", updated_at: new Date().toISOString() }),
      });
      if (!stateUpdate.ok) throw new Error("Could not save the checked Razorpay payment state");
      return json({ status: gatewayStatus, success: false });
    }

    const update = await adminRest(`/app_payment_orders?id=eq.${encodeURIComponent(String(saved.id))}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        payment_status: "SUCCESS",
        order_status: "PAID",
        payment_group: "razorpay",
        updated_at: new Date().toISOString(),
      }),
    });
    if (!update.ok) throw new Error("Could not save the verified payment state");

    const finalRows = await adminRpc("app_customer_finalize_cashfree_booking", { p_order_id: razorpayOrderId });
    const booking = Array.isArray(finalRows) ? (finalRows[0] as Record<string, unknown> | undefined) : undefined;
    if (!booking?.booking_pnr) {
      return json({ status: "SUCCESS", error: "Payment verified; booking finalization is still processing" }, 202);
    }

    return json({
      status: "SUCCESS",
      success: true,
      order_id: razorpayOrderId,
      payment_id: String(verifiedPayment.id ?? razorpayPaymentId),
      booking_id: booking.booking_id,
      booking_pnr: booking.booking_pnr,
      total_fare: booking.total_fare,
      payment_status: booking.payment_status,
      payment_method: booking.payment_method ?? "razorpay",
    });
  } catch (error) {
    console.error("Razorpay payment verification failed", error instanceof Error ? error.name : "unknown_error");
    return json({ error: "Could not verify payment status. Please check My Trips or contact support." }, 500);
  }
});
