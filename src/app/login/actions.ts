"use server";
import { serverClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { z } from "zod";
export async function login(form: FormData) {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(1) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/login?error=1");
  const { error } = await (
    await serverClient()
  ).auth.signInWithPassword(parsed.data);
  redirect(error ? "/login?error=1" : "/account");
}
export async function recover(form: FormData) {
  const email = z.email().safeParse(form.get("email"));
  const origin = z.url().safeParse(process.env.APP_ORIGIN);
  if (!email.success || !origin.success) redirect("/login?error=1");
  await (
    await serverClient()
  ).auth.resetPasswordForEmail(email.data, {
    redirectTo: new URL("/auth/callback", origin.data).href,
  });
  redirect("/login?sent=1");
}
export async function updatePassword(form: FormData) {
  const password = z.string().min(12).max(128).safeParse(form.get("password"));
  if (!password.success) redirect("/account?error=1");
  const { error } = await (
    await serverClient()
  ).auth.updateUser({ password: password.data });
  redirect(error ? "/account?error=1" : "/account?saved=1");
}
export async function logout() {
  await (await serverClient()).auth.signOut();
  redirect("/");
}
