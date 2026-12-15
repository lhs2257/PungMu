"use client";
import { createContext, useContext, useEffect, useRef } from "react";
import { X } from "lucide-react";
export const won = (n: number) =>
  new Intl.NumberFormat("ko-KR").format(n) + "원";
export const SaveErrorContext = createContext("");
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const error = useContext(SaveErrorContext);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="modal">
        <header className="modal-head">
          <h2 id="dialog-title">{title}</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="창 닫기"
          >
            <X size={20} />
          </button>
        </header>
        <ErrorText message={error} />
        {children}
      </div>
    </dialog>
  );
}
export function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={"field" + (wide ? " wide" : "")}>
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Empty({ text = "기록 없음" }: { text?: string }) {
  return <div className="empty">{text}</div>;
}
export function ErrorText({ message }: { message: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message)
      ref.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [message]);
  return message ? (
    <p ref={ref} className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}
