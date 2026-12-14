import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { deliver, releaseSample, takeSample } from "./email.ts";

// Stands in for Apps Script, which answers a POST with a redirect to the real reply.
let server: Server;
let url = "";
let received: any;
let answer = { ok: true } as object;
beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => { received = JSON.parse(body); res.writeHead(302, { location: "/reply" }).end(); });
    } else res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/exec`;
});
afterAll(() => { server.close(); vi.unstubAllEnvs(); });

const mail = { to: "you@example.com", subject: "s", text: "t", html: "<p>h</p>" };

describe("deliver", () => {
  it("sends through the relay and reads its reply after the redirect", async () => {
    vi.stubEnv("MAIL_RELAY_URL", url);
    vi.stubEnv("MAIL_RELAY_SECRET", "shh");
    answer = { ok: true };
    expect(await deliver(mail)).toBe("sent");
    expect(received).toEqual({ secret: "shh", ...mail });
  });
  it("counts a refusal as failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("MAIL_RELAY_URL", url);
    vi.stubEnv("MAIL_RELAY_SECRET", "wrong");
    answer = { ok: false, error: "not allowed" };
    expect(await deliver(mail)).toBe("failed");
  });
  it("stores only when no sender is set up", async () => {
    vi.stubEnv("MAIL_RELAY_URL", "");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await deliver(mail)).toBe("dry_run");
  });
});

describe("sample limit", () => {
  it("allows one a day per address, and frees it if the send fails", () => {
    expect(takeSample("A@x.com", "2026-12-14")).toBe(true);
    expect(takeSample("a@x.com", "2026-12-14")).toBe(false);
    releaseSample("a@x.com");
    expect(takeSample("a@x.com", "2026-12-14")).toBe(true);
    expect(takeSample("a@x.com", "2026-12-15")).toBe(true);
  });
  it("has a daily ceiling", () => {
    const results = Array.from({ length: 41 }, (_, i) => takeSample(`${i}@x.com`, "2026-12-20"));
    expect(results.filter(Boolean)).toHaveLength(40);
  });
});
