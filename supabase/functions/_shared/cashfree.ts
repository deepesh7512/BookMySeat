export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function cashfreeBase(): string {
  const environment = (Deno.env.get("CASHFREE_ENVIRONMENT") ?? "").toUpperCase();
  if (environment === "SANDBOX" || environment === "TEST") return "https://sandbox.cashfree.com/pg";
  if (environment === "PRODUCTION" || environment === "PROD") return "https://api.cashfree.com/pg";
  throw new Error("CASHFREE_ENVIRONMENT must be SANDBOX or PRODUCTION");
}

export function cashfreeHeaders(extra: Record<string, string> = {}): HeadersInit {
  const clientId = Deno.env.get("CASHFREE_CLIENT_ID");
  const clientSecret = Deno.env.get("CASHFREE_CLIENT_SECRET");
  if (!clientId || !clientSecret) throw new Error("Cashfree API credentials are not configured on the server");
  return {
    "x-client-id": clientId,
    "x-client-secret": clientSecret,
    "x-api-version": "2026-01-01",
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };
}

export async function getAuthenticatedUser(request: Request): Promise<Record<string, unknown>> {
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.toLowerCase().startsWith("bearer ")) throw new Error("Sign in to continue");
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) throw new Error("Supabase authentication is not configured");
  const response = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: key, Authorization: authorization },
  });
  if (!response.ok) throw new Error("Your session expired. Please sign in again.");
  return await response.json();
}

export async function adminRest(path: string, init: RequestInit = {}): Promise<Response> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase server access is not configured");
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  return await fetch(`${url}/rest/v1${path}`, { ...init, headers });
}

export async function adminRpc(name: string, body: unknown): Promise<unknown> {
  const response = await adminRest(`/rpc/${name}`, { method: "POST", body: JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) throw new Error(text || `Database operation failed (${response.status})`);
  return text ? JSON.parse(text) : null;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Payment request failed";
}
