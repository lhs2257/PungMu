import { sendNotification, type PushSubscription } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export function sendPush(subscription: PushSubscription, confirmation = false) {
  return sendNotification(subscription, confirmation ? "enabled" : "daily", {
    TTL: confirmation ? 300 : 3600,
    timeout: 6000,
    topic: confirmation ? "pungmu-enabled" : "pungmu-daily",
    vapidDetails: {
      subject: "https://pungmu-sandy.vercel.app",
      publicKey: process.env.PUSH_PUBLIC_KEY!,
      privateKey: process.env.PUSH_PRIVATE_KEY!,
    },
  });
}

export async function dailyPush(db: SupabaseClient) {
  const { data, error } = await db.rpc("due_push_devices");
  if (error) throw error;
  const counts = { sent: 0, failed: 0 };
  await Promise.all(
    ((data ?? []) as (PushSubscription & { local_date: string })[]).map(
      async (device) => {
        const date = device.local_date;
        const { data: claimed, error: claimError } = await db.rpc(
          "claim_push",
          {
            p_endpoint: device.endpoint,
            p_date: date,
          },
        );
        if (claimError) throw claimError;
        if (!claimed) return;
        const table = db.from("push_devices");
        let result;
        try {
          await sendPush({ endpoint: device.endpoint, keys: device.keys });
          counts.sent++;
          result = await table
            .update({ delivered: true })
            .eq("endpoint", device.endpoint)
            .eq("delivery_date", date);
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            result = await table.delete().eq("endpoint", device.endpoint);
          } else {
            counts.failed++;
            result = await table
              .update({ delivery_date: null })
              .eq("endpoint", device.endpoint)
              .eq("delivery_date", date);
          }
        }
        if (result.error) throw result.error;
      },
    ),
  );
  return counts;
}
