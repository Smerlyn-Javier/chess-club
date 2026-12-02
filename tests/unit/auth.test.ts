import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { login, updatePassword } from "@/app/login/actions";
import { GET as callback } from "@/app/auth/callback/route";
import { GET as verify } from "@/app/auth/verify/route";
import { ServiceError } from "@/modules/persistence/access";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
}));
const requireAdmin = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("redirect");
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: async () => ({ auth }),
}));
vi.mock("@/modules/persistence/access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/persistence/access")>()),
  requireAdmin,
}));

async function submitLogin() {
  const form = new FormData();
  form.set("email", "member@example.test");
  form.set("password", "example-password");
  await expect(login(form)).rejects.toThrow("redirect");
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.signInWithPassword.mockResolvedValue({
    data: { user: { id: "member-id" } },
    error: null,
  });
});

describe("destino tras iniciar sesión", () => {
  it("abre el panel cuando el miembro puede administrar el club", async () => {
    requireAdmin.mockResolvedValue({ roles: ["CLUB_ADMIN"] });
    await submitLogin();
    expect(requireAdmin).toHaveBeenCalledWith("member-id");
    expect(redirect).toHaveBeenCalledWith("/admin");
  });

  it("abre el portal cuando la cuenta no tiene acceso al panel", async () => {
    requireAdmin.mockRejectedValue(new ServiceError(403, "Permiso insuficiente"));
    await submitLogin();
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("mantiene el error de acceso cuando las credenciales fallan", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Credenciales inválidas" },
    });
    await submitLogin();
    expect(requireAdmin).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith("/login?error=1");
  });
});

describe("enlaces de contraseña", () => {
  it.each(["invite", "recovery"])("abre el formulario tras verificar %s", async (type) => {
    auth.verifyOtp.mockResolvedValue({ error: null });
    const request = new Request(
      "https://club.example.test/auth/verify?type=" + type + "&token_hash=sample",
    );
    await expect(verify(request)).rejects.toThrow("redirect");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type, token_hash: "sample" });
    expect(redirect).toHaveBeenCalledWith("/account/password");
  });

  it("abre el formulario al canjear un código de recuperación", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: null });
    const request = new Request(
      "https://club.example.test/auth/callback?code=sample",
    );
    await expect(callback(request)).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith("/account/password");
  });
});

it("confirma el cambio de contraseña en el formulario", async () => {
  auth.getUser.mockResolvedValue({ data: { user: { id: "member-id" } } });
  auth.updateUser.mockResolvedValue({ error: null });
  const form = new FormData();
  form.set("password", "another-example-password");

  await expect(updatePassword(form)).rejects.toThrow("redirect");
  expect(auth.updateUser).toHaveBeenCalledWith({
    password: "another-example-password",
  });
  expect(redirect).toHaveBeenCalledWith("/account/password?saved=1");
});
