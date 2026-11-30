import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import { currentUser } from "@/lib/auth";
import { authorize, currentClub } from "@/modules/persistence/access";
export async function clubAdmin() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const club = await currentClub();
  const member = await authorize(db, club.id, user.id);
  return { club, user, member };
}
