"use client";

// The contact form posts to the site's own Worker (/api/_site/contact), which
// stores the message in the site's D1 database and answers whether it was
// kept. Validation runs here so a missing field names itself beside the field
// (native popups are off); the status line announces the outcome politely to
// screen readers.

import { useState, type FormEvent } from "react";
import type { ContactStrings } from "@/lib/ui-strings";

type Status = "idle" | "sending" | "sent" | "error";
type Gaps = { email?: boolean; topic?: boolean; message?: boolean };

export default function ContactForm({ strings }: { strings: ContactStrings }) {
  const [status, setStatus] = useState<Status>("idle");
  const [note, setNote] = useState("");
  const [gaps, setGaps] = useState<Gaps>({});

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = ((data.get("email") as string | null) ?? "").trim();
    const topic = ((data.get("topic") as string | null) ?? "").trim();
    const message = ((data.get("message") as string | null) ?? "").trim();

    const missing: Gaps = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.email = true;
    if (!topic) missing.topic = true;
    if (message.length < 1) missing.message = true;
    setGaps(missing);
    if (missing.email || missing.topic || missing.message) {
      setStatus("error");
      setNote(
        missing.message ? strings.errMessage : missing.email ? strings.errEmail : strings.errTopic
      );
      return;
    }

    setStatus("sending");
    setNote(strings.sending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, topic, message, path: location.pathname }),
      });
      const out = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (response.ok && out.ok) {
        setStatus("sent");
        setNote(strings.sent);
        setGaps({});
        form.reset();
      } else {
        setStatus("error");
        setNote(out.error ?? strings.error);
      }
    } catch {
      setStatus("error");
      setNote(strings.error);
    }
  };

  return (
    <form className="contact-form" data-shipsite-contact noValidate onSubmit={submit}>
      <div className="form-field">
        <label htmlFor="contact-email">{strings.emailLabel}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={gaps.email || undefined}
          aria-describedby={gaps.email ? "contact-email-error" : "contact-email-hint"}
        />
        {gaps.email ? (
          <p className="form-error" id="contact-email-error">
            {strings.errEmail}
          </p>
        ) : (
          <p className="form-hint" id="contact-email-hint">
            {strings.emailHint}
          </p>
        )}
      </div>
      <div className="form-field">
        <label htmlFor="contact-topic">{strings.topicLabel}</label>
        <div className="select-wrap">
          <select
            id="contact-topic"
            name="topic"
            defaultValue=""
            aria-invalid={gaps.topic || undefined}
          >
            <option value="" disabled>
              {strings.topicPlaceholder}
            </option>
            <option value="face">{strings.topicOptions.face}</option>
            <option value="option">{strings.topicOptions.option}</option>
            <option value="billing">{strings.topicOptions.billing}</option>
            <option value="privacy">{strings.topicOptions.privacy}</option>
          </select>
        </div>
        {gaps.topic ? (
          <p className="form-error" id="contact-topic-error">
            {strings.errTopic}
          </p>
        ) : null}
      </div>
      <div className="form-field">
        <label htmlFor="contact-message">{strings.messageLabel}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          aria-invalid={gaps.message || undefined}
        />
        {gaps.message ? (
          <p className="form-error" id="contact-message-error">
            {strings.errMessage}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        className="btn-primary"
        disabled={status === "sending"}
        aria-busy={status === "sending" || undefined}
      >
        {status === "sending" ? strings.sending : strings.send}
      </button>
      <p
        className={`form-status${status === "sent" ? " is-ok" : ""}${status === "error" ? " is-error" : ""}`}
        data-shipsite-status
        role="status"
        aria-live="polite"
      >
        {note}
      </p>
    </form>
  );
}
