import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "ss_admin";
export const SESSION_DAYS = 7;

function key(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(secret: string, fingerprint: string): Promise<string> {
  return new SignJWT({ fp: fingerprint })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key(secret));
}

export async function verifySession(secret: string, token: string | undefined): Promise<{ fp: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    if (payload.sub !== "admin" || typeof payload.fp !== "string") return null;
    return { fp: payload.fp };
  } catch {
    return null;
  }
}
