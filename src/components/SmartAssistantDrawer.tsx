import {
  FormEvent,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  useCallback,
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
  hiddenWhenTyping?: boolean;
  onSignIn?: () => Promise<void>;
  onOpen: () => void;
  onClose: () => void;
}

interface FabDockPosition {
  side: 'left' | 'right';
  /** Distance from the bottom edge in px (clamped inside safe viewport bounds). */
  bottomPx: number;
}

const SESSION_STORAGE_KEY = 'strength_fitness_smart_assistant_v1';
const DRAFT_STORAGE_KEY = 'strength_fitness_smart_assistant_draft_v1';
const FAB_POS_STORAGE_KEY = 'strength_fitness_assistant_pos_v1';
const FAB_EDGE_MARGIN = 12;
const FAB_TOP_MARGIN = 72;
const FAB_MOBILE_BOTTOM_MIN = 88;
const FAB_DESKTOP_BOTTOM_MIN = 20;

function getFabBottomMin(width: number): number {
  return width < 768 ? FAB_MOBILE_BOTTOM_MIN : FAB_DESKTOP_BOTTOM_MIN;
}

function clampFabBottom(bottomPx: number, viewportWidth: number, viewportHeight: number, fabHeight: number): number {
  const minBottom = getFabBottomMin(viewportWidth);
  const maxBottom = Math.max(minBottom, viewportHeight - FAB_TOP_MARGIN - fabHeight);
  return Math.round(Math.min(maxBottom, Math.max(minBottom, bottomPx)));
}

function loadFabPosition(lang: Language): FabDockPosition {
  const defaultSide: 'left' | 'right' = lang === 'ar' ? 'left' : 'right';
  const defaultBottom =
    typeof window !== 'undefined' && window.innerWidth >= 768 ? 24 : 92;
  try {
    const raw = localStorage.getItem(FAB_POS_STORAGE_KEY);
    if (!raw) return { side: defaultSide, bottomPx: defaultBottom };
    const parsed = JSON.parse(raw) as Partial<FabDockPosition>;
    const side =
      parsed.side === 'left' || parsed.side === 'right'
        ? parsed.side
        : defaultSide;
    const bottomPx =
      typeof parsed.bottomPx === 'number' && Number.isFinite(parsed.bottomPx)
        ? parsed.bottomPx
        : defaultBottom;
    return { side, bottomPx };
  } catch {
    return { side: defaultSide, bottomPx: defaultBottom };
  }
}

function saveFabPosition(pos: FabDockPosition): void {
  try {
    localStorage.setItem(FAB_POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {
    // Ignore storage quota errors
  }
}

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
  hiddenWhenTyping = false,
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
  const [fabPos, setFabPos] = useState<FabDockPosition>(() => loadFabPosition(lang));
  const [dragCoords, setDragCoords] = useState<{ left: number; top: number } | null>(null);
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    fabWidth: number;
    fabHeight: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input, isOpen]);

  // Soften the floating button subtly while scrolling so underlying content stays readable
  useEffect(() => {
    if (isOpen) return;
    const onScroll = () => {
      setIsScrolling(true);
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = window.setTimeout(() => {
        setIsScrolling(false);
        scrollTimerRef.current = null;
      }, 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, [isOpen]);

  // Keep docked button inside viewport bounds on resize / orientation change
  useEffect(() => {
    const onResize = () => {
      const fabHeight = fabRef.current?.offsetHeight ?? 48;
      setFabPos((prev) => {
        const clamped = clampFabBottom(
          prev.bottomPx,
          window.innerWidth,
          window.innerHeight,
          fabHeight
        );
        return clamped === prev.bottomPx ? prev : { ...prev, bottomPx: clamped };
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleFabPointerDown = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = fabRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: rect.left,
      originTop: rect.top,
      fabWidth: rect.width,
      fabHeight: rect.height,
      moved: false,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  }, []);

  const handleFabPointerMove = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    const minLeft = FAB_EDGE_MARGIN;
    const maxLeft = Math.max(minLeft, window.innerWidth - drag.fabWidth - FAB_EDGE_MARGIN);
    const minTop = FAB_TOP_MARGIN;
    const minBottom = getFabBottomMin(window.innerWidth);
    const maxTop = Math.max(minTop, window.innerHeight - drag.fabHeight - minBottom);
    const left = Math.min(maxLeft, Math.max(minLeft, drag.originLeft + dx));
    const top = Math.min(maxTop, Math.max(minTop, drag.originTop + dy));
    setDragCoords({ left, top });
  }, []);

  const finishFabDrag = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    try {
      fabRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
    if (!drag.moved) return;
    suppressClickRef.current = true;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const finalCenterX = drag.originLeft + dx + drag.fabWidth / 2;
    const side: 'left' | 'right' =
      finalCenterX < window.innerWidth / 2 ? 'left' : 'right';
    const rawBottom = window.innerHeight - (drag.originTop + dy + drag.fabHeight);
    const nextPos: FabDockPosition = {
      side,
      bottomPx: clampFabBottom(
        rawBottom,
        window.innerWidth,
        window.innerHeight,
        drag.fabHeight
      ),
    };
    setDragCoords(null);
    setFabPos(nextPos);
    saveFabPosition(nextPos);
  }, []);

  const handleFabClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onOpen();
  }, [onOpen]);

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
      {/* Floating, Draggable, Translucent Liquid Glass Quick-Access Button */}
      {!isOpen && (
        <button
          ref={fabRef}
          type="button"
          onClick={handleFabClick}
          onPointerDown={handleFabPointerDown}
          onPointerMove={handleFabPointerMove}
          onPointerUp={finishFabDrag}
          onPointerCancel={finishFabDrag}
          aria-label={t.fabLabel}
          title={t.fabLabel}
          style={
            dragCoords
              ? {
                  left: `${dragCoords.left}px`,
                  top: `${dragCoords.top}px`,
                  touchAction: 'none',
                }
              : {
                  [fabPos.side]: `${FAB_EDGE_MARGIN}px`,
                  bottom: `max(${fabPos.bottomPx}px, calc(${fabPos.bottomPx}px + env(safe-area-inset-bottom) - 12px))`,
                  touchAction: 'none',
                }
          }
          className={`fixed z-40 h-12 w-12 sm:w-auto sm:px-4 rounded-full border lg-assistant-fab inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold select-none cursor-grab active:cursor-grabbing ${
            dragCoords
              ? 'scale-105 opacity-90'
              : hiddenWhenTyping
              ? 'opacity-0 pointer-events-none scale-75 transition-all duration-150'
              : isScrolling
              ? 'opacity-40 scale-95 transition-all duration-200'
              : 'opacity-82 hover:opacity-100 hover:scale-[1.03] active:scale-95 transition-all duration-200'
          }`}
        >
          <Sparkles className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">{t.fabLabel}</span>
        </button>
      )}

      {/* Assistant Dialog — Liquid Glass */}
      {isOpen && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/30 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="smart-assistant-title"
            className="animate-modal-pop w-full sm:max-w-2xl h-[88dvh] sm:h-[82dvh] rounded-t-[2rem] sm:rounded-[1.75rem] border dm-modal flex flex-col overflow-hidden"
          >
            {/* Header */}
            <header className="px-4 sm:px-5 py-3.5 border-b dm-divider space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl lg-tab-active border border-teal-500/25 text-teal-700 dark:text-teal-200 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h2
                    id="smart-assistant-title"
                    className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug"
                  >
                    {t.title}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClear}
                      title={t.newChatBtn}
                      aria-label={t.newChatBtn}
                      className="pressable min-h-[44px] min-w-[44px] sm:px-3 rounded-xl border dm-btn-secondary text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.newChatBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={t.closeBtn}
                    className="pressable min-h-[44px] min-w-[44px] rounded-xl border dm-btn-secondary text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.subtitle}
              </p>
            </header>

            {/* Web Search Toggle Bar */}
            <div className="px-4 sm:px-5 py-0.5 border-b dm-divider bg-white/25 dark:bg-white/[0.03] flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={useWebSearch}
                onClick={() => setUseWebSearch((prev) => !prev)}
                className="min-h-[44px] w-full flex items-center justify-between gap-3 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-xl"
              >
                <span className="inline-flex items-center gap-2">
                  <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>{t.webSearchLabel}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                    useWebSearch
                      ? 'bg-teal-600 border-teal-500/80'
                      : 'bg-slate-300/70 dark:bg-slate-700/80 border-slate-400/50 dark:border-slate-600/80'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      useWebSearch
                        ? 'ltr:translate-x-[22px] rtl:-translate-x-[22px]'
                        : 'ltr:translate-x-1 rtl:-translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* Sign-in Prompt Banner if not authenticated */}
            {!firebaseUser && onSignIn && (
              <div className="px-4 sm:px-5 py-3 border-b border-amber-500/25 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {t.signInPromptTitle}
                  </p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300">
                    {t.signInPromptBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleInlineSignIn()}
                  className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900/90 dark:bg-white/90 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-sm"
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
                  <div className="rounded-2xl border dm-block p-4 space-y-1.5">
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
                        className="pressable min-h-[48px] text-start rounded-2xl border dm-block-interactive px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 transition-colors"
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
                          ? 'bg-teal-600/90 dark:bg-teal-500/85 lg-primary-glow text-white'
                          : 'border dm-block text-slate-800 dark:text-slate-100 space-y-2.5'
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
                            <div className="pt-2.5 border-t dm-divider space-y-1.5">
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
                                    className="pressable min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border dm-btn-secondary px-3 py-2 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline max-w-full"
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
                  <div className="w-full max-w-[82%] rounded-2xl border dm-block px-4 py-3.5 space-y-2 animate-pulse">
                    <div className="h-3.5 w-3/4 rounded bg-slate-300/60 dark:bg-white/15" />
                    <div className="h-3.5 w-11/12 rounded bg-slate-300/45 dark:bg-white/10" />
                    <div className="h-3.5 w-1/2 rounded bg-slate-300/45 dark:bg-white/10" />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-200 leading-relaxed">
                    {errorMsg}
                  </p>
                  {messages[messages.length - 1]?.role === 'user' && (
                    <button
                      type="button"
                      onClick={handleRetryLast}
                      className="pressable self-end sm:self-auto shrink-0 min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      {t.errors.retryBtn}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Composer — Frosted Liquid Glass */}
            <form
              onSubmit={handleSubmit}
              className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t dm-divider bg-white/40 dark:bg-white/[0.04] flex items-end gap-2 shrink-0"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={1500}
                placeholder={t.inputPlaceholder}
                className="min-w-0 flex-1 min-h-[46px] max-h-32 px-3.5 py-2.5 leading-snug rounded-2xl border dm-input text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 resize-none overflow-y-auto focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="pressable lg-primary-glow min-h-[46px] px-4 py-2.5 rounded-2xl bg-teal-600/95 hover:bg-teal-600 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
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
