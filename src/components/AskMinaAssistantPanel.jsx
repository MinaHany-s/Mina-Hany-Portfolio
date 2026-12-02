import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

const ALLOWED_LINKS = new Set([
  'https://github.com/MinaHany-s',
  'https://www.linkedin.com/in/mina--hany/',
  'mailto:minahany0001@gmail.com',
  'https://github.com/MinaHany-s/NOTELY',
  'https://github.com/MinaHany-s/NOTELY-WEBSITE',
  'https://notelyy-drab.vercel.app/',
  'https://notely-five-pied.vercel.app/',
  'https://github.com/MinaHany-s/Cinemato',
  'https://cinemato-five.vercel.app/',
  'https://github.com/MinaHany-s/Quiz-app',
  'https://quiz-app-phi-one.vercel.app/',
]);

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() || `message-${Date.now()}-${Math.random()}`;
}

function SafeAnchor({ href, children }) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return <span>{children}</span>;
  }

  if (!['http:', 'https:', 'mailto:'].includes(url.protocol) || !ALLOWED_LINKS.has(url.href)) {
    return <span>{children}</span>;
  }

  const external = url.protocol === 'http:' || url.protocol === 'https:';
  return <a
    href={url.href}
    target={external ? '_blank' : undefined}
    rel={external ? 'noopener noreferrer' : undefined}
  >{children}</a>;
}

function MarkdownMessage({ content }) {
  return <ReactMarkdown components={{ a: SafeAnchor }}>{content}</ReactMarkdown>;
}

export default function AskMinaAssistantPanel({ copy, language, open, onClose }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [followUpTopic, setFollowUpTopic] = useState(null);
  const controllerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const messagesRef = useRef(null);
  const endRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const isRtl = language === 'ar';

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !messagesRef.current) return undefined;
    const frame = requestAnimationFrame(() => {
      endRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'end',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, pending, error, open, reduceMotion]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const clearConversation = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setMessages([]);
    setDraft('');
    setPending(false);
    setError('');
    setFollowUpTopic(null);
  };

  const sendMessage = async (value) => {
    const content = value.trim();
    if (!content || controllerRef.current) return;

    const nextMessages = [...messages, { id: createMessageId(), role: 'user', content }];
    const controller = new AbortController();
    controllerRef.current = controller;
    setMessages(nextMessages);
    setDraft('');
    setPending(true);
    setError('');
    setFollowUpTopic(null);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          messages: nextMessages.slice(-6).map(({ role, content: messageContent }) => ({
            role,
            content: messageContent,
          })),
        }),
        signal: controller.signal,
      });
      let payload;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const requestError = new Error('Assistant request failed.');
        requestError.status = response.status;
        throw requestError;
      }
      if (typeof payload?.reply !== 'string' || !payload.reply.trim()) {
        const responseError = new Error('Assistant returned an invalid response.');
        responseError.status = 502;
        throw responseError;
      }

      setMessages((current) => [
        ...current,
        { id: createMessageId(), role: 'assistant', content: payload.reply },
      ]);
      setFollowUpTopic(
        Object.hasOwn(copy.followUps, payload.topic) ? payload.topic : 'general',
      );
    } catch (requestError) {
      if (requestError?.name === 'AbortError') return;
      setDraft(content);
      if (requestError?.status === 429) setError(copy.errors.rateLimit);
      else if (requestError?.status === 503) setError(copy.errors.unavailable);
      else setError(copy.errors.generic);
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setPending(false);
      }
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    void sendMessage(draft);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage(draft);
    }
  };

  const visibleSuggestions = messages.length === 0
    ? copy.suggestedQuestions
    : copy.followUps[followUpTopic] || [];

  return <AnimatePresence>
    {open && <motion.aside
      className="ask-mina-panel"
      role="dialog"
      aria-label={copy.description}
      aria-modal="false"
      dir={isRtl ? 'rtl' : 'ltr'}
      initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.985 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: 'easeOut' }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <header className="ask-mina-header">
        <div className="ask-mina-heading">
          <span className="ask-mina-heading-icon"><Sparkles size={17} aria-hidden="true" /></span>
          <div>
            <h2>{copy.name}</h2>
            <p>{copy.description}</p>
          </div>
        </div>
        <div className="ask-mina-header-actions">
          <button type="button" onClick={clearConversation} aria-label={copy.clear} title={copy.clear}>
            <RotateCcw size={17} aria-hidden="true" />
          </button>
          <button type="button" ref={closeButtonRef} onClick={onClose} aria-label={copy.close} title={copy.close}>
            <X size={19} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="ask-mina-chat-body">
        <div className="ask-mina-messages" role="log" aria-label={copy.conversation} aria-live="polite" aria-relevant="additions">
          <article className="ask-mina-message ask-mina-message-assistant">
            <div className="ask-mina-message-bubble" dir="auto">
              <MarkdownMessage content={copy.greeting} />
            </div>
          </article>
          {messages.map((message) => <article
            className={`ask-mina-message ask-mina-message-${message.role}`}
            key={message.id}
          >
            <div className="ask-mina-message-bubble" dir="auto">
              <MarkdownMessage content={message.content} />
            </div>
          </article>)}
          {pending && <div className="ask-mina-typing" role="status" aria-live="polite">
            <span className="ask-mina-typing-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>{copy.thinking}</span>
          </div>}
          {error && <p className="ask-mina-error" role="alert">{error}</p>}
          <div ref={endRef} />
        </div>

        {visibleSuggestions.length > 0 && !pending && <div className="ask-mina-suggestions">
          <p>{copy.suggestionsLabel}</p>
          <div>
            {visibleSuggestions.map((suggestion) => {
              const label = typeof suggestion === 'string' ? suggestion : suggestion.label;
              const prompt = typeof suggestion === 'string' ? suggestion : suggestion.prompt;
              return <button
                type="button"
                key={label}
                onClick={() => void sendMessage(prompt)}
                disabled={pending}
              >{label}</button>;
            })}
          </div>
        </div>}
      </div>

      <form className="ask-mina-compose" onSubmit={handleSubmit}>
        <label className="ask-mina-visually-hidden" htmlFor="ask-mina-input">{copy.inputLabel}</label>
        <textarea
          id="ask-mina-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={copy.placeholder}
          maxLength={1200}
          rows={1}
          aria-label={copy.inputLabel}
          disabled={pending}
        />
        <button type="submit" aria-label={copy.send} title={copy.send} disabled={!draft.trim() || pending}>
          <ArrowUp size={19} aria-hidden="true" />
        </button>
      </form>
      <p className="ask-mina-footnote">{copy.note}</p>
    </motion.aside>}
  </AnimatePresence>;
}
