import { db } from "@/lib/prisma";
export async function withinWriteQuota(userId: string) {
  const [row] = await db.$queryRaw<{ requests: number }[]>`
 INSERT INTO system.write_quotas(user_id,window_start,requests)
 VALUES (${userId}::uuid,date_trunc('minute',now()),1)
 ON CONFLICT(user_id) DO UPDATE SET
 requests=CASE WHEN system.write_quotas.window_start=EXCLUDED.window_start
 THEN least(system.write_quotas.requests+1,121) ELSE 1 END,
 window_start=EXCLUDED.window_start RETURNING requests`;
  return row.requests <= 120;
}
