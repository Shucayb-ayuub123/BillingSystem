"use client";

import Link from "next/link";
import { useState } from "react";
import { MailQuestion } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { Alert, Button, Field, Input } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [resetUrl, setResetUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setResetUrl("");
    setLoading(true);
    try {
      const res = await api<{ message: string; resetUrl?: string }>(
        "/api/auth/forgot-password",
        { method: "POST", body: JSON.stringify({ email }) }
      );
      setMessage(res.message);
      if (res.resetUrl) setResetUrl(res.resetUrl);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-900">Forgot password</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter your email and we&apos;ll send you a reset link.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        {message && <Alert tone="green">{message}</Alert>}
        {resetUrl && (
          <Alert tone="blue">
            Email delivery is not configured. Use this link to reset your password:{" "}
            <Link href={resetUrl.replace(/^https?:\/\/[^/]+/, "")} className="underline">
              Reset password
            </Link>
          </Alert>
        )}
        <Field label="Email address">
          <Input
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" loading={loading} className="w-full">
          <MailQuestion className="h-4 w-4" /> Send reset link
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        Remembered it?{" "}
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
