"use client";
import Participants from "@/components/admin/Participants";
import Randomizer from "@/components/admin/Randomizer";
import { api } from "@/components/api";
import { Tree } from "@/components/Decor";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export default function Admin() {
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const load = useCallback(
    () =>
      api("/api/admin/stats")
        .then(setStats)
        .catch((e) => {
          if (e.status === 401) router.replace("/admin/login");
        }),
    [router],
  );
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);
  async function logout() {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    router.replace("/admin/login");
  }

  const cards = stats && [
    ["Total Participants", stats.totalParticipants],
    ["Verified Participants", stats.verified],
    ["Unverified Participants", stats.unverified],
    ["Completed Wishlists", stats.completedWishlists],
    ["Participants Without Wishlists", stats.withoutWishlists],
    ["Total Wishlist Items", stats.totalItems],
    ["Secret Santa Draw", stats.drawStatus],
  ];
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  return (
    <main className="page admin" style={{ maxWidth: 1250 }}>
      <header className="topbar">
        <div className="brand xmas">
          <Tree size={26} /> Santa&apos;s Randomizer
        </div>
        <nav className="nav" aria-label="Admin">
          {[
            ["overview", "Dashboard"],
            ["participants", "Participants"],
            ["draw", "Secret Santa Randomizer"],
          ].map(([k, l]) => (
            <button
              key={k}
              className={tab === k ? "active" : ""}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
        </nav>
        <span className="grow" />
        <button className="btn small ghost" onClick={logout}>
          Log Out
        </button>
      </header>
      <div style={{ height: 18 }} />
      {tab === "overview" && (
        <section className="card">
          <h2 className="section-title">Workshop Overview</h2>
          {!stats ? (
            <p>Loading…</p>
          ) : (
            <>
              <div className="stats">
                {cards.map(([l, n]) => (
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
              <div className="bars">
                <b>Verified participants</b>{" "}
                <span className="muted">
                  {pct(stats.verified, stats.totalParticipants)}%
                </span>
                <div className="bar">
                  <i
                    style={{
                      width: `${pct(stats.verified, stats.totalParticipants)}%`,
                    }}
                  />
                </div>
                <b>Wishlists completed</b>{" "}
                <span className="muted">
                  {pct(stats.completedWishlists, stats.totalParticipants)}%
                </span>
                <div className="bar">
                  <i
                    style={{
                      width: `${pct(stats.completedWishlists, stats.totalParticipants)}%`,
                    }}
                  />
                </div>
              </div>
              <p className="muted">
                Numbers refresh automatically every few seconds.
              </p>
            </>
          )}
        </section>
      )}
      {tab === "participants" && <Participants onChanged={load} />}
      {tab === "draw" && <Randomizer onChanged={load} />}
    </main>
  );
}
