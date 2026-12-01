import { useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import logo from "../assets/brand/logo.png";
import { useT } from "../i18n";

const FEEDBACK_REPO = "https://github.com/htaraujo5/gitorade/issues/new";

export function FeedbackModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [brief, setBrief] = useState("");
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const canSend = brief.trim().length > 0;

  const send = async () => {
    if (!canSend || busy) return;
    setBusy(true);
    const body = [
      details.trim() || t("feedback.noDetails"),
      "",
      "---",
      email.trim() ? t("feedback.contact", { email: email.trim() }) : null,
      `Platform: ${navigator.platform}`,
    ]
      .filter(Boolean)
      .join("\n");
    const url =
      `${FEEDBACK_REPO}?title=${encodeURIComponent(brief.trim())}` +
      `&body=${encodeURIComponent(body)}`;
    try {
      if (!url.startsWith("https://github.com/")) {
        throw new Error("Invalid feedback URL.");
      }
      await openUrl(url);
      onClose();
    } catch {
      if (url.startsWith("https://github.com/")) {
        window.open(url, "_blank");
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-border-strong bg-bg-secondary shadow-2xl shadow-black/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-border px-4 py-3">
          <img src={logo} alt="" className="mt-0.5 h-8 w-8 object-contain" />
          <div className="min-w-0 flex-1">
            <h2 id="feedback-title" className="text-[15px] font-semibold text-text-strong">
              {t("feedback.title")}
            </h2>
            <p className="mt-0.5 text-[12px] text-text-muted">{t("feedback.desc")}</p>
          </div>
          <button
            type="button"
            className="rounded px-1.5 text-[16px] leading-none text-text-subtle hover:bg-surface hover:text-text-strong"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            ×
          </button>
        </div>
        <div className="space-y-3 px-4 py-3">
          <Field label={t("feedback.brief")}>
            <input
              autoFocus
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              className="h-9 w-full rounded border border-border-strong bg-bg-deep px-3 text-[13px] text-text-strong outline-none placeholder:text-text-subtle focus:border-accent"
            />
          </Field>
          <Field label={t("feedback.details")}>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={5}
              className="w-full resize-y rounded border border-border-strong bg-bg-deep px-3 py-2 text-[13px] text-text-strong outline-none placeholder:text-text-subtle focus:border-accent"
            />
          </Field>
          <Field label={t("feedback.email")}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-9 w-full rounded border border-border-strong bg-bg-deep px-3 text-[13px] text-text-strong outline-none placeholder:text-text-subtle focus:border-accent"
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded border border-border-strong px-4 text-[12px] text-text hover:bg-surface"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={!canSend || busy}
            onClick={() => void send()}
            className="h-8 rounded border border-accent bg-accent/20 px-4 text-[12px] font-medium text-text-strong hover:bg-accent/30 disabled:opacity-40"
          >
            {t("feedback.send")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-[11px] font-medium text-text-muted">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}
