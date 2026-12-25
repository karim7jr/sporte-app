import {
  FormEvent,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { User } from 'firebase/auth';
import {
  ExternalLink,
  Globe,
  LogIn,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { getOptionalFirebaseIdToken } from '../domain/monetization';
import { Language } from '../domain/types';
import { getFriendlyAuthError } from '../firebase/authMessages';

interface GroundingSource {
  title: string;
  uri: string;
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: GroundingSource[];
  webSearchFallback?: boolean;
}

interface SmartAssistantDrawerProps {
  lang: Language;
  isOpen: boolean;
  firebaseUser?: User | null;
  onSignIn?: () => Promise<void>;
  onOpen: () => void;
  onClose: () => void;
}

const SESSION_STORAGE_KEY = 'strength_fitness_smart_assistant_v1';
const DRAFT_STORAGE_KEY = 'strength_fitness_smart_assistant_draft_v1';

function loadSessionDraft(): string {
  try {
    return sessionStorage.getItem(DRAFT_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadSessionMessages(): AssistantMessage[] {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AssistantMessage =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.role === 'user' || item.role === 'model') &&
        typeof item.text === 'string' &&
        typeof item.id === 'string'
    );
  } catch {
    return [];
  }
}

export function SmartAssistantDrawer({
  lang,
  isOpen,
  firebaseUser = null,
  onSignIn,
  onOpen,
  onClose,
}: SmartAssistantDrawerProps) {
  const t = getStrings(lang).assistant;
  const [messages, setMessages] = useState<AssistantMessage[]>(() =>
    loadSessionMessages()
  );
  const [input, setInput] = useState<string>(() => loadSessionDraft());
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(messages.slice(-20))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      if (input) {
        sessionStorage.setItem(DRAFT_STORAGE_KEY, input);
      } else {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [input]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [isOpen, messages, loading]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (firebaseUser) {
      setErrorMsg((prev) => (prev === t.errors.signInRequired ? null : prev));
    }
  }, [firebaseUser, t.errors.signInRequired]);

  const handleInlineSignIn = async () => {
    if (!onSignIn) return;
    setErrorMsg(null);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(
        getFriendlyAuthError(err, getStrings(lang).coach.errors, 'signin')
      );
    }
  };

  const sendPrompt = async (
    rawText: string,
    overrideMessages?: AssistantMessage[]
  ) => {
    const clean = rawText.trim();
    if (!clean || loading || sendingRef.current) return;
    if (clean.length > 1500) {
      setErrorMsg(t.errors.messageTooLong);
      return;
    }

    sendingRef.current = true;
    try {
      const token = await getOptionalFirebaseIdToken();
      if (!token) {
        setErrorMsg(t.errors.signInRequired);
        sendingRef.current = false;
        return;
      }

      const baseMessages = overrideMessages ?? messages;
      const nextUserMsg: AssistantMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: clean,
      };
      const conversation = [...baseMessages, nextUserMsg];

      setMessages(conversation);
      if (!overrideMessages) {
        setInput('');
      }
      setErrorMsg(null);
      setLoading(true);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          lang,
          useWebSearch,
          messages: conversation.slice(-10).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const rawText = await response.text();
      let payload: {
        reply?: string;
        sources?: GroundingSource[];
        webSearchFallback?: boolean;
        errorCode?: string;
        error?: string;
        details?: string;
      } = {};
      if (rawText.trim()) {
        try {
          payload = JSON.parse(rawText) as typeof payload;
        } catch {
          payload = {};
        }
      }

      if (!response.ok) {
        const detail =
          (typeof payload.details === 'string' && payload.details.trim()) ||
          (typeof payload.error === 'string' && payload.error.trim()) ||
          undefined;

        if (payload.errorCode === 'DAILY_QUOTA_EXCEEDED') {
          setErrorMsg(t.errors.dailyQuotaReached);
        } else if (payload.errorCode === 'HOURLY_RATE_LIMITED') {
          setErrorMsg(detail || t.errors.rateLimit);
        } else if (payload.errorCode === 'MESSAGE_TOO_LONG') {
          setErrorMsg(t.errors.messageTooLong);
        } else if (
          payload.errorCode === 'AUTH_REQUIRED' ||
          payload.errorCode === 'INVALID_AUTH_TOKEN' ||
          payload.errorCode === 'AUTH_TOKEN_EXPIRED' ||
          payload.errorCode === 'EMAIL_NOT_VERIFIED' ||
          response.status === 401
        ) {
          setErrorMsg(t.errors.signInRequired);
        } else if (payload.errorCode === 'MISSING_API_KEY') {
          setErrorMsg(t.errors.missingKey);
        } else if (payload.errorCode === 'API_KEY_INVALID') {
          setErrorMsg(detail ? t.errors.serverError(response.status, detail) : t.errors.invalidKey);
        } else if (payload.errorCode === 'MODEL_NOT_FOUND') {
          setErrorMsg(detail ? t.errors.serverError(response.status, detail) : t.errors.modelNotFound);
        } else if (
          payload.errorCode === 'RATE_LIMITED' ||
          response.status === 429
        ) {
          setErrorMsg(detail ? t.errors.serverError(429, detail) : t.errors.rateLimit);
        } else if (
          payload.errorCode === 'UPSTREAM_TIMEOUT' ||
          response.status === 504
        ) {
          setErrorMsg(detail ? t.errors.serverError(504, detail) : t.errors.timeout);
        } else if (
          payload.errorCode === 'INVALID_REQUEST' ||
          payload.errorCode === 'INVALID_JSON' ||
          response.status === 400
        ) {
          setErrorMsg(detail ? t.errors.serverError(400, detail) : t.errors.invalidRequest);
        } else if (payload.errorCode === 'EMPTY_RESPONSE') {
          setErrorMsg(t.errors.emptyResponse);
        } else if (response.status === 404) {
          setErrorMsg(detail ? t.errors.serverError(404, detail) : t.errors.endpointNotFound);
        } else {
          setErrorMsg(t.errors.serverError(response.status, detail));
        }
        return;
      }

      const replyText = (payload.reply ?? '').trim();
      if (!replyText) {
        setErrorMsg(t.errors.emptyResponse);
        return;
      }

      const botMsg: AssistantMessage = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'model',
        text: replyText,
        sources: Array.isArray(payload.sources) ? payload.sources : undefined,
        webSearchFallback: payload.webSearchFallback === true,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorMsg(t.errors.network);
    } finally {
      sendingRef.current = false;
      setLoading(false);
    }
    } catch (outerErr) {
      sendingRef.current = false;
      setLoading(false);
      if (outerErr instanceof Error && outerErr.name === 'AbortError') return;
      setErrorMsg(t.errors.network);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setLoading(false);
    setErrorMsg(null);
    setMessages([]);
    setInput('');
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleRetryLast = () => {
    if (loading || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last.role !== 'user') return;
    void sendPrompt(last.text, messages.slice(0, -1));
  };

  return (
    <>
      {/* Persistent Quick-Access Floating Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={t.fabLabel}
          className="fixed bottom-20 md:bottom-6 end-3 sm:end-6 z-40 min-h-[44px] sm:min-h-[48px] px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-600 text-white shadow-lg border border-white/10 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold transition-all"
        >
          <Sparkles className="w-4 h-4 text-teal-300 dark:text-white shrink-0" />
          <span>{t.fabLabel}</span>
        </button>
      )}

      {/* Assistant Dialog */}
      {isOpen && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="smart-assistant-title"
            className="animate-modal-pop w-full sm:max-w-2xl h-[88dvh] sm:h-[82dvh] rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white dm-modal shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <header className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dm-divider flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h2
                    id="smart-assistant-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-50 truncate"
                  >
                    {t.title}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.subtitle}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    title={t.newChatBtn}
                    aria-label={t.newChatBtn}
                    className="min-h-[44px] min-w-[44px] sm:px-3 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.newChatBtn}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.closeBtn}
                  className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Web Search Toggle Bar */}
            <div className="px-4 sm:px-5 py-1 border-b border-slate-100 dm-divider bg-slate-50/70 dark:bg-[#0f1622] flex items-center justify-between gap-3 shrink-0">
              <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useWebSearch}
                  onChange={(e) => setUseWebSearch(e.target.checked)}
                  className="w-6 h-6 rounded accent-teal-600"
                />
                <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>{t.webSearchLabel}</span>
              </label>
            </div>

            {/* Sign-in Prompt Banner if not authenticated */}
            {!firebaseUser && onSignIn && (
              <div className="px-4 sm:px-5 py-3 border-b border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {t.signInPromptTitle}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {t.signInPromptBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleInlineSignIn()}
                  className="pressable min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.signInBtn}</span>
                </button>
              </div>
            )}

            {/* Messages Thread */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4"
            >
              {messages.length === 0 ? (
                <div className="space-y-4 py-2">
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 dm-block p-4 space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.emptyTitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t.emptyBody}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {t.quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendPrompt(prompt)}
                        className="min-h-[48px] text-start rounded-xl border border-slate-200 bg-white dm-card hover:border-teal-400 dark:hover:border-teal-600 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-teal-700 text-white'
                          : 'border border-slate-200 bg-slate-50 dm-block text-slate-800 dark:text-slate-100 space-y-2.5'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <>
                          <FormattedAssistantText text={msg.text} />
                          {msg.webSearchFallback && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {t.webSearchFallbackNote}
                            </p>
                          )}
                          {msg.sources && msg.sources.length > 0 && (
                            <div className="pt-2.5 border-t border-slate-200/80 dm-divider space-y-1.5">
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {t.sourcesLabel}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {msg.sources.map((src) => (
                                  <a
                                    key={src.uri}
                                    href={src.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#2a384f] bg-white dark:bg-[#0f1622] px-3 py-2 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline max-w-full"
                                  >
                                    <span className="truncate max-w-[180px]">
                                      {src.title}
                                    </span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}

              {loading && (
                <div className="flex justify-start" aria-busy="true" aria-label={t.thinking}>
                  <div className="w-full max-w-[82%] rounded-2xl border border-slate-200 bg-slate-50 dm-block px-4 py-3.5 space-y-2 animate-pulse">
                    <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-3.5 w-11/12 rounded bg-slate-200/80 dark:bg-slate-800" />
                    <div className="h-3.5 w-1/2 rounded bg-slate-200/80 dark:bg-slate-800" />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-200">
                    {errorMsg}
                  </p>
                  {messages[messages.length - 1]?.role === 'user' && (
                    <button
                      type="button"
                      onClick={handleRetryLast}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                    >
                      {t.errors.retryBtn}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 dm-divider bg-white dark:bg-[#111824] flex items-end gap-2 shrink-0"
            >
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={1500}
                placeholder={t.inputPlaceholder}
                className="min-w-0 flex-1 min-h-[44px] max-h-32 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Send className="w-4 h-4 rtl:rotate-180" />
                <span>{t.sendBtn}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Safely renders assistant line breaks, bullet items, and **bold** inline segments
 * as React nodes without raw HTML injection.
 */
function FormattedAssistantText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);

  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        const bulletMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 ps-1">
              <span className="text-teal-600 dark:text-teal-400 font-bold leading-relaxed">
                •
              </span>
              <span className="flex-1">{renderBoldInline(bulletMatch[1])}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderBoldInline(line)}
          </p>
        );
      })}
    </div>
  );
}

function renderBoldInline(segment: string): ReactNode[] {
  const parts = segment.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}
