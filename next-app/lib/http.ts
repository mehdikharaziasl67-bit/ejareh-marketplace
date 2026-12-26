/** Small JSON helpers for Next route handlers (parity with Express res.json). */

export function jsonError(
  status: number,
  error: string,
  extra?: Record<string, unknown>
): Response {
  return Response.json({ error, ...(extra ?? {}) }, { status });
}

/** Parses a JSON body; invalid/missing JSON yields undefined (zod then 400s). */
export async function parseJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/**
 * Next-native port of src/lib/publicUrl.ts (Express req -> fetch Request):
 * APP_URL env wins, otherwise derive from forwarded proto/host headers.
 */
export function getPublicBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    new URL(req.url).protocol.replace(/:$/, '') ||
    'http';
  const host =
    req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    req.headers.get('host') ||
    'localhost:3000';
  return `${proto}://${host}`.replace(/\/+$/, '');
}
