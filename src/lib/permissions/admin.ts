import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import { currentUser } from "@/lib/auth";
import {
  authorize,
  currentClub,
  requireAdmin,
  ServiceError,
} from "@/modules/persistence/access";

export async function adminMembership(userId: string) {
  try {
    return await requireAdmin(userId);
  } catch (error) {
    if (error instanceof ServiceError && error.status === 403) return null;
    throw error;
  }
}

export async function signedInDestination(userId: string) {
  return (await adminMembership(userId)) ? "/admin" : "/";
}

export async function clubAdmin() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const club = await currentClub();
  const member = await authorize(db, club.id, user.id);
  return { club, user, member };
}
