import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Copy,
  Headphones,
  Inbox,
  Mail,
  MessageCircle,
  Phone,
  Send,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../domain/appVersion';
import { getStrings } from '../domain/i18n';
import {
  getSupportContactConfig,
  submitGuestSupportTicket,
  SupportTicketCategory,
} from '../domain/monetization';
import { Language } from '../domain/types';
import {
  createFirestoreSupportTicket,
  isDeveloperAdmin,
  listAdminSupportTickets,
  listUserSupportTickets,
  resolveAdminSupportTicket,
  SupportTicketDoc,
} from '../firebase/supportAndGiftsService';
import { clearFormDraft, loadFormDraft, saveFormDraft } from '../utils/digits';

const SUPPORT_DRAFT_KEY = 'sf_support_draft_v1';

interface SupportDraft {
  category: SupportTicketCategory;
  senderName: string;
  contactEmail: string;
  subject: string;
  message: string;
}

interface SupportFieldErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

interface SupportModalProps {
  isOpen: boolean;
  lang: Language;
  firebaseUser: User | null;
  defaultCategory?: SupportTicketCategory;
  defaultSubject?: string;
  onClose: () => void;
}

function formatTicketTime(epochMs: number, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString().slice(0, 16);
  }
}

export function SupportModal({
  isOpen,
  lang,
  firebaseUser,
  defaultCategory = 'billing',
  defaultSubject = '',
  onClose,
}: SupportModalProps) {
  const s = getStrings(lang).support;
  const contactCfg = getSupportContactConfig();
  const isAdmin = isDeveloperAdmin(firebaseUser);

  const [emailCopied, setEmailCopied] = useState(false);
  const emailCopiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (emailCopiedTimerRef.current !== null) {
        window.clearTimeout(emailCopiedTimerRef.current);
      }
    };
  }, []);
  const [category, setCategory] = useState<SupportTicketCategory>(defaultCategory);
  const [senderName, setSenderName] = useState(firebaseUser?.displayName ?? '');
  const [contactEmail, setContactEmail] = useState(firebaseUser?.email ?? '');
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<SupportFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const busyAdminTicketIdsRef = useRef<Set<string>>(new Set());
  const [submittedTicket, setSubmittedTicket] = useState<{
    ticketId: string;
    subject: string;
    message: string;
    category: SupportTicketCategory;
    senderName: string;
    contactEmail: string;
  } | null>(null);

  const [myTickets, setMyTickets] = useState<SupportTicketDoc[]>([]);
  const [loadingMyTickets, setLoadingMyTickets] = useState(false);
  const [myTicketsError, setMyTicketsError] = useState<string | null>(null);

  const [adminTickets, setAdminTickets] = useState<SupportTicketDoc[]>([]);
  const [adminCursor, setAdminCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [adminHasMore, setAdminHasMore] = useState(false);
  const [loadingAdminTickets, setLoadingAdminTickets] = useState(false);
  const [adminTicketsError, setAdminTicketsError] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);

  const loadMyTickets = useCallback(async () => {
    if (!firebaseUser) {
      setMyTickets([]);
      setMyTicketsError(null);
      return;
    }
    setLoadingMyTickets(true);
    setMyTicketsError(null);
    try {
      const items = await listUserSupportTickets(firebaseUser.uid);
      setMyTickets(items);
    } catch {
      setMyTicketsError(s.loadMyTicketsError);
    } finally {
      setLoadingMyTickets(false);
    }
  }, [firebaseUser, s.loadMyTicketsError]);

  const loadAdminTickets = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdminTickets(true);
    setAdminTicketsError(null);
    try {
      const page = await listAdminSupportTickets(null);
      setAdminTickets(page.items);
      setAdminCursor(page.lastDoc);
      setAdminHasMore(page.hasMore);
    } catch {
      setAdminTicketsError(s.loadAdminTicketsError);
    } finally {
      setLoadingAdminTickets(false);
    }
  }, [isAdmin, s.loadAdminTicketsError]);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      const saved = loadFormDraft<Partial<SupportDraft>>(SUPPORT_DRAFT_KEY);
      const hasSavedContent = Boolean(
        saved &&
          ((typeof saved.subject === 'string' && saved.subject.trim()) ||
            (typeof saved.message === 'string' && saved.message.trim()))
      );
      setCategory(saved?.category ?? defaultCategory);
      setSubject(defaultSubject || saved?.subject || '');
      setMessage(saved?.message ?? '');
      if (saved?.senderName) {
        setSenderName((prev) => prev || saved.senderName || '');
      }
      if (saved?.contactEmail) {
        setContactEmail((prev) => prev || saved.contactEmail || '');
      }
      setDraftRestored(hasSavedContent);
      setFieldErrors({});
      setFormError(null);
      setSubmittedTicket(null);
    }
  }, [isOpen, defaultCategory, defaultSubject]);

  // Auto-save ticket draft so users never lose typed details on accidental close or reload
  useEffect(() => {
    if (!isOpen || submittedTicket) return;
    const hasAnyInput = Boolean(
      subject.trim() || message.trim() || senderName.trim() || contactEmail.trim()
    );
    if (!hasAnyInput) return;
    const draft: SupportDraft = {
      category,
      senderName,
      contactEmail,
      subject,
      message,
    };
    saveFormDraft(SUPPORT_DRAFT_KEY, draft);
  }, [isOpen, submittedTicket, category, senderName, contactEmail, subject, message]);

  useEffect(() => {
    if (!isOpen) return;
    if (firebaseUser?.displayName) {
      setSenderName((prev) => prev || firebaseUser.displayName || '');
    }
    if (firebaseUser?.email) {
      setContactEmail((prev) => prev || firebaseUser.email || '');
    }
    void loadMyTickets();
    if (isAdmin) {
      void loadAdminTickets();
    }
  }, [isOpen, firebaseUser, isAdmin, loadMyTickets, loadAdminTickets]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contactCfg.email);
      setEmailCopied(true);
      if (emailCopiedTimerRef.current !== null) {
        window.clearTimeout(emailCopiedTimerRef.current);
      }
      emailCopiedTimerRef.current = window.setTimeout(() => setEmailCopied(false), 2400);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    setFormError(null);

    const cleanName = senderName.trim();
    const cleanEmail = contactEmail.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    const nextFieldErrors: SupportFieldErrors = {};
    if (!cleanName) {
      nextFieldErrors.name = s.fieldErrors.name;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextFieldErrors.email = s.fieldErrors.email;
    }
    if (cleanSubject.length < 2) {
      nextFieldErrors.subject = s.fieldErrors.subject;
    }
    if (cleanMessage.length < 5) {
      nextFieldErrors.message = s.fieldErrors.message;
    }
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      let ticketId = '';
      if (firebaseUser) {
        const created = await createFirestoreSupportTicket(firebaseUser, {
          senderName: cleanName,
          contactEmail: cleanEmail,
          category,
          subject: cleanSubject,
          message: cleanMessage,
          appVersion: APP_VERSION,
        });
        ticketId = created.ticketId;
        setMyTickets((prev) => [created, ...prev]);
        if (isAdmin) {
          setAdminTickets((prev) => [created, ...prev]);
        }
      } else {
        const res = await submitGuestSupportTicket({
          senderName: cleanName,
          contactEmail: cleanEmail,
          category,
          subject: cleanSubject,
          message: cleanMessage,
          appVersion: APP_VERSION,
        });
        ticketId = res.ticketId;
      }

      clearFormDraft(SUPPORT_DRAFT_KEY);
      setDraftRestored(false);
      setFieldErrors({});
      setSubmittedTicket({
        ticketId,
        subject: cleanSubject,
        message: cleanMessage,
        category,
        senderName: cleanName,
        contactEmail: cleanEmail,
      });
      setSubject('');
      setMessage('');
    } catch (err) {
      setFormError(
        err instanceof Error && err.message ? err.message : s.validationError
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleLoadMoreAdmin = async () => {
    if (!adminCursor || loadingAdminTickets) return;
    setLoadingAdminTickets(true);
    setAdminTicketsError(null);
    try {
      const next = await listAdminSupportTickets(adminCursor);
      setAdminTickets((prev) => [...prev, ...next.items]);
      setAdminCursor(next.lastDoc);
      setAdminHasMore(next.hasMore);
    } catch {
      setAdminTicketsError(s.loadAdminTicketsError);
    } finally {
      setLoadingAdminTickets(false);
    }
  };

  const handleAdminStatusUpdate = async (
    ticket: SupportTicketDoc,
    nextStatus: 'open' | 'resolved'
  ) => {
    if (busyAdminTicketIdsRef.current.has(ticket.ticketId)) return;
    busyAdminTicketIdsRef.current.add(ticket.ticketId);
    const replyText = (replyDrafts[ticket.ticketId] ?? ticket.adminReply).trim();
    setSavingReplyId(ticket.ticketId);
    // Optimistic update
    setAdminTickets((prev) =>
      prev.map((t) =>
        t.ticketId === ticket.ticketId
          ? { ...t, status: nextStatus, adminReply: replyText, updatedAtMs: Date.now() }
          : t
      )
    );
    try {
      await resolveAdminSupportTicket(ticket.ticketId, nextStatus, replyText);
    } catch {
      setAdminTicketsError(s.loadAdminTicketsError);
      void loadAdminTickets();
    } finally {
      busyAdminTicketIdsRef.current.delete(ticket.ticketId);
      setSavingReplyId(null);
    }
  };

  const safeMailtoAddr = (raw: string): string =>
    raw.replace(/[\r\n\u0000-\u001F\u007F?#&\s]+/g, '').trim();

  const safeTelNumber = (raw: string): string =>
    raw.replace(/[^0-9+()-]/g, '').trim();

  const buildMailtoHref = (ticket: NonNullable<typeof submittedTicket>) => {
    const catLabel = s.categories[ticket.category];
    const mailSubject = encodeURIComponent(
      `[Strength & Fitness ${ticket.ticketId}] (${catLabel}) ${ticket.subject}`
    );
    const mailBody = encodeURIComponent(
      `Ticket ID: ${ticket.ticketId}\nApp Version: ${APP_VERSION}\nCategory: ${catLabel}\nSender: ${ticket.senderName} (${ticket.contactEmail})\n\n${ticket.message}`
    );
    return `mailto:${safeMailtoAddr(contactCfg.email)}?subject=${mailSubject}&body=${mailBody}`;
  };

  const whatsappDigits = contactCfg.whatsapp.replace(/[^0-9]/g, '');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-pop w-full sm:max-w-3xl bg-white border border-slate-200 dm-modal rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="px-5 sm:px-6 pt-4 pb-4 border-b border-slate-100 dm-divider flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
              <Headphones className="w-4 h-4 shrink-0" />
              <span>{s.modalKicker}</span>
            </div>
            <h3
              id="support-modal-title"
              className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50"
            >
              {s.modalTitle}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {s.modalSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={s.close}
            className="pressable min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e293c] hover:text-slate-900 dark:hover:text-slate-100 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] scroll-pb-28 overflow-y-auto space-y-6">
          {/* Direct Channels */}
          <section className="rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/60 dark:bg-[#10252b] p-4 sm:p-5 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-teal-300">
              {s.directChannelsTitle}
            </h4>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <span className="text-xs text-slate-600 dark:text-slate-300 block">
                  {s.emailTitle}
                </span>
                <p
                  dir="ltr"
                  className="text-sm font-mono font-bold text-slate-900 dark:text-slate-50 truncate"
                >
                  {contactCfg.email}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#162132] border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-200 inline-flex items-center gap-1.5"
                >
                  {emailCopied ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{emailCopied ? s.emailCopiedBtn : s.copyEmailBtn}</span>
                </button>
                <a
                  href={`mailto:${safeMailtoAddr(contactCfg.email)}?subject=${encodeURIComponent(
                    'Strength and fitness — Support'
                  )}`}
                  className="pressable min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>{s.openMailAppBtn}</span>
                </a>
                {contactCfg.phone && safeTelNumber(contactCfg.phone) && (
                  <a
                    href={`tel:${safeTelNumber(contactCfg.phone)}`}
                    className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>{s.phoneCallBtn}</span>
                  </a>
                )}
                {whatsappDigits && (
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{s.whatsappBtn}</span>
                  </a>
                )}
              </div>
            </div>
          </section>

          {/* Ticket Submission Form or Confirmation */}
          {submittedTicket ? (
            <section className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  {s.submittedTitle}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  {s.submittedDesc}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#162132] border border-emerald-200 dark:border-emerald-800 text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                <span>{s.ticketRefLabel}:</span>
                <span>{submittedTicket.ticketId}</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <a
                  href={buildMailtoHref(submittedTicket)}
                  className="pressable min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>{s.sendCopyViaEmailBtn}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="pressable min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold"
                >
                  {s.newTicketBtn}
                </button>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSubmitTicket}
              noValidate
              className="rounded-2xl border border-slate-200 bg-white dm-card p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {s.formTitle}
                </h4>
                {draftRestored && (
                  <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                    {s.draftRestoredHint}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="sup-name"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                  >
                    {s.nameLabel}
                  </label>
                  <input
                    id="sup-name"
                    type="text"
                    value={senderName}
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? 'sup-name-err' : undefined}
                    onChange={(e) => {
                      setSenderName(e.target.value);
                      if (fieldErrors.name) {
                        setFieldErrors((prev) => ({ ...prev, name: undefined }));
                      }
                    }}
                    placeholder={s.namePlaceholder}
                    maxLength={80}
                    className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                      fieldErrors.name
                        ? 'border-rose-400 dark:border-rose-500'
                        : 'border-slate-200'
                    }`}
                  />
                  {fieldErrors.name && (
                    <p
                      id="sup-name-err"
                      role="alert"
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                    >
                      {fieldErrors.name}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="sup-email"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                  >
                    {s.emailInputLabel}
                  </label>
                  <input
                    id="sup-email"
                    type="email"
                    value={contactEmail}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'sup-email-err' : undefined}
                    onChange={(e) => {
                      setContactEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder={s.emailPlaceholder}
                    dir="ltr"
                    maxLength={254}
                    className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                      fieldErrors.email
                        ? 'border-rose-400 dark:border-rose-500'
                        : 'border-slate-200'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p
                      id="sup-email-err"
                      role="alert"
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                    >
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="sup-category"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                  >
                    {s.categoryLabel}
                  </label>
                  <select
                    id="sup-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as SupportTicketCategory)
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="billing">{s.categories.billing}</option>
                    <option value="bug">{s.categories.bug}</option>
                    <option value="code">{s.categories.code}</option>
                    <option value="other">{s.categories.other}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="sup-subject"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                  >
                    {s.subjectLabel}
                  </label>
                  <input
                    id="sup-subject"
                    type="text"
                    value={subject}
                    aria-invalid={Boolean(fieldErrors.subject)}
                    aria-describedby={fieldErrors.subject ? 'sup-subject-err' : undefined}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      if (fieldErrors.subject) {
                        setFieldErrors((prev) => ({ ...prev, subject: undefined }));
                      }
                    }}
                    placeholder={s.subjectPlaceholder}
                    maxLength={120}
                    className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                      fieldErrors.subject
                        ? 'border-rose-400 dark:border-rose-500'
                        : 'border-slate-200'
                    }`}
                  />
                  {fieldErrors.subject && (
                    <p
                      id="sup-subject-err"
                      role="alert"
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                    >
                      {fieldErrors.subject}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="sup-message"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                >
                  {s.messageLabel}
                </label>
                <textarea
                  id="sup-message"
                  rows={4}
                  value={message}
                  aria-invalid={Boolean(fieldErrors.message)}
                  aria-describedby={fieldErrors.message ? 'sup-message-err' : undefined}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (fieldErrors.message) {
                      setFieldErrors((prev) => ({ ...prev, message: undefined }));
                    }
                  }}
                  placeholder={s.messagePlaceholder}
                  maxLength={1500}
                  className={`w-full p-3 rounded-xl border bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-y ${
                    fieldErrors.message
                      ? 'border-rose-400 dark:border-rose-500'
                      : 'border-slate-200'
                  }`}
                />
                {fieldErrors.message && (
                  <p
                    id="sup-message-err"
                    role="alert"
                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                  >
                    {fieldErrors.message}
                  </p>
                )}
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="pressable min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{isSubmitting ? s.submittingBtn : s.submitBtn}</span>
              </button>
            </form>
          )}

          {/* Signed-in User's Submitted Tickets */}
          {firebaseUser && (
            <section className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {s.myTicketsTitle}
              </h4>
              {loadingMyTickets ? (
                <div className="space-y-2.5">
                  <div className="h-16 rounded-xl bg-slate-100 dark:bg-[#1a2435] animate-pulse" />
                  <div className="h-16 rounded-xl bg-slate-100 dark:bg-[#1a2435] animate-pulse" />
                </div>
              ) : myTicketsError ? (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="font-medium text-rose-700 dark:text-rose-300">
                    {myTicketsError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadMyTickets()}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0"
                  >
                    {s.retryBtn}
                  </button>
                </div>
              ) : myTickets.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {s.myTicketsEmpty}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myTickets.map((t) => (
                    <div
                      key={t.ticketId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 dm-card-muted p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {t.subject}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            t.status === 'resolved'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {t.status === 'resolved' ? s.statusResolved : s.statusOpen}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {t.message}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{t.ticketId}</span>
                        <span>{formatTicketTime(t.createdAtMs, lang)}</span>
                      </div>
                      {t.adminReply && (
                        <div className="rounded-lg border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-[#10252b] p-2.5 text-slate-800 dark:text-slate-200">
                          <span className="font-bold text-teal-800 dark:text-teal-300 block mb-0.5">
                            {s.adminReplyLabel}
                          </span>
                          <p>{t.adminReply}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Developer Owner Support Inbox */}
          {isAdmin && (
            <section className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-[#1e1a12] p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-2.5">
                <Inbox className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {s.adminInboxTitle}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {s.adminInboxSubtitle}
                  </p>
                </div>
              </div>

              {adminTicketsError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="font-medium text-rose-700 dark:text-rose-300">
                    {adminTicketsError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadAdminTickets()}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0"
                  >
                    {s.retryBtn}
                  </button>
                </div>
              )}

              {loadingAdminTickets && adminTickets.length === 0 ? (
                <div className="space-y-2.5">
                  <div className="h-24 rounded-xl bg-white/70 dark:bg-[#162132] animate-pulse" />
                  <div className="h-24 rounded-xl bg-white/70 dark:bg-[#162132] animate-pulse" />
                </div>
              ) : adminTickets.length === 0 && !adminTicketsError ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {s.adminEmpty}
                </p>
              ) : adminTickets.length > 0 ? (
                <div className="space-y-3">
                  {adminTickets.map((ticket) => {
                    const draft = replyDrafts[ticket.ticketId] ?? ticket.adminReply;
                    const busy = savingReplyId === ticket.ticketId;
                    return (
                      <div
                        key={ticket.ticketId}
                        className="rounded-xl border border-slate-200 bg-white dm-card p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {ticket.subject}
                            </span>
                            <span className="mx-1.5 text-slate-500 dark:text-slate-400">·</span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {s.categories[ticket.category]}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              ticket.status === 'resolved'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {ticket.status === 'resolved'
                              ? s.statusResolved
                              : s.statusOpen}
                          </span>
                        </div>

                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          {ticket.message}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{ticket.senderName}</span>
                          <a
                            href={`mailto:${safeMailtoAddr(ticket.contactEmail)}?subject=${encodeURIComponent(
                              `Re: ${ticket.subject} (${ticket.ticketId})`
                            )}`}
                            dir="ltr"
                            className="min-h-[44px] inline-flex items-center text-teal-700 dark:text-teal-300 hover:underline font-mono"
                          >
                            {ticket.contactEmail}
                          </a>
                          <span>v{ticket.appVersion}</span>
                          <span>{formatTicketTime(ticket.createdAtMs, lang)}</span>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            value={draft}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [ticket.ticketId]: e.target.value,
                              }))
                            }
                            placeholder={s.adminReplyPlaceholder}
                            maxLength={600}
                            className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 dm-input text-xs text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleAdminStatusUpdate(
                                ticket,
                                ticket.status === 'resolved' ? 'open' : 'resolved'
                              )
                            }
                            className="pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            {ticket.status === 'resolved'
                              ? s.adminReopenBtn
                              : s.adminSaveResolveBtn}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {adminHasMore && (
                    <button
                      type="button"
                      disabled={loadingAdminTickets}
                      onClick={() => void handleLoadMoreAdmin()}
                      className="pressable min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      {s.loadMoreBtn}
                    </button>
                  )}
                </div>
              ) : null}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
