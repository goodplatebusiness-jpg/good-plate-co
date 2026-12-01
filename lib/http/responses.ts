import { NextResponse } from "next/server.js";

export const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
};

export function jsonOk<T>(
  data: T,
  status: number = 200,
  headers?: HeadersInit
): NextResponse {
  return NextResponse.json(data, { status, headers });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
  headers?: HeadersInit
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    { status, headers }
  );
}

export const DEFAULT_MAX_JSON_BODY_BYTES = 64 * 1024;

export async function parseJsonBody(
  request: Request,
  maxBytes: number = DEFAULT_MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      return {
        ok: false,
        response: jsonError(
          413,
          "PAYLOAD_TOO_LARGE",
          `Request body exceeds the maximum allowed size of ${maxBytes} bytes.`,
          undefined,
          NO_STORE_HEADERS
        ),
      };
    }
  }

  try {
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
      return {
        ok: false,
        response: jsonError(
          413,
          "PAYLOAD_TOO_LARGE",
          `Request body exceeds the maximum allowed size of ${maxBytes} bytes.`,
          undefined,
          NO_STORE_HEADERS
        ),
      };
    }

    const data: unknown = JSON.parse(rawText);
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      return {
        ok: false,
        response: jsonError(
          400,
          "INVALID_BODY",
          "Request body must be a JSON object.",
          undefined,
          NO_STORE_HEADERS
        ),
      };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: jsonError(
        400,
        "INVALID_JSON",
        "Request body must contain valid JSON.",
        undefined,
        NO_STORE_HEADERS
      ),
    };
  }
}

const IP_CHAR_REGEX = /^[0-9a-fA-F:.]+$/;

function isPlausibleIp(value: string): boolean {
  if (value.length === 0 || value.length > 45) {
    return false;
  }
  if (!IP_CHAR_REGEX.test(value)) {
    return false;
  }
  return value.includes(".") || value.includes(":");
}

export function extractClientIp(request: Request): string {
  if (process.env.TRUST_PROXY !== "true") {
    return "local";
  }

  const parsedHops = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? "1", 10);
  const trustedProxyHops =
    Number.isFinite(parsedHops) && parsedHops >= 1 ? parsedHops : 1;

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const parts = forwardedFor
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (parts.length > 0) {
      const targetIndex = Math.max(0, parts.length - trustedProxyHops);
      const candidate = parts[targetIndex] ?? "";
      if (isPlausibleIp(candidate)) {
        return candidate;
      }
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isPlausibleIp(realIp)) {
    return realIp;
  }

  return "local";
}

function parseAllowedOriginHosts(rawValue: string | undefined): Set<string> {
  const hosts = new Set<string>();
  if (!rawValue) return hosts;

  for (const entry of rawValue.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    try {
      const normalized =
        trimmed.startsWith("http://") || trimmed.startsWith("https://")
          ? new URL(trimmed).host.toLowerCase()
          : trimmed.toLowerCase();
      if (normalized) {
        hosts.add(normalized);
      }
    } catch {
      // Ignore malformed configured origin entries
    }
  }
  return hosts;
}

export function isAllowedOrigin(request: {
  headers: Headers;
  nextUrl?: { host: string };
}): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowedHosts = parseAllowedOriginHosts(process.env.ALLOWED_ORIGINS);
  if (allowedHosts.has(originHost)) {
    return true;
  }

  const forwardedHost =
    process.env.TRUST_PROXY === "true"
      ? request.headers.get("x-forwarded-host")?.trim()
      : undefined;
  const requestHostHeader =
    (forwardedHost && forwardedHost.length > 0 ? forwardedHost : null) ??
    request.headers.get("host") ??
    request.nextUrl?.host;
  const expectedHost = requestHostHeader?.split(",")[0]?.trim().toLowerCase();
  if (!expectedHost) {
    return false;
  }

  return originHost === expectedHost;
}
