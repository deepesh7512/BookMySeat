import { adminRest, cashfreeBase, cashfreeHeaders, errorMessage, getAuthenticatedUser, json } from "../_shared/cashfree.ts";
import { processDueCashfreeSettlement, scheduleCashfreeSettlement } from "../_shared/easy_split.ts";

type Row = Record<string, unknown>;

async function rows(path: string): Promise<Row[]> {
  const response = await adminRest(path);
  const body = await response.text();
  if (!response.ok) throw new Error("Could not load payment and settlement records");
  return body ? JSON.parse(body) as Row[] : [];
}

async function patchRows(path: string, value: Row): Promise<Row[]> {
  const response = await adminRest(path, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...value, updated_at: new Date().toISOString() }) });
  const body = await response.text();
  if (!response.ok) throw new Error("Could not update settlement record");
  return body ? JSON.parse(body) as Row[] : [];
}

function inFilter(values: string[]): string {
  return `in.(${values.map((value) => encodeURIComponent(value)).join(",")})`;
}

async function requireAdmin(request: Request): Promise<void> {
  const user = await getAuthenticatedUser(request);
  const uid = String(user.id ?? "");
  if (!uid) throw new Error("Admin access required");
  const admins = await rows(`/admin_users?select=user_id&user_id=eq.${encodeURIComponent(uid)}&limit=1`);
  if (!admins.length) throw new Error("Admin access required");
}

async function dashboardData(): Promise<Row> {
  const [payments, settlements, settings, onboarding] = await Promise.all([
    rows("/app_payment_orders?select=order_id,booking_id,order_status,payment_status,amount,currency,created_at&order=created_at.desc&limit=2000"),
    rows("/app_operator_settlements?select=*&order=created_at.desc&limit=2000"),
    rows("/app_settlement_settings?select=platform_commission_percent&id=eq.true&limit=1"),
    rows("/app_operator_onboarding?select=operator_id,status,cashfree_vendor_id,cashfree_vendor_status,cashfree_schedule_option,cashfree_vendor_synced_at&limit=2000"),
  ]);
  const settlementByOrder = new Map(settlements.map((row) => [String(row.order_id), row]));
  const bookingIds = [...new Set(payments.map((row) => String(row.booking_id ?? "")).filter(Boolean))];
  const operatorIds = [...new Set([...settlements, ...onboarding].map((row) => String(row.operator_id ?? "")).filter(Boolean))];
  const onboardingByOperator = new Map(onboarding.map((row) => [String(row.operator_id), row]));
  const [bookings, operators] = await Promise.all([
    bookingIds.length ? rows(`/app_bookings?select=id,pnr,trip_id&id=${inFilter(bookingIds)}`) : Promise.resolve([]),
    operatorIds.length ? rows(`/app_operators?select=id,operator_name&id=${inFilter(operatorIds)}`) : Promise.resolve([]),
  ]);
  const bookingById = new Map(bookings.map((row) => [String(row.id), row]));
  const operatorById = new Map(operators.map((row) => [String(row.id), row]));
  const orderRows = payments.map((payment) => {
    const settlement = settlementByOrder.get(String(payment.order_id));
    const booking = bookingById.get(String(payment.booking_id ?? ""));
    const operator = settlement ? operatorById.get(String(settlement.operator_id)) : null;
    return {
      ...payment,
      pnr: booking?.pnr ?? null,
      operator_id: settlement?.operator_id ?? null,
      operator_name: operator?.operator_name ?? "Not linked",
      gross_amount: Number(settlement?.gross_amount ?? payment.amount ?? 0),
      platform_commission_percent: Number(settlement?.platform_commission_percent ?? 0),
      platform_commission_amount: Number(settlement?.platform_commission_amount ?? 0),
      operator_amount: Number(settlement?.operator_amount ?? 0),
      settlement_status: settlement?.status ?? "not_linked",
      settlement_error: settlement?.last_error ?? null,
      settlement_due_at: settlement?.settlement_due_at ?? null,
      cashfree_vendor_id: settlement?.cashfree_vendor_id ?? null,
      cashfree_settlement_id: settlement?.cashfree_settlement_id ?? null,
      settlement_utr: settlement?.settlement_utr ?? null,
      settlement_time: settlement?.settlement_time ?? null,
      split_submitted_at: settlement?.split_submitted_at ?? null,
      attempt_count: settlement?.attempt_count ?? 0,
    };
  });
  const operatorRows = onboarding.map((record) => ({
    operator_id: record.operator_id,
    operator_name: operatorById.get(String(record.operator_id))?.operator_name ?? "Operator",
    onboarding_status: record.status,
    cashfree_vendor_id: record.cashfree_vendor_id,
    cashfree_vendor_status: record.cashfree_vendor_status,
    cashfree_schedule_option: record.cashfree_schedule_option,
    cashfree_vendor_synced_at: record.cashfree_vendor_synced_at,
  }));
  return { payments: orderRows, vendors: operatorRows, platform_commission_percent: Number(settings[0]?.platform_commission_percent ?? 7) };
}

async function cashfreeJson(path: string, init: RequestInit = {}): Promise<Row> {
  const extraHeaders = (init.headers as Record<string, string> | undefined) ?? {};
  const response = await fetch(`${cashfreeBase()}${path}`, { ...init, headers: cashfreeHeaders(extraHeaders) });
  const body = await response.text();
  const parsed = body ? JSON.parse(body) as Row : {};
  if (!response.ok) throw new Error(String(parsed.message ?? parsed.message_code ?? `Cashfree request failed (${response.status})`));
  return parsed;
}

Deno.serve(async (request) => {
  const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    await requireAdmin(request);
    const input = await request.json() as Row;
    const action = String(input.action ?? "dashboard");

    if (action === "dashboard") return json(await dashboardData());

    if (action === "set_schedule") {
      const operatorId = String(input.operator_id ?? "");
      const scheduleOption = Number(input.schedule_option);
      if (!/^[0-9a-f-]{36}$/i.test(operatorId) || ![1, 8, 9].includes(scheduleOption)) return json({ error: "Choose a supported Cashfree schedule option" }, 400);
      const profiles = await rows(`/app_operator_onboarding?select=status,cashfree_vendor_id&operator_id=eq.${encodeURIComponent(operatorId)}&limit=1`);
      const profile = profiles[0];
      if (profile?.status !== "verified" || !profile.cashfree_vendor_id) return json({ error: "Verify and register this operator with Cashfree first" }, 409);
      const vendor = await cashfreeJson(`/easy-split/vendors/${encodeURIComponent(String(profile.cashfree_vendor_id))}`, { method: "PATCH", body: JSON.stringify({ schedule_option: scheduleOption }) });
      await patchRows(`/app_operator_onboarding?operator_id=eq.${encodeURIComponent(operatorId)}`, {
        cashfree_schedule_option: scheduleOption,
        cashfree_vendor_status: String(vendor.status ?? profile.cashfree_vendor_status ?? "UNKNOWN").toUpperCase(),
        cashfree_vendor_synced_at: new Date().toISOString(),
        cashfree_vendor_error: null,
      });
      return json({ status: vendor.status ?? "UPDATED", schedule_option: scheduleOption });
    }

    if (action === "retry_split") {
      const orderId = String(input.order_id ?? "");
      if (!/^BT_[a-f0-9]{32}$/.test(orderId)) return json({ error: "Invalid payment order" }, 400);
      const settlements = await rows(`/app_operator_settlements?select=*&order_id=eq.${encodeURIComponent(orderId)}&limit=1`);
      const settlement = settlements[0];
      if (!settlement || !["failed", "blocked"].includes(String(settlement.status))) return json({ error: "Only failed or blocked splits can be retried" }, 409);
      const paymentRows = await rows(`/app_payment_orders?select=payment_status&order_id=eq.${encodeURIComponent(orderId)}&limit=1`);
      if (String(paymentRows[0]?.payment_status).toUpperCase() !== "SUCCESS") return json({ error: "The payment is not verified as successful" }, 409);
      const profileRows = await rows(`/app_operator_onboarding?select=status,cashfree_vendor_id,cashfree_vendor_status&operator_id=eq.${encodeURIComponent(String(settlement.operator_id))}&limit=1`);
      const profile = profileRows[0];
      if (profile?.status !== "verified" || profile.cashfree_vendor_id !== settlement.cashfree_vendor_id || String(profile.cashfree_vendor_status ?? "").toUpperCase() !== "ACTIVE") return json({ error: "The operator's Cashfree vendor must be ACTIVE before retry" }, 409);
      const reset = await patchRows(`/app_operator_settlements?order_id=eq.${encodeURIComponent(orderId)}&status=in.(failed,blocked)`, { status: "awaiting_payment", settlement_due_at: null, last_error: null });
      if (!reset.length) return json({ error: "Settlement changed while retry was starting" }, 409);
      scheduleCashfreeSettlement(orderId);
      return json({ status: "queued", order_id: orderId, minimum_wait_seconds: 120 });
    }

    if (action === "process_due") {
      const due = await rows(`/app_operator_settlements?select=order_id&status=eq.waiting_window&settlement_due_at=lte.${encodeURIComponent(new Date().toISOString())}&order=settlement_due_at.asc&limit=25`);
      for (const row of due) await processDueCashfreeSettlement(String(row.order_id));
      return json({ processed: due.length });
    }

    if (action === "reconcile_order") {
      const orderId = String(input.order_id ?? "");
      if (!/^BT_[a-f0-9]{32}$/.test(orderId)) return json({ error: "Invalid payment order" }, 400);
      const linked = await rows(`/app_operator_settlements?select=*&order_id=eq.${encodeURIComponent(orderId)}&limit=1`);
      const settlement = linked[0];
      if (!settlement) return json({ error: "No operator settlement record exists for this order" }, 404);
      const [split, recon] = await Promise.all([
        cashfreeJson(`/easy-split/orders/${encodeURIComponent(orderId)}`),
        cashfreeJson(`/recon/vendor`, { method: "POST", body: JSON.stringify({ pagination: { limit: 100, cursor: null }, filters: { merchant_vendor_id: settlement.cashfree_vendor_id, start_date: new Date(new Date(String(settlement.created_at)).setHours(0, 0, 0, 0)).toISOString(), end_date: new Date().toISOString() } }) }),
      ]);
      const data = Array.isArray(recon.data) ? recon.data as Row[] : [];
      const vendorRecord = data.find((row) => String(row.merchant_order_id ?? "") === orderId && String(row.merchant_vendor_id ?? "") === String(settlement.cashfree_vendor_id));
      const updated = await patchRows(`/app_operator_settlements?order_id=eq.${encodeURIComponent(orderId)}`, {
        split_response: { order: split, vendor_reconciliation: vendorRecord ?? null },
        status: vendorRecord?.settled === true ? "settled" : settlement.status === "failed" || settlement.status === "blocked" ? settlement.status : "submitted",
        cashfree_settlement_id: vendorRecord?.settlement_id == null ? settlement.cashfree_settlement_id : String(vendorRecord.settlement_id),
        settlement_utr: vendorRecord?.settlement_utr == null ? settlement.settlement_utr : String(vendorRecord.settlement_utr),
        settlement_time: vendorRecord?.settlement_time == null ? settlement.settlement_time : String(vendorRecord.settlement_time),
        settled_at: vendorRecord?.settled === true ? new Date().toISOString() : settlement.settled_at,
        last_error: vendorRecord?.settled === false ? "Cashfree reconciliation reports this vendor settlement as pending" : settlement.last_error,
      });
      return json({ status: updated[0]?.status ?? settlement.status, settlement: updated[0], cashfree_order: split, vendor_reconciliation: vendorRecord ?? null });
    }

    return json({ error: "Unknown settlement action" }, 400);
  } catch (error) {
    const message = errorMessage(error);
    console.error("Cashfree admin settlement action failed", message);
    return json({ error: message }, message === "Admin access required" ? 403 : 400);
  }
});
