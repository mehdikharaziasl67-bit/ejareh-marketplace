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
