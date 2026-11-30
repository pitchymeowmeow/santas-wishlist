"use client";

import { useCallback, useEffect, useState } from "react";
import Modal from "../Modal";
import { api } from "../api";

const badge = {
  sent: "green",
  failed: "red",
  pending: "gold",
  sending: "gold",
};

export default function Randomizer({ onChanged }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [reset, setReset] = useState(false);
  const [pw, setPw] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [resetReport, setResetReport] = useState(null);

  const load = useCallback(
    () =>
      api("/api/admin/draw")
        .then(setD)
        .catch((e) => setError(e.message)),
    [],
  );

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function start() {
    setBusy(true);
    setError("");

    try {
      await api("/api/admin/draw", { method: "POST" });
      setConfirm(false);
      setToast("Draw complete – emails are being sent 🎅");
      await load();
      onChanged?.();
    } catch (e) {
      setError(e.message);
      setConfirm(false);
    }

    setBusy(false);
  }

  async function retry(logId) {
    try {
      await api("/api/admin/emails/retry", {
        method: "POST",
        body: logId ? { logId } : {},
      });
      setToast("Retrying…");
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function doReset() {
    setBusy(true);
    setError("");

    try {
      const result = await api("/api/admin/draw/reset", {
        method: "POST",
        body: { password: pw },
      });

      setReset(false);
      setPw("");
      setShowPassword(false);
      setResetReport(result);
      setToast("Previous draw cancelled.");

      await load();
      onChanged?.();
    } catch (e) {
      setError(e.message);
    }

    setBusy(false);
  }

  if (!d) {
    return (
      <section className="card">
        <p>{error || "Loading…"}</p>
      </section>
    );
  }

  const done = d.status === "Completed";
  const failed =
    d.results?.filter((r) => r.emailStatus === "failed").length || 0;
  const sent = d.results?.filter((r) => r.emailStatus === "sent").length || 0;

  return (
    <section className="card">
      <h2 className="section-title">Secret Santa Randomizer</h2>

      <div className="stats">
        {[
          ["Registered", d.totalParticipants],
          ["Verified", d.verified],
          ["Completed wishlists", d.completedWishlists],
          ["Draw status", d.status],
        ].map(([l, n]) => (
          <div className="stat" key={l}>
            <div
              className="n"
              style={
                typeof n === "string"
                  ? { fontSize: "1.5rem", paddingTop: 8 }
                  : undefined
              }
            >
              {n}
            </div>
            <div className="l">{l}</div>
          </div>
        ))}
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {resetReport && (
        <div className="alert" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>Draw Cancellation Report</h3>
          <p>The previous Secret Santa draw has been cancelled.</p>

          <p>
            <b>{resetReport.notified}</b> of <b>{resetReport.total}</b>{" "}
            cancellation emails sent successfully.
          </p>

          {resetReport.failed > 0 && (
            <>
              <p style={{ color: "#A61B29" }}>
                <b>{resetReport.failed} email(s) failed:</b>
              </p>
              <ul>
                {resetReport.failures.map((f, i) => (
                  <li key={i}>
                    {f.name} ({f.email})<div className="muted">{f.error}</div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {resetReport.failed === 0 && (
            <p>Everyone was successfully notified! 🎅</p>
          )}

          <button className="btn small" onClick={() => setResetReport(null)}>
            Close Report
          </button>
        </div>
      )}

      {!done && (
        <>
          {d.blockers.length > 0 && (
            <div className="alert warn">
              <b>Not ready yet:</b>
              <ul style={{ margin: "6px 0 0" }}>
                {d.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="row" style={{ alignItems: "flex-start" }}>
            <div className="grow" style={{ minWidth: 260 }}>
              <h3 style={{ color: "#14532D" }}>
                Eligible participants ({d.eligible.length})
              </h3>
              <div
                className="tablewrap"
                style={{ maxHeight: 280, overflow: "auto" }}
              >
                <table>
                  <tbody>
                    {d.eligible.map((u) => (
                      <tr key={u.id}>
                        <td>#{u.number}</td>
                        <td>{u.name}</td>
                        <td>{u.items}/3</td>
                      </tr>
                    ))}
                    {d.eligible.length === 0 && (
                      <tr>
                        <td className="muted">No verified participants yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grow" style={{ minWidth: 260 }}>
              <h3 style={{ color: "#A61B29" }}>
                Still need a wishlist ({d.needWishlist.length})
              </h3>
              <div
                className="tablewrap"
                style={{ maxHeight: 280, overflow: "auto" }}
              >
                <table>
                  <tbody>
                    {d.needWishlist.map((u) => (
                      <tr key={u.id}>
                        <td>#{u.number}</td>
                        <td>{u.name}</td>
                      </tr>
                    ))}
                    {d.needWishlist.length === 0 && (
                      <tr>
                        <td className="muted">Everyone is ready ✅</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="center" style={{ marginTop: 22 }}>
            <button
              className="btn gold"
              style={{ fontSize: "1.15rem" }}
              disabled={!d.canStart}
              onClick={() => setConfirm(true)}
            >
              🎅 Start Secret Santa
            </button>
          </div>
        </>
      )}

      {done && (
        <>
          <div className="row" style={{ margin: "8px 0" }}>
            <span className="badge green">{sent} sent</span>
            <span className="badge red">{failed} failed</span>
            {d.mailing && <span className="badge gold">sending…</span>}
            <span className="grow" />
            {failed > 0 && (
              <button
                className="btn small"
                onClick={() => retry()}
                disabled={d.mailing}
              >
                Retry all failed
              </button>
            )}
            <button className="btn small danger" onClick={() => setReset(true)}>
              Reset draw…
            </button>
          </div>

          <p className="muted" style={{ marginTop: 0 }}>
            Confidential – this table is visible to administrators only.
          </p>

          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Participant No.</th>
                  <th>Secret Santa No.</th>
                  <th>Giver</th>
                  <th>Giver&apos;s Gmail</th>
                  <th>Assigned Recipient</th>
                  <th>Email Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.results.map((r) => (
                  <tr key={r.assignmentId}>
                    <td>#{r.giverNumber}</td>
                    <td>
                      <b>{r.secretNumber}</b>
                    </td>
                    <td>{r.giverName}</td>
                    <td>{r.giverGmail}</td>
                    <td>
                      {r.receiverName}{" "}
                      <span className="muted">(#{r.receiverNumber})</span>
                    </td>
                    <td>
                      <span className={`badge ${badge[r.emailStatus]}`}>
                        {r.emailStatus}
                      </span>
                      {r.error && (
                        <div
                          className="err"
                          style={{
                            whiteSpace: "normal",
                            maxWidth: 260,
                            fontSize: ".75rem",
                          }}
                        >
                          {r.error}
                        </div>
                      )}
                    </td>
                    <td>
                      {r.emailStatus === "failed" && (
                        <button
                          className="btn small"
                          disabled={d.mailing}
                          onClick={() => retry(r.logId)}
                        >
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {confirm && (
        <Modal title="Start the draw?" onClose={() => setConfirm(false)}>
          <p>
            Are you sure you want to start the Secret Santa draw? Once started,
            every participant will receive their assigned person through Gmail.
          </p>
          <div className="modal-actions">
            <button className="btn ghost" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="btn gold" disabled={busy} onClick={start}>
              {busy ? "Drawing…" : "Confirm and Start Draw"}
            </button>
          </div>
        </Modal>
      )}

      {reset && (
        <Modal
          title="Reset the draw?"
          onClose={() => {
            setReset(false);
            setPw("");
            setShowPassword(false);
          }}
        >
          <p>
            This will cancel the current draw and send a cancellation email to
            every participant. They will be asked to disregard their previous
            assignment and wait for a new one. Their accounts and wishlists will
            remain unchanged. Enter your admin password to continue.
          </p>

          <div style={{ position: "relative", marginTop: 12 }}>
            <input
              type={showPassword ? "text" : "password"}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="Admin password"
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

          {error && <div className="alert">{error}</div>}

          <div className="modal-actions">
            <button
              className="btn ghost"
              onClick={() => {
                setReset(false);
                setPw("");
                setShowPassword(false);
              }}
            >
              Cancel
            </button>
            <button
              className="btn danger"
              disabled={busy || !pw}
              onClick={doReset}
            >
              {busy ? "Resetting…" : "Reset draw"}
            </button>
          </div>
        </Modal>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}
