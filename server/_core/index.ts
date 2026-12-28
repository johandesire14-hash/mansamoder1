import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { desiredAuthMode, reconcileAuthSessionState } from "../authState";
import { trustedOriginsMiddleware } from "./trustedOrigins";

async function startServer() {
  // Phase A: reconcile the global session generation with AUTH_MODE before
  // accepting any traffic (fail closed). A mode change increments the
  // generation exactly once, transactionally; tokens from earlier
  // generations can never become valid again. If the database is
  // unavailable the server refuses to start rather than serving sessions
  // with an unknown generation.
  try {
    const state = await reconcileAuthSessionState(desiredAuthMode());
    console.log(`[Auth] Session state reconciled: mode=${state.authMode} generation=${state.sessionGeneration}`);
  } catch (error) {
    console.error("[Auth] Startup reconciliation failed; refusing to serve authenticated traffic.", error instanceof Error ? error.message : "unknown error");
    process.exit(1);
  }

  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  // Phase A: strict origin control for authenticated mutations (CSRF).
  app.use(trustedOriginsMiddleware);
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
