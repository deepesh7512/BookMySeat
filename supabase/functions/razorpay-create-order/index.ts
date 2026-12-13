import {
  adminRest,
  adminRpc,
  corsHeaders,
  getAuthenticatedUser,
  json,
  razorpayAuthHeader,
  razorpayCredentials,
} from "../_shared/razorpay.ts";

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
    const { keyId } = razorpayCredentials();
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
    if (!tripRows.length || tripRows[0].status !== "scheduled") {
      return json({ error: "This trip is no longer available" }, 409);
    }

    const busRows = await rows(`/app_buses?select=total_seats,bus_name&id=eq.${encodeURIComponent(String(tripRows[0].bus_id))}&limit=1`);
    const maxSeats = Number(busRows[0]?.total_seats ?? 0);
    if (!maxSeats || seatNumbers.some((value) => value > maxSeats)) {
      return json({ error: "Selected seat is invalid for this bus" }, 400);
    }

    const stopRows = await rows(`/app_trip_stops?select=id,stop_order,stop_name&trip_id=eq.${encodeURIComponent(tripId)}&id=in.(${encodeURIComponent(`${boardingId},${droppingId}`)})`);
    const boarding = stopRows.find((stop) => stop.id === boardingId);
    const dropping = stopRows.find((stop) => stop.id === droppingId);
    if (!boarding || !dropping || Number(boarding.stop_order) >= Number(dropping.stop_order)) {
      return json({ error: "Boarding and destination stops are invalid" }, 400);
    }

    const segments = await adminRpc("app_get_booked_segments", { p_trip_id: tripId });
    if (
      Array.isArray(segments) &&
      segments.some((segment) =>
        seatNumbers.includes(Number((segment as Record<string, unknown>).seat_no)) &&
        Number((segment as Record<string, unknown>).segment_order) >= Number(boarding.stop_order) &&
        Number((segment as Record<string, unknown>).segment_order) < Number(dropping.stop_order)
      )
    ) {
      return json({ error: "One or more seats were just booked. Please select seats again." }, 409);
    }

    const amount = Number(
      await adminRpc("app_trip_calculate_booking_fare", {
        p_trip_id: tripId,
        p_boarding_stop_id: boardingId,
        p_dropping_stop_id: droppingId,
        p_seats: seatNumbers,
      })
    );
    if (!Number.isFinite(amount) || amount < 1) {
      return json({ error: "Fare is unavailable for this journey" }, 409);
    }

    const customerName = String(metadata.full_name ?? metadata.name ?? payload.p_customer_name ?? "").trim();
    const phone = String(metadata.mobile ?? metadata.phone ?? payload.p_customer_phone ?? "").replace(/\D/g, "").slice(-10);
    if (!customerName || !/^[6-9]\d{9}$/.test(phone) || !email) {
      return json({ error: "Update your name, email and valid mobile number in your profile before paying" }, 400);
    }

    const bookingPayload: Record<string, unknown> = {
      p_trip_id: tripId,
      p_boarding_stop_id: boardingId,
      p_dropping_stop_id: droppingId,
      p_seats: seatNumbers,
      p_customer_name: customerName,
      p_customer_phone: phone,
      p_customer_email: email,
      p_passenger_details: passengerDetails,
      p_payment_method: "razorpay",
    };

    const receipt = `BT_${crypto.randomUUID().replaceAll("-", "").slice(0, 32)}`;
    const amountInPaise = Math.round(amount * 100);

    const razorpayResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: razorpayAuthHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: "INR",
        receipt,
        notes: {
          app: "bustrip",
          trip_id: tripId,
          customer_user_id: uid,
        },
      }),
    });

    const body = await razorpayResponse.json().catch(() => ({}));
    if (!razorpayResponse.ok || !body.id) {
      console.error("Razorpay order creation rejected", razorpayResponse.status, body.error?.code ?? "gateway_error");
      // A Razorpay 401 means our server-to-Razorpay credentials were rejected;
      // it is not an expired customer Supabase session.
      return json({ error: body.error?.description || "Razorpay could not start payment. Please retry." }, 502);
    }

    const orderId = String(body.id);
    const insert = await adminRest("/app_payment_orders", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        customer_user_id: uid,
        order_id: orderId,
        payment_session_id: orderId,
        amount,
        currency: "INR",
        order_status: "ACTIVE",
        payment_status: "NOT_ATTEMPTED",
        payment_group: "razorpay",
        booking_payload: bookingPayload,
      }),
    });

    if (!insert.ok) {
      console.error("Could not save Razorpay order state", insert.status);
      return json({ error: "Payment order could not be linked to your booking. Contact support before retrying." }, 500);
    }

    return json({
      order_id: orderId,
      amount: body.amount,
      amount_rupees: amount,
      currency: body.currency ?? "INR",
      key_id: keyId,
      receipt,
    });
  } catch (error) {
    console.error("Razorpay order creation failed", error instanceof Error ? error.name : "unknown_error");
    return json({ error: "Could not create a secure payment order. Please retry." }, 500);
  }
});
