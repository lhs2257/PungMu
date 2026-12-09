self.addEventListener("push", (event) => {
  const confirmation = event.data?.text() === "enabled";
  event.waitUntil(
    self.registration.showNotification("PungMu", {
      body: confirmation
        ? "이 휴대폰의 장부 알림을 켰습니다."
        : "오늘 장부를 기록해 주세요.",
      tag: confirmation ? "pungmu-enabled" : "pungmu-daily",
      icon: "/push-icon.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );
      if (existing) return existing.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
