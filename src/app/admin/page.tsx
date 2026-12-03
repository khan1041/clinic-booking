


"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface CurrentUser {
  userId: string;
  name: string;
  email: string;
  role: "patient" | "admin";
}

interface AppointmentItem {
  _id: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  serviceName: string;
  preferredDate: string;
  notes: string;
  status: "pending" | "confirmed" | "cancelled";
  serialNumber: string | null;
  reportingTime: string | null;
  createdAt: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();

  const [adminUser, setAdminUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [customTimes, setCustomTimes] = useState<Record<string, string>>({});
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  async function loadAllAppointments() {
    const res = await fetch("/api/admin/appointments");
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      setErrorMsg(errData.error || "বুকিং লিস্ট লোড করা যায়নি।");
      return;
    }
    const data = await res.json();
    setAppointments(data.appointments || []);
  }

  useEffect(() => {
    async function initAdmin() {
      try {
        const meRes = await fetch("/api/auth/me");
        if (!meRes.ok) {
          router.replace("/login");
          return;
        }
        const meData = await meRes.json();
        if (!meData.user) {
          router.replace("/login");
          return;
        }
        if (meData.user.role !== "admin") {
          router.replace("/");
          return;
        }

        setAdminUser(meData.user);
        await loadAllAppointments();
      } catch {
        router.replace("/login");
      } finally {
        setLoading(false);
      }
    }

    initAdmin();
  }, [router]);

  async function handleStatusAction(
    id: string,
    action: "confirm" | "cancel"
  ) {
    setFeedback("");
    setErrorMsg("");
    setActionLoadingId(id);

    try {
      const reportingTime = customTimes[id]?.trim() || "";
      const res = await fetch(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "confirm" && reportingTime ? { reportingTime } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "স্ট্যাটাস আপডেট করা যায়নি।");
        return;
      }

      if (data.appointment) {
        setAppointments((prev) =>
          prev.map((item) => (item._id === id ? data.appointment : item))
        );
      }
      setFeedback(
        data.message ||
          (action === "confirm"
            ? "বুকিং কনফার্ম হয়েছে।"
            : "বুকিং বাতিল করা হয়েছে।")
      );
    } catch {
      setErrorMsg("নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  function renderStatusBadge(status: AppointmentItem["status"]) {
    if (status === "confirmed") {
      return (
        <span className="px-2.5 py-1 text-xs rounded-full bg-teal-950 text-teal-300 border border-teal-800/70">
          Confirmed
        </span>
      );
    }
    if (status === "cancelled") {
      return (
        <span className="px-2.5 py-1 text-xs rounded-full bg-red-950 text-red-300 border border-red-800/70">
          Cancelled
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 text-xs rounded-full bg-amber-950 text-amber-300 border border-amber-800/70">
        Pending
      </span>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        অ্যাডমিন প্যানেল লোড হচ্ছে...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div>
            <h1 className="text-xl font-semibold text-zinc-100">
              Admin Appointment Panel
            </h1>
            <p className="text-sm text-zinc-400">
              অ্যাডমিন: <span className="text-teal-400">{adminUser?.name}</span>{" "}
              ({adminUser?.email})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sm text-zinc-200 transition"
            >
              Clinic Desk
            </Link>
            <button
              type="button"
              onClick={loadAllAppointments}
              className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sm text-zinc-200 transition cursor-pointer"
            >
              রিফ্রেশ
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sm text-zinc-200 transition cursor-pointer"
            >
              লগআউট
            </button>
          </div>
        </div>

        {feedback && (
          <div className="p-3 rounded-lg bg-teal-950/60 border border-teal-800/70 text-sm text-teal-300">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Appointments Table / Cards */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-zinc-800">
            <h2 className="font-semibold text-zinc-100">
              সব বুকিং রিকোয়েস্ট ({appointments.length})
            </h2>
          </div>

          {appointments.length === 0 ? (
            <div className="p-6 text-sm text-zinc-400">
              কোনো বুকিং পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400 text-xs uppercase bg-zinc-900/70">
                    <th className="p-3.5">রোগী</th>
                    <th className="p-3.5">সার্ভিস ও তারিখ</th>
                    <th className="p-3.5">সিরিয়াল ও সময়</th>
                    <th className="p-3.5">স্ট্যাটাস</th>
                    <th className="p-3.5">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {appointments.map((appt) => {
                    const isBusy = actionLoadingId === appt._id;
                    return (
                      <tr key={appt._id} className="align-top hover:bg-zinc-800/40">
                        <td className="p-3.5 space-y-0.5">
                          <div className="font-medium text-zinc-100">
                            {appt.patientName}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {appt.patientEmail}
                          </div>
                          {appt.patientPhone && (
                            <div className="text-xs text-zinc-400">
                              {appt.patientPhone}
                            </div>
                          )}
                          {appt.notes && (
                            <div className="text-xs text-zinc-300 mt-1 italic">
                              “{appt.notes}”
                            </div>
                          )}
                        </td>

                        <td className="p-3.5 space-y-1">
                          <div className="font-medium text-zinc-200">
                            {appt.serviceName}
                          </div>
                          <div className="text-xs text-zinc-400">
                            তারিখ: {appt.preferredDate}
                          </div>
                        </td>

                        <td className="p-3.5 space-y-1 text-xs">
                          <div>
                            Serial:{" "}
                            <span className="font-semibold text-teal-300">
                              {appt.serialNumber || "—"}
                            </span>
                          </div>
                          <div>
                            Reporting Time:{" "}
                            <span className="font-semibold text-teal-300">
                              {appt.reportingTime || "—"}
                            </span>
                          </div>
                        </td>

                        <td className="p-3.5">
                          {renderStatusBadge(appt.status)}
                        </td>

                        <td className="p-3.5 space-y-2 min-w-[240px]">
                          <input
                            type="text"
                            value={customTimes[appt._id] || ""}
                            onChange={(e) =>
                              setCustomTimes((prev) => ({
                                ...prev,
                                [appt._id]: e.target.value,
                              }))
                            }
                            placeholder="রিপোর্টিং টাইম (ঐচ্ছিক, যেমন: 11:30 AM)"
                            className="w-full px-2.5 py-1.5 rounded-md bg-zinc-800 border border-zinc-700 text-xs text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusAction(appt._id, "confirm")
                              }
                              className="px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-xs font-medium text-white transition cursor-pointer"
                            >
                              {isBusy ? "..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusAction(appt._id, "cancel")
                              }
                              className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-medium text-white transition cursor-pointer"
                            >
                              {isBusy ? "..." : "Cancel"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}