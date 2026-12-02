export function pagePolicy(apiOrigin) {
  const connect = apiOrigin ? "'self' " + new URL(apiOrigin).origin : "'self'";
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src " + connect,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'"
  ].join("; ");
}
