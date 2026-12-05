


"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface CurrentUser {
  userId: string;
  name: string;
  email: string;
  phone?: string;
  role: "patient" | "admin";
}

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  intent?: string;
  urgencyLevel?: "normal" | "urgent_red_flag";
  timestamp: string;
}

interface BookingSummary {
  patientName?: string;
  patientEmail?: string;
  phone?: string;
  serviceName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  notes?: string;
}

interface SavedAppointment {
  _id: string;
  patientName: string;
  serviceName: string;
  preferredDate: string;
  notes?: string;
  status: "pending" | "confirmed" | "cancelled";
  serialNumber?: string | null;
  reportingTime?: string | null;
}

function createSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `sess_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatTimeNow(date: Date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function extractReplyString(replyPayload: unknown): string {
  if (typeof replyPayload === "string" && replyPayload.trim()) {
    return replyPayload;
  }
  if (
    replyPayload &&
    typeof replyPayload === "object" &&
    "content" in replyPayload &&
    typeof (replyPayload as { content?: unknown }).content === "string"
  ) {
    return (replyPayload as { content: string }).content;
  }
  return "I'm here to help. Could you share a bit more detail?";
}

function buildBookingPrompt(user: CurrentUser | null): string {
  const namePart = user?.name ? `Name: ${user.name}` : "";
  const emailPart = user?.email ? `Email: ${user.email}` : "";
  const phonePart = user?.phone ? `Phone: ${user.phone}` : "";
  const contactDetails = [namePart, emailPart, phonePart].filter(Boolean).join(", ");

  if (contactDetails) {
    return `I would like to book an appointment. My details are — ${contactDetails}. Please let me know which service, date, and time I should confirm.`;
  }
  return "I would like to book an appointment. Please help me with available services, date, and time.";
}

export default function HomeTriagePage() {
  const router = useRouter();

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [sessionId, setSessionId] = useState<string>("");

  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: "welcome_1",
      role: "assistant",
      content:
        "Welcome to the clinic desk. Ask about services and fees, share symptoms, or click Book Appointment to start a booking.",
      urgencyLevel: "normal",
      timestamp: "",
    },
  ]);

  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remainingDaily, setRemainingDaily] = useState<number | null>(null);

  const [latestIntent, setLatestIntent] = useState<string>("general_faq");
  const [latestUrgency, setLatestUrgency] = useState<"normal" | "urgent_red_flag">("normal");
  const [escalationOpen, setEscalationOpen] = useState<boolean>(false);
  const [bookingDetails, setBookingDetails] = useState<BookingSummary>({});

  const [appointments, setAppointments] = useState<SavedAppointment[]>([]);
  const [bookingSubmitting, setBookingSubmitting] = useState<boolean>(false);
  const [bookingFeedback, setBookingFeedback] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    async function initPage() {
      try {
        const meRes = await fetch("/api/auth/me", { credentials: "include" });
        if (!meRes.ok) {
          router.replace("/login");
          return;
        }
        const meData = await meRes.json();
        if (!meData?.user) {
          router.replace("/login");
          return;
        }

        const currentUserData: CurrentUser = meData.user;
        setUser(currentUserData);
        setBookingDetails((prev) => ({
          ...prev,
          patientName: prev.patientName || currentUserData.name,
          patientEmail: prev.patientEmail || currentUserData.email,
          phone: prev.phone || currentUserData.phone || "",
        }));

        const storageKey = `triage_session_id_${currentUserData.userId}`;
        const savedSession =
          typeof window !== "undefined" ? window.localStorage.getItem(storageKey) : null;

        if (savedSession) {
          setSessionId(savedSession);
        } else {
          const freshId = createSessionId();
          setSessionId(freshId);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(storageKey, freshId);
          }
        }

        const currentTime = formatTimeNow(new Date());

        const [chatRes, apptRes] = await Promise.all([
          fetch("/api/chat", { credentials: "include" }),
          fetch("/api/appointments", { credentials: "include" }),
        ]);

        if (chatRes.ok) {
          const chatData = await chatRes.json();
          if (Array.isArray(chatData?.messages) && chatData.messages.length > 0) {
            const mapped: ChatMessageItem[] = chatData.messages.map(
              (m: {
                _id?: string;
                sender?: "user" | "assistant";
                role?: "user" | "assistant";
                content?: unknown;
                intent?: unknown;
                urgencyLevel?: unknown;
                createdAt?: string;
              }) => ({
                id: m._id || `msg_${Math.random().toString(36).slice(2, 8)}`,
                role: m.sender === "user" || m.role === "user" ? "user" : "assistant",
                content:
                  typeof m.content === "string"
                    ? m.content
                    : extractReplyString(m.content),
                intent: typeof m.intent === "string" ? m.intent : undefined,
                urgencyLevel:
                  m.urgencyLevel === "urgent_red_flag" ? "urgent_red_flag" : "normal",
                timestamp: m.createdAt
                  ? formatTimeNow(new Date(m.createdAt))
                  : currentTime,
              })
            );
            setMessages(mapped);
          } else {
            setMessages((prev) =>
              prev.map((m, idx) =>
                idx === 0 && !m.timestamp ? { ...m, timestamp: currentTime } : m
              )
            );
          }
        } else {
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === 0 && !m.timestamp ? { ...m, timestamp: currentTime } : m
            )
          );
        }

        if (apptRes.ok) {
          const apptData = await apptRes.json();
          setAppointments(Array.isArray(apptData?.appointments) ? apptData.appointments : []);
        }
      } catch {
        router.replace("/login");
      } finally {
        setAuthChecking(false);
      }
    }

    initPage();
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  function handleNewSession() {
    const freshId = createSessionId();
    setSessionId(freshId);
    if (typeof window !== "undefined" && user) {
      window.localStorage.setItem(`triage_session_id_${user.userId}`, freshId);
    }
    setMessages([
      {
        id: `welcome_${Date.now()}`,
        role: "assistant",
        content:
          "Started a new conversation. How can I assist you with services, symptoms, or an appointment?",
        urgencyLevel: "normal",
        timestamp: formatTimeNow(new Date()),
      },
    ]);
    setLatestIntent("general_faq");
    setLatestUrgency("normal");
    setEscalationOpen(false);
    setBookingDetails({
      patientName: user?.name || "",
      patientEmail: user?.email || "",
      phone: user?.phone || "",
    });
    setBookingFeedback(null);
    setBookingError(null);
    setErrorMsg(null);
  }

  function handleBookAppointmentClick() {
    const prefilledText = buildBookingPrompt(user);
    setBookingDetails((prev) => ({
      ...prev,
      patientName: user?.name || prev.patientName || "",
      patientEmail: user?.email || prev.patientEmail || "",
      phone: user?.phone || prev.phone || "",
    }));
    setInput(prefilledText);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  }

  async function sendMessageText(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    const activeSession = sessionId || createSessionId();
    if (!sessionId) {
      setSessionId(activeSession);
    }

    setErrorMsg(null);
    setBookingError(null);
    setIsSending(true);

    const nowLabel = formatTimeNow(new Date());

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: nowLabel,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          sessionId: activeSession,
          message: trimmed,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(
          typeof data?.error === "string"
            ? data.error
            : "Unable to get a response from the assistant."
        );
        if (typeof data?.remainingDaily === "number") {
          setRemainingDaily(data.remainingDaily);
        }
        return;
      }

      const replyUrgency: "normal" | "urgent_red_flag" =
        data?.urgencyLevel === "urgent_red_flag" ? "urgent_red_flag" : "normal";

      const botMsg: ChatMessageItem = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: extractReplyString(data?.reply),
        intent: typeof data?.intent === "string" ? data.intent : undefined,
        urgencyLevel: replyUrgency,
        timestamp: formatTimeNow(new Date()),
      };

      setMessages((prev) => [...prev, botMsg]);

      if (typeof data?.intent === "string" && data.intent) {
        setLatestIntent(data.intent);
      }
      setLatestUrgency(replyUrgency);
      setEscalationOpen(
        data?.escalationStatus === "open" || replyUrgency === "urgent_red_flag"
      );
      if (typeof data?.remainingDaily === "number") {
        setRemainingDaily(data.remainingDaily);
      }

      if (data?.bookingDetails && typeof data.bookingDetails === "object") {
        const incoming = data.bookingDetails;
        setBookingDetails((prev) => ({
          ...prev,
          ...incoming,
          patientName:
            incoming.patientName || prev.patientName || user?.name || "",
          patientEmail:
            incoming.patientEmail || prev.patientEmail || user?.email || "",
          phone: incoming.phone || prev.phone || user?.phone || "",
          serviceName: incoming.serviceName || prev.serviceName || "",
          appointmentDate:
            incoming.appointmentDate ||
            incoming.date ||
            incoming.preferredDate ||
            prev.appointmentDate ||
            "",
          appointmentTime:
            incoming.appointmentTime ||
            incoming.time ||
            incoming.preferredTime ||
            prev.appointmentTime ||
            "",
        }));
      }
    } catch {
      setErrorMsg("Network error while contacting the server.");
    } finally {
      setIsSending(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendMessageText(input);
  }

  async function handleSubmitExtractedBooking() {
    setBookingFeedback(null);
    setBookingError(null);

    const serviceToBook = (bookingDetails.serviceName || "").trim();
    const dateToBook = (bookingDetails.appointmentDate || "").trim();
    const timeToBook = (bookingDetails.appointmentTime || "").trim();

    if (!serviceToBook || !dateToBook || !timeToBook) {
      setBookingError(
        "সার্ভিস, তারিখ এবং সময় পূর্ণ করুন—চ্যাটে আপনার পছন্দের সার্ভিস, তারিখ ও সময় জানিয়ে তারপর সাবমিট করুন।"
      );
      return;
    }

    const patientNameToSend = (bookingDetails.patientName || user?.name || "").trim();
    const patientEmailToSend = (bookingDetails.patientEmail || user?.email || "").trim();
    const patientPhoneToSend = (bookingDetails.phone || user?.phone || "").trim();

    const extraNoteParts: string[] = [];
    if (patientNameToSend) {
      extraNoteParts.push(`Name: ${patientNameToSend}`);
    }
    if (patientEmailToSend) {
      extraNoteParts.push(`Email: ${patientEmailToSend}`);
    }
    if (timeToBook) {
      extraNoteParts.push(`Preferred Time: ${timeToBook}`);
    }
    if (bookingDetails.notes) {
      extraNoteParts.push(bookingDetails.notes);
    }

    setBookingSubmitting(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          serviceName: serviceToBook,
          preferredDate: dateToBook,
          preferredTime: timeToBook,
          patientName: patientNameToSend,
          patientEmail: patientEmailToSend,
          patientPhone: patientPhoneToSend,
          notes: extraNoteParts.join(" | "),
        }),
      });

      const data = await res.json();

      if (res.status === 401) {
        setBookingError("আপনার সেশন শেষ হয়ে গেছে। অনুগ্রহ করে আবার লগইন করুন।");
        return;
      }

      if (!res.ok) {
        setBookingError(
          typeof data?.error === "string"
            ? data.error
            : "Could not create pending booking."
        );
        return;
      }

      setBookingFeedback(
        "Submitted as pending. Clinic staff will confirm your slot and send details."
      );
      if (data?.appointment) {
        setAppointments((prev) => [data.appointment, ...prev]);
      }
    } catch {
      setBookingError("Network error while submitting booking.");
    } finally {
      setBookingSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    router.replace("/login");
    router.refresh();
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm px-4">
        Loading workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-zinc-800 bg-zinc-900 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-teal-400 shrink-0" />
              <h1 className="text-base sm:text-lg font-semibold text-zinc-100 truncate">
                Clinic Triage & Appointments
              </h1>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5 truncate">
              {user?.name} <span className="text-zinc-500">({user?.email})</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {remainingDaily !== null && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-400">
                Quota left: <strong className="text-zinc-200">{remainingDaily}</strong>
              </span>
            )}
            <button
              type="button"
              onClick={handleNewSession}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition cursor-pointer"
            >
              New Chat
            </button>
            {user?.role === "admin" && (
              <Link
                href="/admin"
                className="rounded-lg border border-teal-700/60 bg-teal-950/50 px-3 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-900/50 transition"
              >
                Admin Panel
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chat Column */}
        <section className="lg:col-span-8 flex flex-col rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden min-h-[520px] h-[76vh] max-h-[820px]">
          {escalationOpen && (
            <div
              role="alert"
              className="border-b border-red-800/70 bg-red-950/60 px-4 py-2.5 text-xs text-red-200"
            >
              <strong className="font-semibold text-red-300">Urgent Notice:</strong> High-priority
              symptoms flagged for staff review. For emergencies, contact emergency services
              immediately.
            </div>
          )}

          {errorMsg && (
            <div className="border-b border-amber-800/70 bg-amber-950/50 px-4 py-2 text-xs text-amber-200">
              {errorMsg}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isUrgentBot = !isUser && msg.urgencyLevel === "urgent_red_flag";

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
                      isUser
                        ? "bg-teal-600 text-white"
                        : isUrgentBot
                        ? "bg-red-950/70 border border-red-800/60 text-red-100"
                        : "bg-zinc-800 border border-zinc-700/70 text-zinc-100"
                    }`}
                  >
                    {String(msg.content ?? "")}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-zinc-500">
                    <span>{isUser ? "You" : "Assistant"}</span>
                    {msg.timestamp && (
                      <>
                        <span>·</span>
                        <span>{msg.timestamp}</span>
                      </>
                    )}
                    {!isUser && msg.intent && (
                      <>
                        <span>·</span>
                        <span className="text-zinc-400">{msg.intent}</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start">
                <div className="rounded-xl bg-zinc-800/80 border border-zinc-700/60 px-3.5 py-2.5 text-xs text-zinc-400">
                  Checking details...
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Quick Action Bar */}
          <div className="border-t border-zinc-800 bg-zinc-950/60 px-3.5 py-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isSending}
              onClick={() =>
                sendMessageText("What clinic services and consultation fees do you offer?")
              }
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition cursor-pointer"
            >
              Services & Fees
            </button>

            <button
              type="button"
              disabled={isSending}
              onClick={handleBookAppointmentClick}
              className="rounded-lg border border-teal-700/70 bg-teal-950/50 px-3 py-1 text-xs font-medium text-teal-200 hover:bg-teal-900/50 disabled:opacity-50 transition cursor-pointer"
            >
              Book Appointment
            </button>

            <button
              type="button"
              disabled={isSending}
              onClick={() =>
                sendMessageText(
                  "I am having severe chest pain and shortness of breath right now."
                )
              }
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-300 hover:border-red-700/60 hover:text-red-200 disabled:opacity-50 transition cursor-pointer"
            >
              Urgent Symptom Check
            </button>
          </div>

          {/* Chat Input */}
          <form
            onSubmit={handleFormSubmit}
            className="border-t border-zinc-800 bg-zinc-900 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isSending}
              placeholder="Type your message, symptoms, or preferred appointment time..."
              className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {isSending ? "Sending..." : "Send"}
            </button>
          </form>
        </section>

        {/* Side Panel */}
        <aside className="lg:col-span-4 space-y-4 min-w-0">
          {/* Session & Triage Status */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Session Status
            </h2>

            <div className="flex items-center justify-between gap-2 text-xs py-1 border-b border-zinc-800/80">
              <span className="text-zinc-400">Intent</span>
              <span className="font-mono text-zinc-200 truncate">{latestIntent}</span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs py-1 border-b border-zinc-800/80">
              <span className="text-zinc-400">Priority</span>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  latestUrgency === "urgent_red_flag"
                    ? "bg-red-950 text-red-300 border border-red-800/60"
                    : "bg-zinc-800 text-zinc-300"
                }`}
              >
                {latestUrgency === "urgent_red_flag" ? "Urgent" : "Normal"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs py-1">
              <span className="text-zinc-400">Session</span>
              <span className="font-mono text-zinc-400 truncate max-w-[160px]">
                {sessionId || "starting..."}
              </span>
            </div>
          </div>

          {/* Booking Summary & Submit */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Booking Details
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Pre-filled from your account and updated as you chat.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Patient</span>
                <span className="text-zinc-100 text-right break-words">
                  {bookingDetails.patientName || user?.name || "—"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Email</span>
                <span className="text-zinc-200 text-right break-all">
                  {bookingDetails.patientEmail || user?.email || "—"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Phone</span>
                <span className="text-zinc-200 text-right break-all">
                  {bookingDetails.phone || user?.phone || "—"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Service</span>
                <span className="text-teal-300 font-medium text-right break-words">
                  {bookingDetails.serviceName || "—"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Date</span>
                <span className="text-zinc-200 text-right">
                  {bookingDetails.appointmentDate || "—"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Time</span>
                <span className="text-zinc-200 text-right">
                  {bookingDetails.appointmentTime || "—"}
                </span>
              </div>
            </div>

            {bookingError && <p className="text-xs text-red-300">{bookingError}</p>}
            {bookingFeedback && <p className="text-xs text-teal-300">{bookingFeedback}</p>}

            <button
              type="button"
              disabled={bookingSubmitting}
              onClick={handleSubmitExtractedBooking}
              className="w-full rounded-lg bg-teal-600/20 border border-teal-600/50 px-4 py-2 text-xs font-medium text-teal-200 hover:bg-teal-600/30 disabled:opacity-50 transition cursor-pointer"
            >
              {bookingSubmitting ? "Submitting..." : "Submit Pending Booking"}
            </button>
          </div>

          {/* Appointments List */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              My Appointments ({appointments.length})
            </h2>
            {appointments.length === 0 ? (
              <p className="text-xs text-zinc-500">No bookings yet.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {appointments.map((appt) => (
                  <div
                    key={appt._id}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-100 truncate">
                        {appt.serviceName}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-medium shrink-0 ${
                          appt.status === "confirmed"
                            ? "bg-teal-950 text-teal-300 border border-teal-800/60"
                            : appt.status === "cancelled"
                            ? "bg-red-950 text-red-300 border border-red-800/60"
                            : "bg-amber-950 text-amber-300 border border-amber-800/60"
                        }`}
                      >
                        {appt.status}
                      </span>
                    </div>
                    <div className="text-zinc-400">Date: {appt.preferredDate}</div>
                    {appt.status === "confirmed" && (
                      <div className="text-teal-300 font-medium">
                        Serial: {appt.serialNumber || "—"} · Reporting:{" "}
                        {appt.reportingTime || "—"}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3.5 text-xs text-zinc-400 leading-relaxed">
            This tool assists with initial intake and appointment scheduling and does not
            replace a licensed doctor's evaluation.
          </p>
        </aside>
      </main>
    </div>
  );
}
