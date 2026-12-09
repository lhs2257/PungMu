"use client";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

async function updateDevice(client: SupabaseClient, body: object) {
  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session) throw new Error("실제 장부 로그인 필요");
  const response = await fetch("/api/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "알림 연결 실패");
  return data;
}

export default function PhoneReminder({ client }: { client: SupabaseClient }) {
  const [registration, setRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const [key, setKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    async function setup() {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setMessage(
          "iPhone은 iOS 16.4 이상에서 Safari 공유 → 홈 화면에 추가 후 홈 화면 아이콘으로 열어 주세요. Android는 Chrome에서 열어 주세요.",
        );
        return;
      }
      await navigator.serviceWorker.register("/push-sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const info = await updateDevice(client, {
        action: "status",
        endpoint: sub?.endpoint ?? null,
      });
      if (active) {
        setRegistration(reg);
        setKey(info.publicKey);
        setEnabled(info.enabled);
      }
    }
    setup().catch(() => {
      if (active) setMessage("기기 조회 실패. 장부 설정을 다시 열어 주세요.");
    });
    return () => {
      active = false;
    };
  }, [client]);
  async function toggle() {
    if (!registration || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (enabled) {
        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          await updateDevice(client, {
            action: "disable",
            endpoint: sub.endpoint,
          });
          await sub.unsubscribe();
        }
        setEnabled(false);
        setMessage("이 기기 알림 해제");
      } else {
        if ((await Notification.requestPermission()) !== "granted") {
          setMessage("휴대폰 설정에서 PungMu 알림을 허용해 주세요.");
          return;
        }
        const sub =
          (await registration.pushManager.getSubscription()) ??
          (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          }));
        await updateDevice(client, { action: "enable", ...sub.toJSON() });
        setEnabled(true);
        setMessage("등록 완료 · 확인 알림 발송");
      }
    } catch (e) {
      setMessage(
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : "기기 알림 설정 실패. 권한 확인 후 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>휴대폰 푸시 알림</h2>
      </div>
      <div className="panel-hint">
        <p>한국 시간 오후 9시대 · 오늘 공동 장부에 거래 기록이 없는 날</p>
        <button
          type="button"
          className="primary"
          disabled={!registration || busy}
          onClick={toggle}
        >
          {busy
            ? "설정 중"
            : enabled
              ? "이 기기 알림 끄기"
              : "이 기기 알림 켜기"}
        </button>
        <p role="status" className="hint">
          {message}
        </p>
      </div>
    </section>
  );
}
