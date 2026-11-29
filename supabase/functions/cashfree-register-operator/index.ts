import { adminRest, cashfreeBase, cashfreeHeaders, errorMessage, getAuthenticatedUser, json } from "../_shared/cashfree.ts";
import { scheduleCashfreeSettlement } from "../_shared/easy_split.ts";

async function rows(path: string): Promise<Record<string, unknown>[]> {
  const response = await adminRest(path);
  const body = await response.text();
  if (!response.ok) throw new Error("Could not load operator onboarding details");
  return body ? JSON.parse(body) as Record<string, unknown>[] : [];
}

function cashfreeError(body: string, fallback: string): string {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const message = String(parsed.message ?? "").trim();
    return message || body || fallback;
  } catch {
    return body || fallback;
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const user = await getAuthenticatedUser(request);
    const uid = String(user.id ?? "");
    const admins = await rows(`/admin_users?select=user_id&user_id=eq.${encodeURIComponent(uid)}&limit=1`);
    if (!admins.length) return json({ error: "Admin access required" }, 403);
    const input = await request.json() as Record<string, unknown>;
    const operatorId = String(input.operator_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(operatorId)) return json({ error: "Valid operator_id is required" }, 400);

    const onboardingRows = await rows(`/app_operator_onboarding?select=details,status,cashfree_vendor_id&operator_id=eq.${encodeURIComponent(operatorId)}&limit=1`);
    const record = onboardingRows[0];
    if (!record || record.status !== "verified") return json({ error: "Operator onboarding must be verified before Cashfree registration" }, 409);
    const details = (record.details ?? {}) as Record<string, unknown>;
    const operatorRows = await rows(`/app_operators?select=operator_name,phone,email&id=eq.${encodeURIComponent(operatorId)}&limit=1`);
    const operator = operatorRows[0];
    if (!operator) return json({ error: "Operator not found" }, 404);

    const vendorId = String(record.cashfree_vendor_id || `BT_${operatorId.replaceAll("-", "")}`);
    let vendor: Record<string, unknown>;
    if (record.cashfree_vendor_id) {
      const response = await fetch(`${cashfreeBase()}/easy-split/vendors/${encodeURIComponent(vendorId)}`, { headers: cashfreeHeaders() });
      const body = await response.text();
      if (!response.ok) throw new Error(body || "Could not refresh Cashfree vendor status");
      vendor = body ? JSON.parse(body) as Record<string, unknown> : {};
      const existingSchedule = typeof vendor.schedule_option === "object" && vendor.schedule_option !== null
        ? Number((vendor.schedule_option as Record<string, unknown>).schedule_id ?? 0)
        : Number(vendor.schedule_option ?? 0);
      if (!existingSchedule) {
        const scheduled = await fetch(`${cashfreeBase()}/easy-split/vendors/${encodeURIComponent(vendorId)}`, {
          method: "PATCH",
          headers: cashfreeHeaders(),
          body: JSON.stringify({ schedule_option: 1 }),
        });
        const scheduleBody = await scheduled.text();
        if (!scheduled.ok) throw new Error(scheduleBody || "Could not set the default T+1 settlement schedule");
        vendor = scheduleBody ? JSON.parse(scheduleBody) as Record<string, unknown> : vendor;
      }
    } else {
      const ownerName = String(details.owner_name ?? operator.operator_name ?? "").trim();
      const email = String(details.owner_email ?? details.operations_contact_email ?? operator.email ?? "").trim().toLowerCase();
      const phone = String(details.owner_phone ?? details.operations_contact_phone ?? operator.phone ?? "").replace(/\D/g, "").slice(-10);
      const accountNumber = String(details.account_number ?? "").replace(/\s/g, "");
      const ifsc = String(details.ifsc ?? "").trim().toUpperCase();
      const businessPan = String(details.business_pan ?? "").trim().toUpperCase();
      if (!ownerName || !email || !/^[6-9]\d{9}$/.test(phone) || !accountNumber || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) || !/^[A-Z]{5}\d{4}[A-Z]$/.test(businessPan)) {
        return json({ error: "Verified onboarding must include owner name, email, mobile, bank account, IFSC and business PAN" }, 409);
      }
      const cleanName = ownerName.replace(/[^A-Za-z0-9 .\-/&]/g, " ").replace(/\s+/g, " ").trim();
      // Cashfree expects an industry category here, separate from the legal
      // constitution captured in onboarding. Keep legacy operators compatible.
      const cashfreeBusinessCategory = String(details.cashfree_business_category ?? "Travel and Hospitality").trim();
      const kyc: Record<string, unknown> = { account_type: "BUSINESS", business_type: cashfreeBusinessCategory, pan: businessPan };
      if (details.gstin) kyc.gst = String(details.gstin).trim().toUpperCase();
      if (details.registration_id) kyc.cin = String(details.registration_id).trim().toUpperCase();
      const response = await fetch(`${cashfreeBase()}/easy-split/vendors`, {
        method: "POST",
        headers: cashfreeHeaders({ "x-idempotency-key": operatorId }),
        body: JSON.stringify({
          vendor_id: vendorId,
          status: "ACTIVE",
          name: cleanName,
          email,
          phone,
          verify_account: true,
          dashboard_access: false,
          schedule_option: 1,
          bank: { account_number: accountNumber, account_holder: String(details.account_holder ?? ownerName).trim(), ifsc },
          kyc_details: kyc,
        }),
      });
      const body = await response.text();
      if (!response.ok && response.status === 409) {
        const existing = await fetch(`${cashfreeBase()}/easy-split/vendors/${encodeURIComponent(vendorId)}`, { headers: cashfreeHeaders() });
        const existingBody = await existing.text();
        if (!existing.ok) throw new Error(body || "Cashfree rejected operator vendor registration");
        vendor = existingBody ? JSON.parse(existingBody) as Record<string, unknown> : {};
      } else {
        if (!response.ok) throw new Error(cashfreeError(body, "Cashfree rejected operator vendor registration"));
        vendor = body ? JSON.parse(body) as Record<string, unknown> : {};
      }
    }

    const vendorStatus = String(vendor.status ?? "UNKNOWN").toUpperCase();
    const scheduleOption = typeof vendor.schedule_option === "object" && vendor.schedule_option !== null
      ? Number((vendor.schedule_option as Record<string, unknown>).schedule_id ?? 1)
      : Number(vendor.schedule_option ?? 1);
    const update = await adminRest(`/app_operator_onboarding?operator_id=eq.${encodeURIComponent(operatorId)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        cashfree_vendor_id: vendorId,
        cashfree_vendor_status: vendorStatus,
        cashfree_schedule_option: Number.isFinite(scheduleOption) ? scheduleOption : 1,
        cashfree_vendor_synced_at: new Date().toISOString(),
        cashfree_vendor_error: null,
      }),
    });
    if (!update.ok) throw new Error("Cashfree vendor registered but local status could not be saved");
    let releasedSettlements = 0;
    let moreHeldSettlements = false;
    if (vendorStatus === "ACTIVE") {
      const held = await rows(`/app_operator_settlements?select=order_id&operator_id=eq.${encodeURIComponent(operatorId)}&status=eq.blocked&order=created_at.asc&limit=500`);
      moreHeldSettlements = held.length === 500;
      const orderIds = held.map((settlement) => String(settlement.order_id ?? "")).filter((orderId) => /^BT_[a-f0-9]{32}$/.test(orderId));
      if (orderIds.length) {
        const released = await adminRest(`/app_operator_settlements?operator_id=eq.${encodeURIComponent(operatorId)}&status=eq.blocked&order_id=in.(${orderIds.map(encodeURIComponent).join(",")})`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ status: "awaiting_payment", cashfree_vendor_id: vendorId, settlement_due_at: null, last_error: null, updated_at: new Date().toISOString() }),
        });
        const rowsText = await released.text();
        if (!released.ok) throw new Error(rowsText || "Could not release operator's held settlements");
        const releasedRows = rowsText ? JSON.parse(rowsText) as Record<string, unknown>[] : [];
        releasedSettlements = releasedRows.length;
        releasedRows.forEach((settlement) => scheduleCashfreeSettlement(String(settlement.order_id)));
      }
    }
    return json({ operator_id: operatorId, vendor_id: vendorId, status: vendorStatus, released_settlements: releasedSettlements, more_held_settlements: moreHeldSettlements, default_schedule: "T+1" });
  } catch (error) {
    console.error("Cashfree operator registration failed", errorMessage(error));
    return json({ error: errorMessage(error) }, 400);
  }
});
