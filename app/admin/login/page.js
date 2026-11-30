"use client";

import { Santa } from "@/components/Decor";
import { api } from "@/components/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminLogin() {
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      await api("/api/admin/login", {
        method: "POST",
        body: { username, password },
      });

      router.replace("/admin");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="page admin">
      <div className="card narrow">
        <div className="center">
          <Santa size={90} />
        </div>

        <h2>Santa&apos;s Randomizer</h2>
        <p className="center muted">Administrator sign in</p>

        <form onSubmit={submit}>
          <label htmlFor="u">Username or Gmail</label>
          <input
            id="u"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
          />

          <label htmlFor="p">Password</label>

          <div style={{ position: "relative" }}>
            <input
              id="p"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              style={{ paddingRight: 48, width: "100%" }}
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
              style={{
                position: "absolute",
                right: 10,
                top: "50%",
                transform: "translateY(-50%)",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                padding: 5,
                display: "flex",
                alignItems: "center",
                color: "#777",
              }}
            >
              {showPassword ? (
                <svg
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 3l18 18" />
                  <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                  <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 9 7 9 7a16 16 0 0 1-3 3.7" />
                  <path d="M6.6 6.6C4 8.2 3 12 3 12s4 7 9 7a9.8 9.8 0 0 0 4-.8" />
                </svg>
              ) : (
                <svg
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>

          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}

          <div className="center" style={{ marginTop: 22 }}>
            <button className="btn green" disabled={busy}>
              {busy ? "Signing in…" : "Sign In"}
            </button>
          </div>
        </form>

        <p className="center muted">
          Participant?{" "}
          <Link href="/login" className="link">
            Go to participant sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
