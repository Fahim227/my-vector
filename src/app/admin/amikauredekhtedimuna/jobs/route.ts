import { API_BASE } from "@/lib/api/client";

const PARAMS = [
  "status",
  "type",
  "created_after",
  "created_before",
  "limit",
  "cursor",
];

function problem(status: number, code: string, title: string) {
  return Response.json(
    { status, code, title },
    {
      status,
      headers: {
        "content-type": "application/problem+json",
        "cache-control": "no-store",
      },
    },
  );
}

/**
 * Lists every job with the ADMIN_API_KEY of this server, so the key never
 * reaches the browser. There is no login here: while the variable is set, anyone
 * who knows this URL can read the list.
 */
export async function GET(request: Request): Promise<Response> {
  const key = process.env.ADMIN_API_KEY?.trim();
  if (!key) return problem(404, "admin_key_missing", "Admin key not set");

  const query = new URLSearchParams();
  for (const [name, value] of new URL(request.url).searchParams) {
    if (PARAMS.includes(name)) query.append(name, value);
  }
  try {
    const upstream = await fetch(`${API_BASE}/v1/admin/jobs?${query}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const headers = new Headers({ "cache-control": "no-store" });
    for (const name of ["content-type", "retry-after", "x-request-id"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers,
    });
  } catch {
    return problem(503, "service_unavailable", "Service unavailable");
  }
}
