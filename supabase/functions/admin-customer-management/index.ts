import { adminRest, errorMessage, getAuthenticatedUser, json } from "../_shared/cashfree.ts";

type Row = Record<string, unknown>;

async function rows(path: string): Promise<Row[]> {
  const response = await adminRest(path);
  const body = await response.text();
  if (!response.ok) throw new Error("Could not verify customer management permissions");
  return body ? JSON.parse(body) as Row[] : [];
}

function authHeaders(serviceKey: string): HeadersInit {
  return { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
}

async function authAdmin(path: string, init: RequestInit = {}): Promise<{ response: Response; data: Row }> {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) throw new Error("Customer onboarding is not configured on the server");
  const headers = new Headers(authHeaders(serviceKey));
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(`${url}/auth/v1${path}`, { ...init, headers });
  const raw = await response.text();
  let data: Row = {};
  try { data = raw ? JSON.parse(raw) as Row : {}; } catch { data = { message: raw }; }
  return { response, data };
}

function authError(data: Row, fallback: string): string {
  return String(data.msg ?? data.message ?? data.error_description ?? data.error ?? fallback).slice(0, 240);
}

function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalizeMobile(value: unknown): string {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return digits;
}

async function ensureCustomerEmailAvailable(email: string): Promise<void> {
  const encoded = encodeURIComponent(email);
  const [operators, crew] = await Promise.all([
    rows(`/app_operators?select=id&email=ilike.${encoded}&limit=1`),
    rows(`/app_crew?select=id&email=ilike.${encoded}&limit=1`),
  ]);
  if (operators.length || crew.length) throw new Error("This email belongs to an operator or crew account");
}

async function ensureCustomer(userId: string, user: Row): Promise<void> {
  if (!validUuid(userId)) throw new Error("A valid customer account is required");
  if ((await rows(`/admin_users?select=user_id&user_id=eq.${encodeURIComponent(userId)}&limit=1`)).length) {
    throw new Error("Admin accounts cannot be managed as customers");
  }
  const email = String(user.email ?? "").trim().toLowerCase();
  if (email) await ensureCustomerEmailAvailable(email);
}

async function readUser(userId: string): Promise<Row> {
  if (!validUuid(userId)) throw new Error("A valid customer account is required");
  const { response, data } = await authAdmin(`/admin/users/${encodeURIComponent(userId)}`);
  if (!response.ok) throw new Error(authError(data, "Could not load customer profile"));
  const user = (data.user ?? data) as Row;
  await ensureCustomer(userId, user);
  return user;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const admin = await getAuthenticatedUser(request);
    const adminId = String(admin.id ?? "");
    if (!validUuid(adminId) || !(await rows(`/admin_users?select=user_id&user_id=eq.${encodeURIComponent(adminId)}&limit=1`)).length) {
      return json({ error: "Admin access required" }, 403);
    }

    const input = await request.json() as Row;
    const action = String(input.action ?? "");

    if (action === "invite") {
      const fullName = String(input.full_name ?? "").replace(/\s+/g, " ").trim();
      const email = String(input.email ?? "").trim().toLowerCase();
      const mobile = normalizeMobile(input.mobile);
      if (fullName.length < 2 || fullName.length > 100) return json({ error: "Enter a customer name between 2 and 100 characters" }, 400);
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
      if (mobile && !/^[6-9]\d{9}$/.test(mobile)) return json({ error: "Enter a valid 10-digit Indian mobile number" }, 400);
      await ensureCustomerEmailAvailable(email);
      const { response, data } = await authAdmin("/invite", {
        method: "POST",
        body: JSON.stringify({ email, data: { full_name: fullName, mobile } }),
      });
      if (!response.ok) throw new Error(authError(data, "Could not send the customer invitation"));
      const invited = (data.user ?? data) as Row;
      return json({ customer_user_id: invited.id, email: invited.email, invited: true });
    }

    const userId = String(input.customer_user_id ?? "");
    const user = await readUser(userId);
    const email = String(user.email ?? "").trim().toLowerCase();

    if (action === "get") {
      const metadata = (user.user_metadata ?? {}) as Row;
      return json({
        customer_user_id: user.id,
        email: user.email,
        full_name: metadata.full_name ?? "",
        mobile: metadata.mobile ?? metadata.phone ?? "",
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at,
        email_confirmed_at: user.email_confirmed_at,
        banned_until: user.banned_until,
      });
    }

    if (action === "update_profile") {
      const fullName = String(input.full_name ?? "").replace(/\s+/g, " ").trim();
      const mobile = normalizeMobile(input.mobile);
      if (fullName.length < 2 || fullName.length > 100) return json({ error: "Enter a customer name between 2 and 100 characters" }, 400);
      if (mobile && !/^[6-9]\d{9}$/.test(mobile)) return json({ error: "Enter a valid 10-digit Indian mobile number" }, 400);
      const metadata = { ...((user.user_metadata ?? {}) as Row), full_name: fullName, mobile };
      const { response, data } = await authAdmin(`/admin/users/${encodeURIComponent(userId)}`, { method: "PUT", body: JSON.stringify({ user_metadata: metadata }) });
      if (!response.ok) throw new Error(authError(data, "Could not update customer profile"));
      return json({ customer_user_id: userId, email, full_name: fullName, mobile, updated: true });
    }

    if (action === "set_access") {
      const disabled = Boolean(input.disabled);
      const { response, data } = await authAdmin(`/admin/users/${encodeURIComponent(userId)}`, {
        method: "PUT",
        body: JSON.stringify({ ban_duration: disabled ? "876000h" : "none" }),
      });
      if (!response.ok) throw new Error(authError(data, "Could not update customer account access"));
      return json({ customer_user_id: userId, disabled, updated: true });
    }

    if (action === "password_reset") {
      if (!email) throw new Error("This customer does not have an email address for password reset");
      const url = Deno.env.get("SUPABASE_URL");
      const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
      if (!url || !publishableKey) throw new Error("Password reset email is not configured on the server");
      const response = await fetch(`${url}/auth/v1/recover`, {
        method: "POST",
        headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) {
        const raw = await response.text();
        let data: Row = {};
        try { data = raw ? JSON.parse(raw) as Row : {}; } catch { data = { message: raw }; }
        throw new Error(authError(data, "Could not request a password reset email"));
      }
      return json({ customer_user_id: userId, reset_requested: true });
    }

    return json({ error: "Unknown customer management action" }, 400);
  } catch (error) {
    console.error("Admin customer management failed", errorMessage(error));
    return json({ error: errorMessage(error) }, 400);
  }
});
