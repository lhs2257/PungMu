import { dailyPush } from "@/lib/push-server";
import { admin, json } from "@/lib/server";
import { today, PEOPLE, State } from "@/lib/model";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  )
    return json({ error: "접근 권한이 없습니다." }, 401);
  try {
    const db = admin();
    const { data: ledger, error: ledgerError } = await db
      .from("ledger_state")
      .select("data")
      .eq("id", 1)
      .single();
    if (ledgerError)
      return json({ error: "알림 대상 장부를 불러오지 못했습니다." }, 503);
    const state = ledger?.data as State | null;
    const date = today();
    const push = state?.transactions.some((t) => t.date === date)
      ? { sent: 0, failed: 0 }
      : await dailyPush(db, date);
    if (!state || !process.env.RESEND_API_KEY || !process.env.REMINDER_FROM)
      return json({ sent: 0, push }, push.failed ? 502 : 200);
    const { data: members, error: memberError } = await db
      .from("members")
      .select("user_id,name");
    if (memberError)
      return json({ error: "알림 대상 계정을 불러오지 못했습니다." }, 503);
    let sent = 0,
      failed = 0;
    for (const member of members ?? []) {
      const name = member.name as (typeof PEOPLE)[number];
      if (!state.settings.reminderEnabled[name]) continue;
      const { data: claim, error } = await db.rpc("claim_reminder", {
        p_user: member.user_id,
        p_date: date,
      });
      if (error) {
        failed++;
        continue;
      }
      if (!claim) continue;
      const {
        data: { user },
      } = await db.auth.admin.getUserById(member.user_id);
      if (!user?.email) {
        failed++;
        await db
          .from("reminder_deliveries")
          .update({ status: "failed" })
          .eq("user_id", member.user_id)
          .eq("date", date);
        continue;
      }
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `pungmu-${member.user_id}-${date}`,
          },
          body: JSON.stringify({
            from: process.env.REMINDER_FROM,
            to: user.email,
            subject: "PungMu · 오늘의 가계부 입력 알림",
            text: `${name}님, 오늘의 지출과 사업 할 일을 확인해 주세요.\n장부 기준일: ${date} (한국 시간)`,
          }),
          signal: AbortSignal.timeout(15000),
        });
        await db
          .from("reminder_deliveries")
          .update({ status: response.ok ? "sent" : "failed" })
          .eq("user_id", member.user_id)
          .eq("date", date);
        if (response.ok) sent++;
        else failed++;
      } catch {
        failed++;
        await db
          .from("reminder_deliveries")
          .update({ status: "failed" })
          .eq("user_id", member.user_id)
          .eq("date", date);
      }
    }
    return json({ sent, failed, push }, failed || push.failed ? 502 : 200);
  } catch {
    return json({ error: "알림 발송 연결을 확인해 주세요." }, 503);
  }
}
