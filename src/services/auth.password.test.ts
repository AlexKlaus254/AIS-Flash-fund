import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake Supabase auth client so the password flows can be tested without a network.
const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
};
vi.mock("@/integrations/supabase/client", () => ({
  getSupabase: () => ({ auth }),
  isSupabaseConfigured: () => true,
}));

const { signUpWithPassword, signInWithPassword, MIN_PASSWORD_LENGTH } = await import("./auth");

beforeEach(() => {
  auth.signUp.mockReset();
  auth.signInWithPassword.mockReset();
});

describe("signUpWithPassword", () => {
  it("rejects short passwords before calling Supabase", async () => {
    await expect(signUpWithPassword("a@b.co", "short")).rejects.toMatchObject({
      code: "weak_password",
    });
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(MIN_PASSWORD_LENGTH).toBe(8);
  });

  it("signs straight in when email confirmation is off", async () => {
    auth.signUp.mockResolvedValue({
      data: { session: { access_token: "x" }, user: { identities: [{}] } },
      error: null,
    });
    await expect(signUpWithPassword("  a@b.co ", "longenough", "/project/1")).resolves.toBe(
      "signed_in",
    );
    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ email: "a@b.co", password: "longenough" }),
    );
  });

  it("asks the user to confirm when Supabase sends a link", async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null, user: { identities: [{}] } },
      error: null,
    });
    await expect(signUpWithPassword("a@b.co", "longenough")).resolves.toBe("confirm_email");
  });

  it("reports an existing account (confirmation on hides it as a user with no identities)", async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null, user: { identities: [] } },
      error: null,
    });
    await expect(signUpWithPassword("a@b.co", "longenough")).rejects.toMatchObject({
      code: "user_already_exists",
      message: expect.stringContaining("already exists"),
    });
  });

  it("maps Supabase error codes to friendly messages", async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: { code: "user_already_exists", message: "User already registered" },
    });
    await expect(signUpWithPassword("a@b.co", "longenough")).rejects.toMatchObject({
      message: expect.stringContaining("Sign in instead"),
    });
  });
});

describe("signInWithPassword", () => {
  it("shows a friendly message for wrong credentials", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "invalid_credentials", message: "Invalid login credentials" },
    });
    await expect(signInWithPassword("a@b.co", "wrong")).rejects.toMatchObject({
      message: expect.stringContaining("don't match"),
    });
  });

  it("trims the email", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    await signInWithPassword(" a@b.co ", "pw");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@b.co", password: "pw" });
  });
});
