process.env.NODE_ENV = "test";

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { PROJECTS, ACHIEVEMENTS } from "../src/data.js";

let server: http.Server;
let baseUrl: string;

before(async () => {
  delete process.env.GEMINI_API_KEY;
  const { default: app } = await import("../server.js");
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe("Portfolio data integrity", () => {
  it("contains unique project IDs and valid GitHub links", () => {
    assert.ok(PROJECTS.length > 0, "PROJECTS should not be empty");
    const ids = new Set(PROJECTS.map((p) => p.id));
    assert.equal(ids.size, PROJECTS.length, "Project IDs must be unique");

    for (const project of PROJECTS) {
      assert.ok(project.title.trim().length > 0);
      assert.ok(project.bullets.length > 0);
      assert.ok(project.tags.length > 0);
      assert.match(project.github, /^https:\/\/github\.com\//);
    }
  });

  it("contains unique achievement IDs", () => {
    assert.ok(ACHIEVEMENTS.length > 0, "ACHIEVEMENTS should not be empty");
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    assert.equal(ids.size, ACHIEVEMENTS.length, "Achievement IDs must be unique");
  });
});

describe("Express API routes", () => {
  it("POST /api/kernel/query rejects empty queries with 400", async () => {
    const res = await fetch(`${baseUrl}/api/kernel/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "" }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { success: boolean };
    assert.equal(body.success, false);
  });

  it("POST /api/kernel/query returns deterministic response for known commands", async () => {
    const res = await fetch(`${baseUrl}/api/kernel/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "skills" }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; response: string };
    assert.equal(body.success, true);
    assert.match(body.response, /TECHNICAL_COMPETENCIES/);
  });

  it("POST /api/kernel/query falls back to static matcher without GEMINI_API_KEY", async () => {
    const res = await fetch(`${baseUrl}/api/kernel/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "Tell me about your internship at RINL" }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; response: string };
    assert.equal(body.success, true);
    assert.match(body.response, /RINL VSP/);
  });

  it("POST /api/recruiter/despatch validates required fields", async () => {
    const res = await fetch(`${baseUrl}/api/recruiter/despatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recruiterName: "Test" }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { success: boolean; error: string };
    assert.equal(body.success, false);
    assert.match(body.error, /required/i);
  });
});
