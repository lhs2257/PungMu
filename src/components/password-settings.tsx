"use client";
import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Field } from "./ui";

export default function PasswordSettings({
  client,
  recovery,
}: {
  client: SupabaseClient;
  recovery?: { userId: string; done: () => void };
}) {
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const current = String(values.get("current"));
    const password = String(values.get("password"));
    if (password !== values.get("confirm")) {
      setMessage("새 비밀번호와 확인 입력이 일치하지 않습니다.");
      return;
    }
    if (!recovery && password === current) {
      setMessage("현재 비밀번호와 다른 비밀번호를 입력해 주세요.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (recovery) {
        const { data, error } = await client.auth.getUser();
        if (error || data.user?.id !== recovery.userId) {
          setMessage("복구 세션 만료. 재설정 메일을 다시 요청해 주세요.");
          return;
        }
      }
      const { error } = await client.auth.updateUser({
        ...(recovery ? {} : { current_password: current }),
        password,
      });
      if (error) {
        const messages: Record<string, string> = {
          current_password_mismatch: "현재 비밀번호를 확인해 주세요.",
          same_password: "이전과 다른 비밀번호를 입력해 주세요.",
          weak_password: "더 강한 비밀번호를 입력해 주세요.",
          over_request_rate_limit: "잠시 후 다시 시도해 주세요.",
          reauthentication_needed: "다시 로그인한 뒤 변경해 주세요.",
        };
        setMessage(
          messages[error.code ?? ""] ??
            (recovery
              ? "재설정 실패. 새 비밀번호와 복구 링크를 확인해 주세요."
              : "변경 실패. 현재 비밀번호와 로그인 상태를 확인해 주세요."),
        );
        return;
      }
      form.reset();
      if (recovery) setComplete(true);
      setMessage("비밀번호 변경 완료");
    } catch {
      setMessage("연결 실패. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  if (complete && recovery)
    return (
      <section>
        <h1>비밀번호 재설정 완료</h1>
        <button className="primary full" onClick={recovery.done}>
          가계부 열기
        </button>
      </section>
    );
  return (
    <section className={recovery ? "" : "panel"}>
      {recovery ? (
        <h1>비밀번호 재설정</h1>
      ) : (
        <div className="panel-head">
          <h2>내 비밀번호 변경</h2>
        </div>
      )}
      <form
        className={recovery ? "" : "form-grid panel-hint"}
        onSubmit={changePassword}
      >
        {!recovery && (
          <Field label="현재 비밀번호" wide>
            <input
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
        )}
        <Field label="새 비밀번호" wide={!!recovery}>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={6}
            required
          />
        </Field>
        <Field label="새 비밀번호 확인" wide={!!recovery}>
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={6}
            required
          />
        </Field>
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "변경 중" : recovery ? "새 비밀번호 저장" : "비밀번호 변경"}
        </button>
        <span role="status" className="hint">
          {message}
        </span>
      </form>
    </section>
  );
}
