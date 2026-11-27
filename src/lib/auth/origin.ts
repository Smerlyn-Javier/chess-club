export function hasTrustedOrigin(request: Request, allowMissing = false) {
  const origin = request.headers.get("origin");
  if (!origin) return allowMissing;
  const configured = process.env.APP_ORIGIN;
  try {
    return origin === new URL(configured || request.url).origin;
  } catch {
    return false;
  }
}
