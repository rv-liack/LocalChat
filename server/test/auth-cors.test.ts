import { afterEach, describe, expect, it } from "vitest";
import { makeApp } from "./helpers.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

describe("autenticación y CORS", () => {
  it("exige Bearer en /api pero deja /health abierto", async () => {
    const test = await makeApp({ authToken: "secreto" });
    cleanup = test.cleanup;

    const health = await test.app.inject({ method: "GET", url: "/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json().auth_required).toBe(true);

    const unauthorized = await test.app.inject({ method: "GET", url: "/api/interactions" });
    expect(unauthorized.statusCode).toBe(401);
    expect(unauthorized.json().error.code).toBe("unauthorized");

    const badToken = await test.app.inject({
      method: "GET",
      url: "/api/interactions",
      headers: { authorization: "Bearer incorrecto" },
    });
    expect(badToken.statusCode).toBe(401);

    const authorized = await test.app.inject({
      method: "GET",
      url: "/api/interactions",
      headers: { authorization: "Bearer secreto" },
    });
    expect(authorized.statusCode).toBe(200);
  });

  it("responde al preflight CORS en cualquier ruta", async () => {
    const test = await makeApp({ authToken: "secreto", corsOrigins: ["http://localhost:5173"] });
    cleanup = test.cleanup;
    const preflight = await test.app.inject({
      method: "OPTIONS",
      url: "/api/interactions",
      headers: {
        origin: "http://localhost:5173",
        "access-control-request-method": "PATCH",
        "access-control-request-headers": "content-type,authorization",
      },
    });
    expect(preflight.statusCode).toBeLessThan(300);
    expect(preflight.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(preflight.headers["access-control-allow-methods"]).toContain("PATCH");
    expect(preflight.headers["access-control-allow-headers"]).toContain("Authorization");
  });
});
