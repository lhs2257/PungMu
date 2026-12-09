import { authorize, json } from "@/lib/server";
import { sendPush } from "@/lib/push-server";
import { z } from "zod";

const endpoint = z
  .string()
  .url()
  .max(2048)
  .refine((raw) => {
    const u = new URL(raw);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      ([
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(u.hostname) ||
        u.hostname.endsWith(".push.apple.com") ||
        u.hostname.endsWith(".notify.windows.com"))
    );
  });
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("get-time") }),
  z.object({
    action: z.literal("set-time"),
    time: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  }),
  z.object({ action: z.literal("status"), endpoint: endpoint.nullable() }),
  z.object({ action: z.literal("disable"), endpoint }),
  z.object({
    action: z.literal("enable"),
    endpoint,
    keys: z.object({
      p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
      auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
    }),
  }),
]);
export async function POST(request: Request) {
  const auth = await authorize(request);
  if (!auth) return json({ error: "로그인 필요" }, 401);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json(
      { error: "지원되는 휴대폰 브라우저에서 다시 시도해 주세요." },
      400,
    );
  const input = parsed.data;
  if (input.action === "get-time" || input.action === "set-time") {
    const members = auth.db.from("members");
    const query =
      input.action === "set-time"
        ? members
            .update({ push_time: input.time })
            .eq("user_id", auth.user.id)
            .select("push_time")
        : members.select("push_time").eq("user_id", auth.user.id);
    const { data, error } = await query.single();
    return error
      ? json({ error: "알림 시간 설정 실패" }, 503)
      : json({ time: data.push_time.slice(0, 5) });
  }
  const devices = auth.db.from("push_devices");
  const publicKey = process.env.PUSH_PUBLIC_KEY;
  if (input.action === "status") {
    if (!publicKey || !process.env.PUSH_PRIVATE_KEY)
      return json({ error: "푸시 연결 설정 필요" }, 503);
    if (!input.endpoint) return json({ enabled: false, publicKey });
    const { data, error } = await devices
      .select("endpoint")
      .eq("user_id", auth.user.id)
      .eq("endpoint", input.endpoint)
      .maybeSingle();
    return error
      ? json({ error: "기기 조회 실패" }, 503)
      : json({ enabled: !!data, publicKey });
  }
  if (input.action === "disable") {
    const { error } = await devices
      .delete()
      .eq("user_id", auth.user.id)
      .eq("endpoint", input.endpoint);
    return error
      ? json({ error: "알림 해제 실패" }, 503)
      : json({ enabled: false });
  }
  try {
    await sendPush({ endpoint: input.endpoint, keys: input.keys }, true);
  } catch {
    return json(
      {
        error: "기기 푸시 연결 실패. 알림 권한을 확인한 뒤 다시 시도해 주세요.",
      },
      502,
    );
  }
  const { error } = await devices.upsert({
    user_id: auth.user.id,
    endpoint: input.endpoint,
    keys: input.keys,
  });
  return error
    ? json({ error: "기기 등록 실패" }, 503)
    : json({ enabled: true });
}
