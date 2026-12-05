"use client";

import { useState, useTransition, type FormEvent } from "react";

import { useLocale } from "@/components/locale/LocaleProvider";
import { t } from "@/lib/messages";

const baseInputClass =
  "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-body text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200/60";

const invalidInputClass = "border-red-400 focus:border-red-500 focus:ring-red-200/60";

type OrderFeedbackFormProps = {
  orderId: string;
  /** POS pickup without name/phone on the order. */
  askOptionalContact: boolean;
};

type SubmitState = "idle" | "success";

export function OrderFeedbackForm({ orderId, askOptionalContact }: OrderFeedbackFormProps) {
  const locale = useLocale();
  const [feedbackText, setFeedbackText] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [textError, setTextError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [isPending, startTransition] = useTransition();

  if (submitState === "success") {
    return (
      <section
        className="rounded-3xl bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)]"
        aria-live="polite"
      >
        <p className="text-body font-medium text-brand">{t(locale, "success.feedback.thanks")}</p>
      </section>
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || submitState === "success") return;

    const trimmed = feedbackText.trim();
    if (!trimmed) {
      setTextError(t(locale, "validation.required"));
      setFormError(null);
      return;
    }

    setTextError(null);
    setFormError(null);

    startTransition(async () => {
      try {
        const body: Record<string, string> = { feedbackText: trimmed };
        if (askOptionalContact) {
          const name = customerName.trim();
          const phone = customerPhone.trim();
          if (name) body.customerName = name;
          if (phone) body.customerPhone = phone;
        }

        const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/feedback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          try {
            const payload = (await response.json()) as { error?: string };
            if (payload.error === "feedback_required") {
              setTextError(t(locale, "validation.required"));
              setFormError(null);
              return;
            }
          } catch {
            // keep generic message
          }
          setFormError(t(locale, "success.feedback.error"));
          return;
        }

        setSubmitState("success");
      } catch {
        setFormError(t(locale, "common.networkError"));
      }
    });
  }

  return (
    <section
      className="rounded-3xl bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)]"
      aria-labelledby="order-feedback-heading"
    >
      <h2
        id="order-feedback-heading"
        className="text-heading-sm font-semibold text-foreground"
      >
        {t(locale, "success.feedback.title")}
      </h2>
      <p className="text-body mt-2 leading-6 text-slate-600">
        {t(locale, "success.feedback.subtitle")}
      </p>

      <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
        {askOptionalContact ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="sr-only" htmlFor="order-feedback-name">
                {t(locale, "success.feedback.name")}
              </label>
              <input
                id="order-feedback-name"
                name="customerName"
                type="text"
                autoComplete="name"
                className={baseInputClass}
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                placeholder={t(locale, "success.feedback.name")}
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <label className="sr-only" htmlFor="order-feedback-phone">
                {t(locale, "success.feedback.phone")}
              </label>
              <input
                id="order-feedback-phone"
                name="customerPhone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                className={baseInputClass}
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
                placeholder={t(locale, "success.feedback.phone")}
                disabled={isPending}
              />
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <label className="sr-only" htmlFor="order-feedback-text">
            {t(locale, "success.feedback.placeholder")}
          </label>
          <textarea
            id="order-feedback-text"
            name="feedbackText"
            required
            rows={4}
            aria-required="true"
            aria-invalid={textError ? true : undefined}
            aria-describedby={textError ? "order-feedback-text-error" : undefined}
            className={`${baseInputClass} ${textError ? invalidInputClass : ""}`}
            value={feedbackText}
            onChange={(event) => {
              setFeedbackText(event.target.value);
              if (textError) setTextError(null);
            }}
            placeholder={t(locale, "success.feedback.placeholder")}
            disabled={isPending}
          />
          {textError ? (
            <p id="order-feedback-text-error" className="text-caption text-red-700">
              {textError}
            </p>
          ) : null}
        </div>

        {formError ? (
          <p className="text-caption text-red-700" role="alert">
            {formError}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-brand px-4 py-3 text-body font-semibold text-white transition hover:bg-brand-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending
            ? t(locale, "success.feedback.sending")
            : t(locale, "success.feedback.submit")}
        </button>
      </form>
    </section>
  );
}
