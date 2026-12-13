import { adminRest, adminRpc, cashfreeBase, cashfreeHeaders, corsHeaders, getAuthenticatedUser, json } from "../_shared/cashfree.ts";

async function rows(path: string): Promise<Record<string, unknown>[]> {
  const response = await adminRest(path);
  const body = await response.text();
  if (!response.ok) throw new Error(body || "Could not validate the selected trip");
  return body ? JSON.parse(body) : [];
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await getAuthenticatedUser(request);
    const uid = String(user.id ?? "");
    const email = String(user.email ?? "");
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const input = await request.json();
    const payload = input as Record<string, unknown>;
    const tripId = String(payload.p_trip_id ?? "");
    const boardingId = String(payload.p_boarding_stop_id ?? "");
    const droppingId = String(payload.p_dropping_stop_id ?? "");
    const seats = payload.p_seats;
    const passengers = payload.p_passenger_details;
    if (!uid || !tripId || !boardingId || !droppingId || !Array.isArray(seats) || !seats.length || !Array.isArray(passengers) || passengers.length !== seats.length) {
      return json({ error: "Trip, stops, seats and passenger details are required" }, 400);
    }
    const seatNumbers = seats.map((value) => Number(value));
    if (seatNumbers.some((value) => !Number.isInteger(value) || value < 1) || new Set(seatNumbers).size !== seatNumbers.length || seatNumbers.length !== passengers.length) {
      return json({ error: "Selected seats are invalid" }, 400);
    }
    const passengerSeats = new Set<number>();
    const passengerDetails: Record<string, unknown>[] = [];
    for (const passenger of passengers as Record<string, unknown>[]) {
      const seatNo = Number(passenger.seat_no);
      const age = Number(passenger.age);
      const name = String(passenger.name ?? "").trim();
      const gender = String(passenger.gender ?? "").trim().toLowerCase();
      if (!seatNumbers.includes(seatNo) || passengerSeats.has(seatNo) || !name || name.length > 120 || !Number.isInteger(age) || age < 1 || age > 120 || !["male", "female", "other"].includes(gender)) {
        return json({ error: "Passenger details do not match the selected seats" }, 400);
      }
      passengerSeats.add(seatNo);
      const seatLabel = String(passenger.seat_label ?? "").trim().slice(0, 24);
      passengerDetails.push({ seat_no: seatNo, name, age, gender, ...(seatLabel ? { seat_label: seatLabel } : {}) });
    }
    const tripRows = await rows(`/app_trips?select=id,status,bus_id&id=eq.${encodeURIComponent(tripId)}&limit=1`);
    if (!tripRows.length || tripRows[0].status !== "scheduled") return json({ error: "This trip is no longer available" }, 409);
    const busRows = await rows(`/app_buses?select=total_seats,bus_name,operator_id&id=eq.${encodeURIComponent(String(tripRows[0].bus_id))}&limit=1`);
    const maxSeats = Number(busRows[0]?.total_seats ?? 0);
    if (!maxSeats || seatNumbers.some((value) => value > maxSeats)) return json({ error: "Selected seat is invalid for this bus" }, 400);
    const operatorId = String(busRows[0]?.operator_id ?? "");
    if (!operatorId) return json({ error: "This bus operator is not configured for online settlement yet" }, 409);
    const onboardingRows = await rows(`/app_operator_onboarding?select=status,cashfree_vendor_id,cashfree_vendor_status&operator_id=eq.${encodeURIComponent(operatorId)}&limit=1`);
    const onboarding = onboardingRows[0];
    const vendorReady = onboarding?.status === "verified" && Boolean(onboarding.cashfree_vendor_id)
      && String(onboarding.cashfree_vendor_status ?? "").toUpperCase() === "ACTIVE";
    const settingsRows = await rows("/app_settlement_settings?select=platform_commission_percent&id=eq.true&limit=1");
    const commissionPercent = Number(settingsRows[0]?.platform_commission_percent);
    if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent >= 100) return json({ error: "Operator settlement is not configured" }, 503);
    const stopRows = await rows(`/app_trip_stops?select=id,stop_order,stop_name&trip_id=eq.${encodeURIComponent(tripId)}&id=in.(${encodeURIComponent(`${boardingId},${droppingId}`)})`);
    const boarding = stopRows.find((stop) => stop.id === boardingId);
    const dropping = stopRows.find((stop) => stop.id === droppingId);
    if (!boarding || !dropping || Number(boarding.stop_order) >= Number(dropping.stop_order)) return json({ error: "Boarding and destination stops are invalid" }, 400);
    const segments = await adminRpc("app_get_booked_segments", { p_trip_id: tripId });
    if (Array.isArray(segments) && segments.some((segment) => seatNumbers.includes(Number((segment as Record<string, unknown>).seat_no))
      && Number((segment as Record<string, unknown>).segment_order) >= Number(boarding.stop_order)
      && Number((segment as Record<string, unknown>).segment_order) < Number(dropping.stop_order))) {
      return json({ error: "One or more seats were just booked. Please select seats again." }, 409);
    }
    const amount = Number(await adminRpc("app_trip_calculate_booking_fare", {
      p_trip_id: tripId,
      p_boarding_stop_id: boardingId,
      p_dropping_stop_id: droppingId,
      p_seats: seatNumbers,
    }));
    if (!Number.isFinite(amount) || amount < 1) return json({ error: "Fare is unavailable for this journey" }, 409);

    const customerName = String(metadata.full_name ?? metadata.name ?? payload.p_customer_name ?? "").trim();
    const phone = String(metadata.mobile ?? metadata.phone ?? payload.p_customer_phone ?? "").replace(/\D/g, "").slice(-10);
    if (!customerName || !/^[6-9]\d{9}$/.test(phone) || !email) return json({ error: "Update your name, email and valid mobile number in your profile before paying" }, 400);
    payload.p_customer_name = customerName;
    payload.p_passenger_details = passengerDetails;
    payload.p_customer_phone = phone;
    payload.p_customer_email = email;
    payload.p_payment_method = "cashfree";

    const orderId = `BT_${crypto.randomUUID().replaceAll("-", "")}`;
    const orderMeta: Record<string, unknown> = {
      notify_url: "https://yqqkikkeimqykxkkssov.supabase.co/functions/v1/cashfree-webhook",
    };
    if (input.client_platform === "web") {
      orderMeta.return_url = `https://deepesh7512.github.io/BookMySeat/?cashfree_order_id=${encodeURIComponent(orderId)}`;
    }

    const cashfreeResponse = await fetch(`${cashfreeBase()}/orders`, {
      method: "POST",
      headers: cashfreeHeaders({ "x-idempotency-key": crypto.randomUUID() }),
      body: JSON.stringify({
        order_id: orderId,
        order_amount: amount,
        order_currency: "INR",
        customer_details: {
          customer_id: uid,
          customer_name: customerName,
          customer_email: email,
          customer_phone: phone,
        },
        order_meta: orderMeta,
        order_note: `BusTrip bus ticket · ${String(boarding.stop_name)} to ${String(dropping.stop_name)}`,
        order_tags: { app: "bustrip", trip_id: tripId },
      }),
    });
    const cashfreeBody = await cashfreeResponse.json().catch(() => ({}));
    if (!cashfreeResponse.ok || !cashfreeBody.payment_session_id) {
      console.error("Cashfree create-order rejected", cashfreeResponse.status, cashfreeBody.type ?? "gateway_error");
      return json({ error: "Cashfree could not start payment. Please retry." }, 502);
    }

    const insert = await adminRest("/app_payment_orders", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        customer_user_id: uid,
        order_id: orderId,
        payment_session_id: cashfreeBody.payment_session_id,
        amount,
        currency: "INR",
        order_status: "ACTIVE",
        payment_status: "NOT_ATTEMPTED",
        payment_group: null,
        booking_payload: payload,
      }),
    });
    if (!insert.ok) {
      console.error("Could not save Cashfree order state", insert.status);
      return json({ error: "Payment was created but could not be linked to your booking. Contact support before retrying." }, 500);
    }
    const platformCommissionAmount = Math.round(amount * commissionPercent) / 100;
    const settlementInsert = await adminRest("/app_operator_settlements", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        order_id: orderId,
        operator_id: operatorId,
        cashfree_vendor_id: onboarding.cashfree_vendor_id,
        gross_amount: amount,
        platform_commission_percent: commissionPercent,
        platform_commission_amount: platformCommissionAmount,
        operator_amount: Math.round(amount * 100) / 100 - platformCommissionAmount,
        status: vendorReady ? "awaiting_payment" : "blocked",
        last_error: vendorReady ? null : "Settlement held until this operator's Cashfree vendor and bank details are active",
      }),
    });
    if (!settlementInsert.ok) {
      console.error("Could not save operator settlement ledger", settlementInsert.status);
      return json({ error: "Could not link this order to operator settlement. Please retry." }, 500);
    }
    const environment = (Deno.env.get("CASHFREE_ENVIRONMENT") ?? "").toUpperCase();
    const mode = environment === "PRODUCTION" || environment === "PROD" ? "production" : environment === "SANDBOX" || environment === "TEST" ? "sandbox" : "";
    if (!mode) throw new Error("CASHFREE_ENVIRONMENT must be explicitly set to SANDBOX or PRODUCTION");
    return json({ order_id: orderId, payment_session_id: cashfreeBody.payment_session_id, amount, currency: "INR", mode });
  } catch (error) {
    console.error("Cashfree order creation failed", error instanceof Error ? error.name : "unknown_error");
    return json({ error: "Could not create a secure Cashfree order. Please retry." }, 500);
  }
});
