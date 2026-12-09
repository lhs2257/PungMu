import { admin, json } from "@/lib/server";
import { dailyPush } from "@/lib/push-server";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const secret = process.env.PUSH_SCHEDULER_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return json({ error: "접근 권한이 없습니다." }, 401);
  try {
    const counts = await dailyPush(admin());
    return json(counts, counts.failed ? 502 : 200);
  } catch {
    return json({ error: "푸시 발송 연결 실패" }, 503);
  }
}
