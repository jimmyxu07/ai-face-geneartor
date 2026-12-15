"use client";

// The contact form posts to the site's own Worker (/api/_site/contact), which
// stores the message in the site's D1 database and answers whether it was
// kept. The status line announces the outcome politely to screen readers.

import { useState, type FormEvent } from "react";
import type { ContactStrings } from "@/lib/ui-strings";

type Status = "idle" | "sending" | "sent" | "error";

export default function ContactForm({ strings }: { strings: ContactStrings }) {
  const [status, setStatus] = useState<Status>("idle");
  const [note, setNote] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    setNote(strings.sending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: ((data.get("name") as string | null) ?? "").trim() || undefined,
          email: ((data.get("email") as string | null) ?? "").trim(),
          message: ((data.get("message") as string | null) ?? "").trim(),
        }),
      });
      const out = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (response.ok && out.ok) {
        setStatus("sent");
        setNote(strings.sent);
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
    <form className="contact-form" data-shipsite-contact onSubmit={submit}>
      <h2 className="contact-form-title">{strings.formLabel}</h2>
      <div className="form-field">
        <label htmlFor="contact-name">{strings.nameLabel}</label>
        <input id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="form-field">
        <label htmlFor="contact-email">{strings.emailLabel}</label>
        <input id="contact-email" name="email" type="email" required autoComplete="email" />
        <p className="form-hint">{strings.emailHint}</p>
      </div>
      <div className="form-field">
        <label htmlFor="contact-message">{strings.messageLabel}</label>
        <textarea id="contact-message" name="message" rows={6} required />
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
