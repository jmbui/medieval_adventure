import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { AuthStore } from "../server/auth.ts";

describe("AuthStore account & session management", () => {
  it("registers, persists, verifies passwords, and rejects duplicate usernames", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "osrs-auth-"));
    const authPath = path.join(tmpDir, "accounts.json");

    const store = new AuthStore(authPath);
    const shortUser = store.register("a", "secret123");
    assert.equal(shortUser.ok, false);
    if (!shortUser.ok) assert.equal(shortUser.status, 400);

    const shortPass = store.register("Alice", "123");
    assert.equal(shortPass.ok, false);
    if (!shortPass.ok) assert.equal(shortPass.status, 400);

    const reg = store.register("Alice", "secret123");
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    assert.equal(reg.account.username, "Alice");
    assert.ok(reg.token.length >= 32);

    const dup = store.register("alice", "otherpass");
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.status, 409);

    // Reload from disk and verify login succeeds with right password and fails with wrong password.
    const reloaded = new AuthStore(authPath);
    reloaded.load();
    assert.equal(reloaded.count, 1);

    const wrong = reloaded.login("Alice", "wrongpass");
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.status, 401);

    const login = reloaded.login("alice", "secret123");
    assert.equal(login.ok, true);
    if (!login.ok) return;
    assert.equal(login.account.id, reg.account.id);

    assert.deepEqual(reloaded.verifyToken(login.token), login.account);
    reloaded.revokeToken(login.token);
    assert.equal(reloaded.verifyToken(login.token), undefined);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("expires tokens after TTL and enforces rate limiting", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "osrs-auth-"));
    const store = new AuthStore(path.join(tmpDir, "accounts.json"));
    const reg = store.register("Bob", "password123");
    assert.equal(reg.ok, true);
    if (!reg.ok) return;

    const futureMs = Date.now() + 8 * 24 * 60 * 60 * 1000;
    assert.equal(store.verifyToken(reg.token, futureMs), undefined);

    const now = Date.now();
    for (let i = 0; i < 15; i++) {
      assert.equal(store.checkRateLimit("127.0.0.1", now + i), true);
    }
    assert.equal(store.checkRateLimit("127.0.0.1", now + 20), false);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
