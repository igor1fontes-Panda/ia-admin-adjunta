import { describe, expect, it, vi } from "vitest";
import { ADMIN_EMAIL } from "../../shared/admin";
import { enforceAdminIdentity } from "../../api/auth/better-auth";

function response() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res;
}

function request(url: string, body: unknown = {}, method = "POST") {
  return {
    url,
    method,
    body,
    headers: {},
  } as never;
}

describe("Better Auth administrator identity regression contract", () => {
  it("allows the configured administrator to use email sign-in", () => {
    const res = response();
    expect(
      enforceAdminIdentity(
        request("/api/auth/sign-in/email", { email: ADMIN_EMAIL.toUpperCase() }),
        res as never,
      ),
    ).toBeNull();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("rejects a different identity before reaching the provider", () => {
    const res = response();
    const denied = enforceAdminIdentity(
      request("/api/auth/sign-in/email", { email: "intruder@example.com" }),
      res as never,
    );
    expect(denied).toBe(res);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it("rejects alternate identity providers and usernames", () => {
    for (const body of [{ provider: "google" }, { username: "intruder" }, { phoneNumber: "+10000000000" }]) {
      const res = response();
      expect(enforceAdminIdentity(request("/api/auth/sign-in/email", body), res as never)).toBe(res);
      expect(res.status).toHaveBeenCalledWith(403);
    }
  });

  it("rejects non-email sign-in and sign-up routes", () => {
    for (const path of ["/api/auth/sign-in/social", "/api/auth/sign-up/username"]) {
      const res = response();
      expect(enforceAdminIdentity(request(path, { email: ADMIN_EMAIL }), res as never)).toBe(res);
      expect(res.status).toHaveBeenCalledWith(403);
    }
  });

  it("rejects attempts to change the administrator identity", () => {
    const res = response();
    expect(
      enforceAdminIdentity(
        request("/api/auth/update-user", { newEmail: "other@example.com" }),
        res as never,
      ),
    ).toBe(res);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it("rejects malformed request URLs", () => {
    const res = response();
    expect(enforceAdminIdentity(request("http://[invalid", {}), res as never)).toBe(res);
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
