import React from 'react';
import { ValidationError, useForm } from '@formspree/react';
import { ArrowUpRight, LoaderCircle } from 'lucide-react';

export default function ContactForm({ copy }) {
  const [state, handleSubmit] = useForm('xnpdwowv');

  return <form className="contact-form" onSubmit={handleSubmit} aria-busy={state.submitting} aria-label={copy.contact.formLabel}>
    <label htmlFor="contact-name">{copy.contact.name}
      <input id="contact-name" name="name" type="text" autoComplete="name" required minLength={2} />
      <ValidationError className="contact-field-error" field="name" errors={state.errors} />
    </label>
    <label htmlFor="contact-email">{copy.contact.email}
      <input id="contact-email" name="email" type="email" autoComplete="email" required />
      <ValidationError className="contact-field-error" field="email" errors={state.errors} />
    </label>
    <label className="contact-field-wide" htmlFor="contact-subject">{copy.contact.subject}
      <input id="contact-subject" name="subject" type="text" required minLength={2} />
      <ValidationError className="contact-field-error" field="subject" errors={state.errors} />
    </label>
    <label className="contact-field-wide" htmlFor="contact-message">{copy.contact.message}
      <textarea id="contact-message" name="message" rows="5" required minLength={8} />
      <ValidationError className="contact-field-error" field="message" errors={state.errors} />
    </label>
    <button className="contact-submit contact-field-wide" type="submit" disabled={state.submitting}>
      {state.submitting
        ? <><LoaderCircle className="contact-spinner" size={16} aria-hidden="true" />{copy.contact.sending}</>
        : <>{copy.contact.submit}<ArrowUpRight size={16} aria-hidden="true" /></>}
    </button>
    {state.succeeded && <p className="contact-status contact-status-success contact-field-wide" role="status" aria-live="polite">{copy.contact.success}</p>}
    {state.errors && !state.succeeded && <p className="contact-status contact-status-error contact-field-wide" role="alert">{copy.contact.error}</p>}
  </form>;
}
