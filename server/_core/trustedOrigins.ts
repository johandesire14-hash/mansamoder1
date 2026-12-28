import type { NextFunction, Request, Response } from "express";
import { ENV } from "./env";

// Phase A CSRF / origin control.
// - Only the explicit MANSA_TRUSTED_ORIGINS allow-list (full origins:
//   scheme + host + port) is trusted. Host / X-Forwarded-Host headers are
//   never trusted to build the expected origin.
// - Authenticated mutations (non-GET/HEAD/OPTIONS requests carrying the
//   session cookie or a Bearer session) must present an Origin header that
//   exactly matches the allow-list, or a Referer whose origin does. A missing
//   or refused origin is rejected with 403 (fail closed).
// - Sec-Fetch-Site: cross-site on an authenticated mutation is rejected even
//   before the allow-list check (defense in depth).
// - Unauthenticated traffic (no session cookie, no Bearer token) is left to
//   the login rate limit: there is no ambient authority to abuse. Login itself
//   is a mutation WITHOUT credentials yet; CSRF against login only logs the
//   victim into the attacker's account, which the rate limit and the generic
//   error message already mitigate — but any request that DOES carry a valid
//   session cookie is fully checked.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function headerValue(req: Request, name: string): string {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function originOf(value: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function trustedOriginSet(): Set<string> {
  const set = new Set<string>();
  for (const entry of ENV.trustedOrigins) {
    const normalized = originOf(entry.trim());
    if (normalized) set.add(normalized);
  }
  return set;
}

function carriesSession(req: Request): boolean {
  const cookie = headerValue(req, "cookie");
  if (cookie && /(?:^|;\s*)webdev_app_session=/.test(cookie)) return true;
  const authorization = headerValue(req, "authorization");
  return /^Bearer\s+\S+/i.test(authorization);
}

export function isTrustedOriginRequest(req: Request): boolean {
  const fetchSite = headerValue(req, "sec-fetch-site").trim().toLowerCase();
  if (fetchSite === "cross-site") return false;

  const allowed = trustedOriginSet();
  if (allowed.size === 0) return false;

  const origin = originOf(headerValue(req, "origin").trim());
  if (origin) return allowed.has(origin);

  // Some same-origin clients omit Origin on POST; fall back to Referer origin.
  const referer = originOf(headerValue(req, "referer").trim());
  if (referer) return allowed.has(referer);

  return false;
}

export function trustedOriginsMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }
  if (!carriesSession(req)) {
    next();
    return;
  }
  if (!isTrustedOriginRequest(req)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  next();
}
