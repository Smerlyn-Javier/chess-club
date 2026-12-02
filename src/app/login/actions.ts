"use server";
import { serverClient } from "@/lib/supabase/server";
import { signedInDestination } from "@/lib/permissions/admin";
import { redirect } from "next/navigation";
import { z } from "zod";
export async function login(form: FormData) {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(1) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/login?error=1");
  const { data, error } = await (
    await serverClient()
  ).auth.signInWithPassword(parsed.data);
  if (error || !data.user) redirect("/login?error=1");
  redirect(await signedInDestination(data.user.id));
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
  const client = await serverClient();
  const { data } = await client.auth.getUser();
  if (!data.user) redirect("/login");
  const password = z.string().min(12).max(128).safeParse(form.get("password"));
  if (!password.success) redirect("/account/password?error=1");
  const { error } = await client.auth.updateUser({ password: password.data });
  redirect(error ? "/account/password?error=1" : "/account/password?saved=1");
}
export async function logout() {
  await (await serverClient()).auth.signOut();
  redirect("/");
}
