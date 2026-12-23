"use client";

import { signOut } from "next-auth/react";
import { useState, type FormEvent } from "react";

export type ProfileFormValues = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: "STUDENT" | "ADMIN";
  emailNotifications: boolean;
  resultNotifications: boolean;
  includeInLeaderboard: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getApiError(response: Response) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
    return `Request failed with status ${response.status}`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

export default function AccountPanel({
  profile,
}: {
  profile: ProfileFormValues;
}) {
  const [name, setName] = useState(profile.name ?? "");
  const [emailNotifications, setEmailNotifications] = useState(
    profile.emailNotifications,
  );
  const [resultNotifications, setResultNotifications] = useState(
    profile.resultNotifications,
  );
  const [includeInLeaderboard, setIncludeInLeaderboard] = useState(
    profile.includeInLeaderboard,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setIsSaving(true);
    try {
      const response = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          emailNotifications,
          resultNotifications,
          ...(profile.role === "ADMIN" ? { includeInLeaderboard } : {}),
        }),
      });
      if (!response.ok) {
        throw new Error(await getApiError(response));
      }
      setSaved(true);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not save settings.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteAccount() {
    if (
      !window.confirm(
        "Delete your account permanently? All your attempts and results will be removed. This cannot be undone.",
      )
    ) {
      return;
    }
    setError("");
    setIsDeleting(true);
    try {
      const response = await fetch("/api/me/delete", { method: "DELETE" });
      if (!response.ok) {
        throw new Error(await getApiError(response));
      }
      await signOut({ redirectTo: "/" });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not delete your account.",
      );
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8"
        onSubmit={saveProfile}
      >
        <h2 className="text-xl font-semibold text-zinc-950">Profile</h2>
        <div className="mt-5 space-y-5">
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="profile-email"
            >
              Email
            </label>
            <input
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-zinc-500"
              disabled
              id="profile-email"
              readOnly
              value={profile.email ?? "—"}
            />
            <p className="mt-1 text-xs text-zinc-500">
              Email is managed by your Google sign-in account.
            </p>
          </div>
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="profile-name"
            >
              Display name
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              id="profile-name"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </div>
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-zinc-800">
              Notifications
            </legend>
            <label className="flex items-start gap-3 text-sm leading-6 text-zinc-700">
              <input
                checked={emailNotifications}
                className="mt-1 h-4 w-4 accent-indigo-700"
                onChange={(event) => setEmailNotifications(event.target.checked)}
                type="checkbox"
              />
              <span>Email me about test updates and account activity.</span>
            </label>
            <label className="flex items-start gap-3 text-sm leading-6 text-zinc-700">
              <input
                checked={resultNotifications}
                className="mt-1 h-4 w-4 accent-indigo-700"
                onChange={(event) => setResultNotifications(event.target.checked)}
                type="checkbox"
              />
              <span>Email me when official results are released.</span>
            </label>
          </fieldset>
          {profile.role === "ADMIN" && (
            <label className="flex items-start gap-3 rounded-xl bg-zinc-50 p-4 text-sm leading-6 text-zinc-700">
              <input
                checked={includeInLeaderboard}
                className="mt-1 h-4 w-4 accent-indigo-700"
                onChange={(event) => setIncludeInLeaderboard(event.target.checked)}
                type="checkbox"
              />
              <span>
                Include my official attempts in the general leaderboard.
                Admins are excluded from leaderboards unless this is enabled.
              </span>
            </label>
          )}
        </div>

        {error && (
          <p
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {error}
          </p>
        )}
        {saved && (
          <p
            className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            role="status"
          >
            Settings saved.
          </p>
        )}

        <button
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSaving || !name.trim()}
          type="submit"
        >
          {isSaving ? "Saving…" : "Save settings"}
        </button>
      </form>

      <section className="rounded-3xl border border-red-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-semibold text-red-800">Danger zone</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Permanently delete your account and all associated attempts and
          results. This action cannot be undone.
        </p>
        <button
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 font-semibold text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isDeleting}
          onClick={deleteAccount}
          type="button"
        >
          {isDeleting ? "Deleting…" : "Delete my account"}
        </button>
      </section>
    </div>
  );
}
