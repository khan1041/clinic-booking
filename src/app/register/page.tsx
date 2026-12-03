


"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, Phone, User, UserPlus } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [password, setPassword] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) return;
        const data = await res.json();
        if (data?.user?.role === "admin") {
          router.replace("/admin");
        } else if (data?.user) {
          router.replace("/");
        }
      } catch {
        // Not logged in
      }
    }

    checkSession();
  }, [router]);

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanName || !cleanEmail || !password) {
      setErrorMsg("নাম, ইমেইল এবং পাসওয়ার্ড দেওয়া বাধ্যতামূলক।");
      return;
    }

    if (password.length < 6) {
      setErrorMsg("পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।");
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "রেজিস্ট্রেশন সম্পন্ন করা যায়নি।");
        return;
      }

      setSuccessMsg("অ্যাকাউন্ট তৈরি হয়েছে। ড্যাশবোর্ডে নেওয়া হচ্ছে...");
      router.replace("/");
      router.refresh();
    } catch {
      setErrorMsg("সার্ভারের সাথে সংযোগ করা যাচ্ছে না।");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-7 space-y-6">
        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-teal-400" />
            <span className="text-xs font-medium text-zinc-400">
              Clinic Desk Portal
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-zinc-100">
            Create account
          </h1>
          <p className="text-xs text-zinc-400">
            অ্যাকাউন্ট খুললে এই ইমেইল ও ফোন নম্বরে অ্যাপয়েন্টমেন্টের তথ্য সংরক্ষিত থাকবে।
          </p>
        </div>

        {/* Register Form */}
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label
              htmlFor="register-name"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              পূর্ণ নাম
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="register-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: Rahat Hasan"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 pl-10 pr-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              ইমেইল ঠিকানা
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="register-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 pl-10 pr-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="register-phone"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              ফোন নম্বর
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="register-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 pl-10 pr-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              পাসওয়ার্ড
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="register-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="অন্তত ৬ অক্ষরের পাসওয়ার্ড"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 pl-10 pr-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-800/70 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-teal-800/70 bg-teal-950/60 px-3.5 py-2.5 text-xs text-teal-200">
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-teal-600 py-2.5 text-sm font-medium text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 transition cursor-pointer flex items-center justify-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? "রেজিস্ট্রেশন হচ্ছে..." : "Create account"}</span>
          </button>
        </form>

        {/* Footer Link to Login */}
        <div className="pt-3 border-t border-zinc-800 text-center text-xs text-zinc-400">
          আগে থেকেই অ্যাকাউন্ট আছে?{" "}
          <Link
            href="/login"
            className="font-medium text-teal-400 hover:text-teal-300 underline underline-offset-4"
          >
            Sign in করুন
          </Link>
        </div>
      </div>
    </div>
  );
}