// Platform values are read at use time. See the Webdev service/authentication skills.
// Les formulaires de secrets peuvent stocker le PEM sur une seule ligne ;
// createPrivateKey exige des sauts de ligne tous les 64 caractères.
function normalizePemPrivateKey(value: string): string {
  // Retire les espaces internes éventuels des marqueurs et le corps entier,
  // puis reconstruit un PEM multiligne standard.
  const compact = value.replace(/\s+/g, "");
  const match = compact.match(/-----BEGINPRIVATEKEY-----([A-Za-z0-9+/=]+)-----ENDPRIVATEKEY-----/);
  if (!match) return value;
  const body = match[1];
  const wrapped = body.match(/.{1,64}/g)?.join("\n") ?? body;
  return `-----BEGIN PRIVATE KEY-----\n${wrapped}\n-----END PRIVATE KEY-----`;
}

export const ENV = {
  get appId() { return process.env.MANUS_PROJECT_ID ?? ""; },
  get cookieSecret() { return process.env.MANUS_JWT_SECRET ?? ""; },
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get oAuthServerUrl() { return process.env.MANUS_OAUTH_API_URL ?? ""; },
  get adminEmail() { return (process.env.MANSAMOD_ADMIN_EMAIL ?? "").trim().toLowerCase(); },
  get adminPassword() { return process.env.MANSAMOD_ADMIN_PASSWORD ?? ""; },
  // Preserve the legacy hint when supplied; otherwise roles remain application data.
  get ownerOpenId() { return process.env.OWNER_OPEN_ID ?? ""; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
  get forgeApiUrl() { return process.env.MANUS_API_URL ?? ""; },
  get forgeApiKey() { return process.env.MANUS_API_KEY ?? ""; },
  // Canal interne Afhub (lecture seule, côté serveur uniquement). La clé
  // privée ne quitte jamais ce serveur et n'est jamais exposée au navigateur.
  get afhubInternalBaseUrl() { return (process.env.AFHUB_INTERNAL_BASE_URL ?? "").trim().replace(/\/+$/, ""); },
  get afhubInternalKeyId() { return (process.env.AFHUB_INTERNAL_KEY_ID ?? "").trim(); },
  get afhubInternalPrivateKey() { return normalizePemPrivateKey(process.env.AFHUB_INTERNAL_PRIVATE_KEY ?? ""); },
  get afhubInternalOperatorId() { return (process.env.AFHUB_INTERNAL_OPERATOR_ID ?? "").trim(); },
  // Phase A: authentication mode. "legacy" keeps the single env-configured
  // administrator as a temporary rollback net; "individual" authenticates
  // per-account against the database. The global session generation stored
  // in the database (server/authState.ts) is incremented at startup whenever
  // this desired mode differs from the stored one, so tokens from a previous
  // mode can never become valid again.
  get authMode(): "legacy" | "individual" {
    return (process.env.AUTH_MODE ?? "").trim().toLowerCase() === "individual" ? "individual" : "legacy";
  },
  // Phase A: explicit allow-list of trusted origins (full origins:
  // scheme + host + port) for CSRF origin checks on authenticated mutations.
  // Comma-separated. Empty means no origin is trusted (fail closed).
  get trustedOrigins(): string[] {
    return (process.env.MANSA_TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
  },
  // Phase A (temporary transition only): when true, Mansa server calls to
  // Afhub may fall back to the generic operator configured above for accounts
  // without an individual afhubOperatorId. Each fallback use is logged.
  // Intended to be switched off by a separate decision once every active
  // administrator is linked to an individual Afhub operator.
  get afhubGenericOperatorFallback(): boolean {
    return (process.env.AFHUB_GENERIC_OPERATOR_FALLBACK ?? "").trim() === "true";
  },
};
