import type { inferRouterOutputs } from "@trpc/server";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import {
  AFHUB_ORIGIN,
  AFHUB_TABLES,
  type AfhubRow,
  type AfhubSnapshot,
} from "../shared/afhub";
import { readAfhubSnapshot } from "./afhub";
import { createContext, type TrpcContext } from "./_core/context";
import { appRouter } from "./routers";

// All credentials below are inert fixtures, never deployed credentials.
const PUBLIC_KEY = "sb_publishable_afhub_unit_test_only";
const EXPECTED_ORIGIN = "https://frbxlfqaovyrflqzpqsg.supabase.co";
const TABLES = [
  "offers",
  "communities",
  "profiles",
  "payments",
  "private_messages",
] as const;
const ROW_FIELDS = [
  "id",
  "name",
  "description",
  "status",
  "createdAt",
  "updatedAt",
  "companyId",
  "companyName",
  "amount",
  "currency",
  "pricingType",
  "billingCycle",
  "reference",
].sort();

function jsonResponse(payload: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
}

function transport(
  responder: (url: URL, init: RequestInit | undefined) => Response | Promise<Response>,
) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    return responder(url, init);
  });
}

function fixtureJwt(role: string): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  // A Supabase-shaped fixture, NOT a signed Mansa session.
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    iss: `${EXPECTED_ORIGIN}/auth/v1`,
    aud: "authenticated",
    sub: "afhub-client-fixture",
    role,
    exp: 4102444800,
  })}.${Buffer.from("invalid-unit-test-signature").toString("base64url")}`;
}

function operator(role: "user" | "admin"): NonNullable<TrpcContext["user"]> {
  const date = new Date("2026-01-01T00:00:00.000Z");
  return {
    id: 17,
    openId: "mansa-operator-fixture",
    name: "Opérateur de test",
    email: "operator@example.test",
    emailNormalized: "operator@example.test",
    passwordHash: null,
    status: "active",
    afhubOperatorId: null,
    afhubOperatorLinkedAt: null,
    afhubOperatorLinkedBy: null,
    sessionVersion: 1,
    lastSeenAt: null,
    failedLoginCount: 0,
    lockedUntil: null,
    passwordUpdatedAt: null,
    loginMethod: "email",
    role,
    createdAt: date,
    updatedAt: date,
    lastSignedIn: date,
  };
}

function context(
  user: TrpcContext["user"],
  headers: TrpcContext["req"]["headers"] = {},
): TrpcContext {
  // Caller tests inject an already-resolved server context, never a forged cookie
  // or a session minted by sdk.signSession/createSessionToken.
  return {
    user,
    req: { protocol: "https", path: "/api/trpc/afhub.snapshot", headers } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

function expectUnavailable(snapshot: AfhubSnapshot) {
  for (const table of TABLES) {
    expect(snapshot.resources[table]).toMatchObject({
      table,
      state: "unavailable",
      rows: [],
      visibleCount: null,
      truncated: false,
    });
    expect(snapshot.resources[table].message).toEqual(expect.any(String));
    expect(snapshot.resources[table].message.length).toBeGreaterThan(0);
  }
}

beforeEach(() => {
  // Fail closed even if a regression accidentally ignores an injected fetcher.
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected HTTP in unit test")),
  );
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
  // No database URL or usable session secret is available to these tests.
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("MANUS_JWT_SECRET", "afhub-test-only-not-a-runtime-secret");
  vi.stubEnv("MANUS_PROJECT_ID", "afhub-unit-test-project");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("readAfhubSnapshot — closed, read-only HTTP contract", () => {
  it("uses exactly five GETs, the fixed origin and bounded queries; ignores extra client options", async () => {
    const fetcher = transport(() => jsonResponse([]));
    const hostileOptions = {
      publicKey: PUBLIC_KEY,
      fetcher,
      origin: "https://attacker.example.test",
      url: "https://attacker.example.test/rest/v1/user_roles",
      tables: ["user_roles", "auth/users"],
      method: "DELETE",
      headers: { Authorization: "Bearer client-token", apikey: "client-key", "x-client": "injected" },
      body: "client-controlled-body",
      limit: 999999,
    };

    const snapshot = await readAfhubSnapshot(hostileOptions);

    expect(AFHUB_ORIGIN).toBe(EXPECTED_ORIGIN);
    expect(AFHUB_TABLES).toEqual(TABLES);
    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(fetcher.mock.calls.map(([input]) => new URL(String(input)).pathname).sort())
      .toEqual(TABLES.map(table => `/rest/v1/${table}`).sort());
    for (const [input, init] of fetcher.mock.calls) {
      const url = new URL(String(input));
      expect(url.origin).toBe(EXPECTED_ORIGIN);
      expect(url.username).toBe("");
      expect(url.password).toBe("");
      expect(url.hash).toBe("");
      expect(url.searchParams.get("limit")).toBe("200");
      expect(url.searchParams.has("select")).toBe(true);
      expect([...url.searchParams.keys()].sort()).toEqual(["limit", "select"]);
      expect(init).toMatchObject({ method: "GET", cache: "no-store", redirect: "error" });
      expect(init?.body).toBeUndefined();
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      const headers = new Headers(init?.headers);
      expect(Object.fromEntries(headers.entries())).toEqual({
        apikey: PUBLIC_KEY,
        authorization: `Bearer ${PUBLIC_KEY}`,
        prefer: "count=exact",
      });
      expect(String(input)).not.toContain(PUBLIC_KEY);
    }
    expect(JSON.stringify(snapshot)).not.toContain(PUBLIC_KEY);
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
  });

  it("returns only the shared snapshot shape with an ISO consultation date", async () => {
    const before = Date.now();
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{ id: "row-1" }])),
    });
    expectTypeOf(snapshot).toEqualTypeOf<AfhubSnapshot>();
    expectTypeOf<Awaited<ReturnType<typeof readAfhubSnapshot>>>().toEqualTypeOf<AfhubSnapshot>();
    expectTypeOf<inferRouterOutputs<typeof appRouter>["afhub"]["snapshot"]>()
      .toEqualTypeOf<AfhubSnapshot>();
    expect(Object.keys(snapshot).sort()).toEqual(["checkedAt", "mode", "resources", "source"]);
    expect(snapshot.source).toBe(EXPECTED_ORIGIN);
    expect(snapshot.mode).toBe("read_only_public");
    expect(new Date(snapshot.checkedAt).toISOString()).toBe(snapshot.checkedAt);
    expect(Date.parse(snapshot.checkedAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(snapshot.checkedAt)).toBeLessThanOrEqual(Date.now());
    expect(Object.keys(snapshot.resources).sort()).toEqual([...TABLES].sort());
    for (const table of TABLES) {
      expect(Object.keys(snapshot.resources[table]).sort())
        .toEqual(["message", "rows", "state", "table", "truncated", "visibleCount"]);
      expect(snapshot.resources[table].table).toBe(table);
      expect(Object.keys(snapshot.resources[table].rows[0]).sort()).toEqual(ROW_FIELDS);
    }
  });

  it("does not fetch or disclose an unconfigured key", async () => {
    const fetcher = transport(() => jsonResponse([]));
    const snapshot = await readAfhubSnapshot({ fetcher });
    expect(fetcher).not.toHaveBeenCalled();
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
    for (const table of TABLES) {
      expect(snapshot.resources[table]).toMatchObject({
        state: "not_configured", rows: [], visibleCount: null, truncated: false,
      });
    }
  });

  it.each([
    ["secret key", "sb_secret_unit_test_never_use"],
    ["service_role JWT", fixtureJwt("service_role")],
    ["authenticated client JWT", fixtureJwt("authenticated")],
    ["malformed JWT", "invalid.jwt.payload"],
    ["unknown string", "not-a-public-key"],
  ])("rejects %s before calling any transport, explicitly or from the environment", async (_label, key) => {
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", key);
    const fetcher = transport(() => jsonResponse([]));
    for (const options of [{ publicKey: key, fetcher }, { fetcher }]) {
      const snapshot = await readAfhubSnapshot(options);
      for (const table of TABLES) {
        expect(snapshot.resources[table]).toMatchObject({
          state: "not_configured", rows: [], visibleCount: null, truncated: false,
        });
      }
      expect(JSON.stringify(snapshot)).not.toContain(key);
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
  });

  it("accepts a legacy anon JWT without treating it as an operator identity", async () => {
    const key = fixtureJwt("anon");
    const fetcher = transport(() => jsonResponse([{ id: "public-row" }]));
    const snapshot = await readAfhubSnapshot({ publicKey: key, fetcher });
    expect(fetcher).toHaveBeenCalledTimes(5);
    for (const [, init] of fetcher.mock.calls) {
      expect(new Headers(init?.headers).get("apikey")).toBe(key);
      expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${key}`);
    }
    expect(snapshot.resources.offers.state).toBe("visible");
    expect(JSON.stringify(snapshot)).not.toContain(key);
  });
});

describe("readAfhubSnapshot — whitelist and normalization", () => {
  it("keeps display fields but never metadata, private documents, tokens or arbitrary remote fields", async () => {
    const forbidden = "REMOTE_PRIVATE_SENTINEL";
    const fetcher = transport(() => jsonResponse([{
      id: 42,
      title: "  Offre réelle  ",
      description: "  Description disponible  ",
      status: " active ",
      created_at: "2026-01-01T12:00:00Z",
      updated_at: "2026-01-02T12:00:00Z",
      company_id: "company-1",
      company_name: "Entreprise référencée",
      price_amount: "0",
      currency: "XOF",
      pricing_type: "fixed",
      billing_cycle: "monthly",
      transaction_reference: "ref-1",
      metadata: { nested: forbidden },
      raw_user_meta_data: { role: "admin", secret: forbidden },
      documents: [forbidden],
      access_token: forbidden,
      refresh_token: forbidden,
      provider_secret: forbidden,
      password: forbidden,
      email: forbidden,
      user_id: forbidden,
      settings: { token: forbidden },
      arbitrary: forbidden,
    }], { headers: { "x-private-header": forbidden, "content-range": "0-0/1" } }));
    const snapshot = await readAfhubSnapshot({ publicKey: PUBLIC_KEY, fetcher });
    const expected: AfhubRow = {
      id: "42",
      name: "Offre réelle",
      description: "Description disponible",
      status: "active",
      createdAt: "2026-01-01T12:00:00Z",
      updatedAt: "2026-01-02T12:00:00Z",
      companyId: "company-1",
      companyName: "Entreprise référencée",
      amount: 0,
      currency: "XOF",
      pricingType: "fixed",
      billingCycle: "monthly",
      reference: "ref-1",
    };
    for (const table of TABLES) {
      expect(snapshot.resources[table].rows).toEqual([expected]);
      expect(snapshot.resources[table]).toMatchObject({ state: "visible", visibleCount: 1, truncated: false });
    }
    expect(JSON.stringify(snapshot)).not.toContain(forbidden);
    expect(JSON.stringify(snapshot)).not.toContain(PUBLIC_KEY);
  });

  it("leaves all missing display fields null rather than inventing names, prices, dates or statuses", async () => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{ id: "minimal" }, { id: 0 }])),
    });
    for (const [index, id] of ["minimal", "0"].entries()) {
      const row = snapshot.resources.offers.rows[index];
      expect(Object.keys(row).sort()).toEqual(ROW_FIELDS);
      expect(row.id).toBe(id);
      for (const field of ROW_FIELDS.filter(field => field !== "id")) {
        expect(row[field as keyof AfhubRow]).toBeNull();
      }
    }
    expect(snapshot.resources.offers.visibleCount).toBeNull();
  });

  it("filters unusable rows and does not manufacture identifiers", async () => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([
        null, false, "not a row", [], {}, { id: " " }, { id: null },
        { id: {} }, { id: true }, { id: "valid", name: "Visible" },
      ])),
    });
    expect(snapshot.resources.offers.state).toBe("visible");
    expect(snapshot.resources.offers.rows).toHaveLength(1);
    expect(snapshot.resources.offers.rows[0]).toMatchObject({ id: "valid", name: "Visible" });
  });

  it("marks nonempty but entirely unusable rows unavailable, not empty_or_restricted", async () => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{}, { id: "" }, null])),
    });
    expectUnavailable(snapshot);
  });

  it.each([
    [0, 0], ["0", 0], [" 12.50 ", 12.5], [-4.25, -4.25],
    ["-0.5", -0.5], ["", null], ["NaN", null], ["Infinity", null],
    ["1e3", null], [true, null], [{ amount: 99 }, null], [null, null],
  ])("normalizes price_amount %j to %j without a truthiness fallback", async (value, expected) => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{ id: "priced", price_amount: value }])),
    });
    expect(snapshot.resources.offers.rows[0].amount).toBe(expected);
  });

  it("falls back to supported aliases and caps oversized display strings", async () => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{
        id: "aliased",
        name: " ",
        display_name: "N".repeat(300),
        body: "D".repeat(900),
        price_amount: "not numeric",
        amount: "0",
        total_amount: 55,
        invoice_number: "R".repeat(200),
        status: 123,
        company_name: { name: "not a string" },
      }])),
    });
    expect(snapshot.resources.offers.rows[0]).toMatchObject({
      name: "N".repeat(200), description: "D".repeat(600),
      amount: 0, reference: "R".repeat(128), status: null, companyName: null,
    });
  });
});

describe("readAfhubSnapshot — counts, pagination and error states", () => {
  it("distinguishes a successful empty public view from unavailable tables and isolates failures", async () => {
    const fetcher = transport(url => {
      if (url.pathname.endsWith("/offers")) {
        return jsonResponse([], { headers: { "content-range": "*/0" } });
      }
      if (url.pathname.endsWith("/communities")) {
        return jsonResponse([{ id: "community-1" }], { headers: { "content-range": "0-0/1" } });
      }
      return jsonResponse({ error: "REMOTE_BODY_MUST_NOT_LEAVE_SERVER" }, { status: 403 });
    });
    const snapshot = await readAfhubSnapshot({ publicKey: PUBLIC_KEY, fetcher });
    expect(snapshot.resources.offers).toMatchObject({
      state: "empty_or_restricted", rows: [], visibleCount: 0, truncated: false,
    });
    expect(snapshot.resources.communities).toMatchObject({ state: "visible", visibleCount: 1, truncated: false });
    for (const table of ["profiles", "payments", "private_messages"] as const) {
      expect(snapshot.resources[table]).toMatchObject({ state: "unavailable", rows: [], visibleCount: null });
    }
    expect(JSON.stringify(snapshot)).not.toContain("REMOTE_BODY_MUST_NOT_LEAVE_SERVER");
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("does not turn an absent count into a claimed global zero", async () => {
    const snapshot = await readAfhubSnapshot({ publicKey: PUBLIC_KEY, fetcher: transport(() => jsonResponse([])) });
    expect(snapshot.resources.profiles).toMatchObject({
      state: "empty_or_restricted", rows: [], visibleCount: null, truncated: false,
    });
  });

  it.each(["0-0/*", "invalid", "0-0/-1", "0-0/1.5", "0-0/9007199254740992"])
  ("does not invent a count from invalid content-range %s", async range => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{ id: "one" }], { headers: { "content-range": range } })),
    });
    expect(snapshot.resources.offers).toMatchObject({ visibleCount: null, truncated: false });
  });

  it.each([
    [200, "0-199/345", 345, true],
    [200, "0-199/200", 200, false],
    [200, undefined, null, true],
    [205, undefined, null, true],
    [2, "0-1/7", 7, true],
  ])("caps %i rows at 200 and reports range %s honestly", async (length, range, count, truncated) => {
    const payload = Array.from({ length }, (_, index) => ({ id: `row-${index}` }));
    const fetcher = transport(() => jsonResponse(payload, {
      headers: range ? { "content-range": range } : {},
    }));
    const snapshot = await readAfhubSnapshot({ publicKey: PUBLIC_KEY, fetcher });
    for (const table of TABLES) {
      expect(snapshot.resources[table].rows).toHaveLength(Math.min(length, 200));
      expect(snapshot.resources[table]).toMatchObject({ state: "visible", visibleCount: count, truncated });
    }
    expect(fetcher).toHaveBeenCalledTimes(5); // No hidden second-page request.
    expect(snapshot.resources.offers.rows.at(-1)?.id).toBe(`row-${Math.min(length, 200) - 1}`);
  });

  it.each([401, 403, 404, 429, 500])("renders HTTP %i unavailable without returning remote bodies, headers or keys", async status => {
    const sentinel = `remote-sensitive-error-${PUBLIC_KEY}`;
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => new Response(sentinel, { status, headers: { "x-secret": sentinel } })),
    });
    expectUnavailable(snapshot);
    expect(JSON.stringify(snapshot)).not.toContain(sentinel);
    expect(JSON.stringify(snapshot)).not.toContain(PUBLIC_KEY);
    expect(JSON.stringify(snapshot)).not.toContain("x-secret");
  });

  it.each(["{bad json", JSON.stringify({ rows: [] }), "null"])
  ("renders invalid successful payload %s unavailable", async body => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => new Response(body, { status: 200 })),
    });
    expectUnavailable(snapshot);
  });

  it("fails closed on an oversized declared response", async () => {
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => jsonResponse([{ id: "small-body" }], {
        headers: { "content-length": String(4 * 1024 * 1024 + 1) },
      })),
    });
    expectUnavailable(snapshot);
  });

  it("also caps actual bytes when content-length is omitted", async () => {
    const body = JSON.stringify([{ id: "large", metadata: "x".repeat(4 * 1024 * 1024) }]);
    const snapshot = await readAfhubSnapshot({
      publicKey: PUBLIC_KEY,
      fetcher: transport(() => new Response(body)),
    });
    expectUnavailable(snapshot);
  });

  it("handles fetch failure without returning exception details", async () => {
    const sentinel = `transport-dump-${PUBLIC_KEY}`;
    const fetcher = transport(() => { throw new TypeError(sentinel); });
    const snapshot = await readAfhubSnapshot({ publicKey: PUBLIC_KEY, fetcher });
    expectUnavailable(snapshot);
    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(JSON.stringify(snapshot)).not.toContain(sentinel);
    expect(JSON.stringify(snapshot)).not.toContain(PUBLIC_KEY);
  });

  it("provides bounded native timeout signals and safely handles a transport timeout", async () => {
    // Observe the native deadline; simulate only the HTTP transport outcome.
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const fetcher = transport((_url, init) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException(`timeout-${PUBLIC_KEY}`, "TimeoutError");
    });
    const snapshot = await readAfhubSnapshot({ publicKey: PUBLIC_KEY, fetcher });
    expectUnavailable(snapshot);
    expect(timeout).toHaveBeenCalledTimes(5);
    for (const [milliseconds] of timeout.mock.calls) {
      expect(milliseconds).toBeGreaterThan(0);
      expect(milliseconds).toBeLessThanOrEqual(15_000);
    }
    expect(JSON.stringify(snapshot)).not.toContain(PUBLIC_KEY);
  });
});

describe("afhub.snapshot — Mansa administrator authorization through real tRPC callers", () => {
  it("exposes only read queries toward Afhub, plus the Phase B Mansa-internal operator-linking mutation", () => {
    const procedures = Object.entries(appRouter._def.procedures)
      .filter(([path]) => path.startsWith("afhub."));
    expect(procedures.map(([path]) => path).sort()).toEqual([
      "afhub.finances",
      "afhub.linkOperator",
      "afhub.payments",
      "afhub.snapshot",
      "afhub.users",
    ]);
    for (const [, procedure] of procedures) {
      // Phase B : linkOperator writes ONLY the Mansa users table (linking
      // metadata). It never calls Afhub and exposes no Afhub mutation.
      const expectedType = procedure === procedures.find(([path]) => path === "afhub.linkOperator")?.[1]
        ? "mutation"
        : "query";
      expect(procedure).toHaveProperty("_def.type", expectedType);
    }
  });

  it.each([
    ["anonymous", null],
    ["local non-admin operator", operator("user")],
  ])("rejects %s before any Afhub HTTP request even with a configured public key", async (_label, user) => {
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", PUBLIC_KEY);
    const fetcher = transport(() => jsonResponse([{ id: "should-not-be-read" }]));
    vi.stubGlobal("fetch", fetcher);
    const caller = appRouter.createCaller(context(user));
    await expect(caller.afhub.snapshot()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.afhub.users({ page: 1, pageSize: 25, q: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.afhub.payments({ page: 1, pageSize: 25, q: "", status: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("allows a server-resolved local admin using real adapter code, fake HTTP and the temporary public environment key", async () => {
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", PUBLIC_KEY);
    const clientToken = fixtureJwt("authenticated");
    const fetcher = transport(url => jsonResponse([{
      id: url.pathname.split("/").at(-1),
      title: "Visible through public access",
      price_amount: "0",
      metadata: { private: "TRPC_METADATA_MUST_NOT_ESCAPE" },
    }], { headers: { "content-range": "0-0/1" } }));
    vi.stubGlobal("fetch", fetcher);
    const caller = appRouter.createCaller(context(operator("admin"), {
      authorization: `Bearer ${clientToken}`,
      apikey: "client-supplied-key",
      "x-client-admin": "true",
    }));
    const snapshot = await caller.afhub.snapshot();
    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(snapshot).toMatchObject({ source: EXPECTED_ORIGIN, mode: "read_only_public" });
    for (const table of TABLES) {
      expect(snapshot.resources[table]).toMatchObject({ state: "visible", visibleCount: 1, truncated: false });
      expect(snapshot.resources[table].rows[0]).toMatchObject({ id: table, amount: 0 });
    }
    for (const [input, init] of fetcher.mock.calls) {
      expect(new URL(String(input)).origin).toBe(EXPECTED_ORIGIN);
      expect(init?.method).toBe("GET");
      expect(Object.fromEntries(new Headers(init?.headers).entries())).toEqual({
        apikey: PUBLIC_KEY, authorization: `Bearer ${PUBLIC_KEY}`, prefer: "count=exact",
      });
    }
    const serialized = JSON.stringify(snapshot);
    for (const value of [PUBLIC_KEY, clientToken, "TRPC_METADATA_MUST_NOT_ESCAPE", "client-supplied-key"]) {
      expect(serialized).not.toContain(value);
    }
  });

  it("does not turn a Supabase client bearer token into a Mansa user without a signed Mansa session", async () => {
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", PUBLIC_KEY);
    const clientToken = fixtureJwt("authenticated");
    const fetcher = transport(() => jsonResponse([{ id: "must-not-read" }]));
    vi.stubGlobal("fetch", fetcher);
    const { req, res } = context(null, {
      authorization: `Bearer ${clientToken}`,
      apikey: PUBLIC_KEY,
      cookie: `sb-access-token=${clientToken}`,
      "x-user-role": "admin",
    });
    // Exercise actual session resolution; no SDK, database or reader stubs.
    const ctx = await createContext({ req, res, info: {} as never });
    expect(ctx.user).toBeNull();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.auth.me()).resolves.toBeNull();
    await expect(caller.afhub.snapshot()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.afhub.users({ page: 1, pageSize: 25, q: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("allows a local admin to read Afhub client profiles through the signed internal channel", async () => {
    const { generateKeyPairSync } = await import("node:crypto");
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    vi.stubEnv("AFHUB_INTERNAL_BASE_URL", "https://afhub.test");
    vi.stubEnv("AFHUB_INTERNAL_KEY_ID", "mansa-moderation");
    vi.stubEnv("AFHUB_INTERNAL_PRIVATE_KEY", privateKey.export({ type: "pkcs8", format: "pem" }) as string);
    vi.stubEnv("AFHUB_INTERNAL_OPERATOR_ID", "mansa-moderation-admin");
    // Phase A: explicit temporary generic fallback (the test operator has no
    // individual afhubOperatorId linked).
    vi.stubEnv("AFHUB_GENERIC_OPERATOR_FALLBACK", "true");
    const fetcher = transport((_url, init) => {
      expect(init?.method).toBe("GET");
      const headers = new Headers(init?.headers as Record<string, string>);
      expect(headers.get("x-internal-key-id")).toBe("mansa-moderation");
      expect(headers.get("x-operator-id")).toBe("mansa-moderation-admin");
      expect(headers.get("authorization")).toBeNull();
      expect(headers.get("apikey")).toBeNull();
      return jsonResponse({
        items: [{
          id: "11111111-2222-3333-4444-555555555555",
          name: "Cliente Test",
          handle: "@cliente.test",
          email: "cliente@example.test",
          joinedAt: "2025-01-01T00:00:00.000Z",
          activityDate: "2025-01-02T00:00:00.000Z",
          status: "Actif",
          role: "Utilisateur",
          company: "—",
          location: "ML",
          verified: true,
          avatarUrl: "",
        }],
        page: 1,
        pageSize: 25,
        total: 1,
        hasMore: false,
      });
    });
    vi.stubGlobal("fetch", fetcher);
    const caller = appRouter.createCaller(context(operator("admin")));
    const result = await caller.afhub.users({ page: 1, pageSize: 25, q: "" });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.state).toBe("visible");
    expect(result.items[0]?.email).toBe("cliente@example.test");
    expect(JSON.stringify(result)).not.toContain("BEGIN PRIVATE KEY");
    expect(publicKey).toBeDefined();
  });
});
