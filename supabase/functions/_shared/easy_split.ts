import { adminRest, cashfreeBase, cashfreeHeaders } from "./cashfree.ts";

type SettlementRow = Record<string, unknown>;

async function getRows(path: string): Promise<SettlementRow[]> {
  const response = await adminRest(path);
  const body = await response.text();
  if (!response.ok) throw new Error("Could not read operator settlement record");
  return body ? JSON.parse(body) as SettlementRow[] : [];
}

async function setSettlement(orderId: string, query: string, patch: SettlementRow): Promise<SettlementRow[]> {
  const response = await adminRest(`/app_operator_settlements?${query}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error("Could not update operator settlement state");
  return body ? JSON.parse(body) as SettlementRow[] : [];
}

async function completeDueSettlement(orderId: string, settlement: SettlementRow): Promise<void> {
  const claim = await setSettlement(orderId, `order_id=eq.${encodeURIComponent(orderId)}&status=eq.waiting_window&settlement_due_at=lte.${encodeURIComponent(new Date().toISOString())}`, {
    status: "processing",
    attempt_count: Number(settlement.attempt_count ?? 0) + 1,
  });
  if (!claim.length) return;

  try {
    const paymentsResponse = await fetch(`${cashfreeBase()}/orders/${encodeURIComponent(orderId)}/payments`, { headers: cashfreeHeaders() });
    const paymentsText = await paymentsResponse.text();
    if (!paymentsResponse.ok) throw new Error("Could not reconfirm Cashfree payment before split");
    const payments = paymentsText ? JSON.parse(paymentsText) as Record<string, unknown>[] : [];
    const success = payments.find((payment) => String(payment.payment_status ?? "").toUpperCase() === "SUCCESS");
    if (!success || Math.abs(Number(success.payment_amount) - Number(settlement.gross_amount)) >= 0.01) {
      await setSettlement(orderId, `order_id=eq.${encodeURIComponent(orderId)}&status=eq.processing`, { status: "failed", last_error: "Payment was not confirmed at settlement time" });
      return;
    }

    const onboardingRows = await getRows(`/app_operator_onboarding?select=status,cashfree_vendor_id,cashfree_vendor_status&operator_id=eq.${encodeURIComponent(String(settlement.operator_id))}&limit=1`);
    const onboarding = onboardingRows[0];
    if (onboarding?.status !== "verified" || onboarding.cashfree_vendor_id !== settlement.cashfree_vendor_id || String(onboarding.cashfree_vendor_status ?? "").toUpperCase() !== "ACTIVE") {
      await setSettlement(orderId, `order_id=eq.${encodeURIComponent(orderId)}&status=eq.processing`, { status: "blocked", last_error: "Operator Cashfree vendor is not active" });
      return;
    }

    const vendorPercent = Math.round((100 - Number(settlement.platform_commission_percent)) * 100) / 100;
    const splitResponse = await fetch(`${cashfreeBase()}/easy-split/orders/${encodeURIComponent(orderId)}/split`, {
      method: "POST",
      headers: cashfreeHeaders({ "x-idempotency-key": String(settlement.idempotency_key) }),
      body: JSON.stringify({
        split: [{ vendor_id: String(settlement.cashfree_vendor_id), percentage: vendorPercent }],
        disable_split: true,
      }),
    });
    const splitText = await splitResponse.text();
    const splitBody = splitText ? JSON.parse(splitText) as Record<string, unknown> : {};
    if (!splitResponse.ok) throw new Error(String(splitBody.message ?? splitBody.message_code ?? `Cashfree split rejected (${splitResponse.status})`));
    await setSettlement(orderId, `order_id=eq.${encodeURIComponent(orderId)}&status=eq.processing`, {
      status: "submitted",
      split_response: splitBody,
      split_submitted_at: new Date().toISOString(),
      last_error: null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cashfree split request failed";
    console.error("Cashfree Easy Split failed", orderId, message);
    await setSettlement(orderId, `order_id=eq.${encodeURIComponent(orderId)}&status=eq.processing`, { status: "failed", last_error: message.slice(0, 500) });
  }
}

async function runSettlement(orderId: string): Promise<void> {
  const path = `/app_operator_settlements?select=*&order_id=eq.${encodeURIComponent(orderId)}&limit=1`;
  const rows = await getRows(path);
  const settlement = rows[0];
  if (!settlement || settlement.status !== "awaiting_payment") return;
  const dueAt = new Date(Date.now() + 120_000).toISOString();
  const marked = await setSettlement(orderId, `order_id=eq.${encodeURIComponent(orderId)}&status=eq.awaiting_payment`, {
    status: "waiting_window",
    settlement_due_at: dueAt,
  });
  if (!marked.length) return;

  // Cashfree requires a two-minute wait after successful capture before splitting.
  await new Promise((resolve) => setTimeout(resolve, 120_000));
  await processDueCashfreeSettlement(orderId);
}

export async function processDueCashfreeSettlement(orderId: string): Promise<void> {
  const path = `/app_operator_settlements?select=*&order_id=eq.${encodeURIComponent(orderId)}&status=eq.waiting_window&limit=1`;
  const rows = await getRows(path);
  const settlement = rows[0];
  if (!settlement || !settlement.settlement_due_at || new Date(String(settlement.settlement_due_at)).getTime() > Date.now()) return;
  await completeDueSettlement(orderId, settlement);
}

export function scheduleCashfreeSettlement(orderId: string): void {
  const task = runSettlement(orderId).catch((error) => console.error("Settlement worker failed", orderId, error));
  const runtime = globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil: (promise: Promise<unknown>) => void } };
  if (runtime.EdgeRuntime?.waitUntil) runtime.EdgeRuntime.waitUntil(task);
  else console.error("Cashfree settlement background runtime unavailable", orderId);
}
