// Platform values are read at use time. See the Webdev service/authentication skills.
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
  get afhubInternalPrivateKey() { return process.env.AFHUB_INTERNAL_PRIVATE_KEY ?? ""; },
  get afhubInternalOperatorId() { return (process.env.AFHUB_INTERNAL_OPERATOR_ID ?? "").trim(); },
};
