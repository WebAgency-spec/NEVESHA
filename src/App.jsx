import { useEffect, useState } from "react";

const initialStatus = {
  api: "checking",
  database: "checking",
  schemaReady: false
};

function StatusPill({ value }) {
  const label = value === "connected" || value === "online"
    ? "Connected"
    : value === "checking"
      ? "Checking"
      : value === "not_configured"
        ? "Needs setup"
        : "Unavailable";

  return <span className={`status-pill ${value}`}><i />{label}</span>;
}

export default function App() {
  const [status, setStatus] = useState(initialStatus);
  const [checkedAt, setCheckedAt] = useState("");

  useEffect(() => {
    let active = true;

    async function checkStatus() {
      try {
        const response = await fetch("/api/status", { headers: { Accept: "application/json" } });
        const data = await response.json();
        if (!active) return;

        setStatus({
          api: data.api === "online" ? "online" : "unavailable",
          database: data.database ?? "unavailable",
          schemaReady: Boolean(data.schemaReady)
        });
        setCheckedAt(new Date().toLocaleTimeString());
      } catch {
        if (!active) return;
        setStatus({ api: "unavailable", database: "unavailable", schemaReady: false });
      }
    }

    checkStatus();
    const timer = window.setInterval(checkStatus, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="NEVESHA home">
          <span className="brand-mark">N</span>
          <span>NEVESHA</span>
        </a>
        <div className="topbar-right"><span className="market-dot" /> CLOUD EDITION</div>
      </header>

      <section className="hero">
        <p className="eyebrow">MARKET INTELLIGENCE PLATFORM</p>
        <h1>A clearer view<br /><em>of every market move.</em></h1>
        <p className="intro">
          Your market workspace is taking shape. The cloud services below show
          whether the application and its database are connected.
        </p>
      </section>

      <section className="connection-panel" aria-labelledby="connection-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">INFRASTRUCTURE</p>
            <h2 id="connection-title">Connection status</h2>
          </div>
          <span className="refresh-label">AUTO-CHECK · 15 SEC</span>
        </div>

        <div className="service-row">
          <div className="service-icon render-icon">R</div>
          <div className="service-copy">
            <strong>Application server</strong>
            <span>NEVESHA API · Render</span>
          </div>
          <StatusPill value={status.api} />
        </div>

        <div className="service-row">
          <div className="service-icon neon-icon">N</div>
          <div className="service-copy">
            <strong>Database</strong>
            <span>PostgreSQL · Neon</span>
          </div>
          <StatusPill value={status.database} />
        </div>

        <div className="panel-foot">
          <span>{status.schemaReady ? "Database tables are ready." : "Database schema is waiting for a successful connection."}</span>
          <span>{checkedAt ? `LAST CHECK · ${checkedAt}` : "WAITING FOR FIRST CHECK"}</span>
        </div>
      </section>

      <footer className="footer">
        <span>NEVESHA <span className="muted">/ BUILDING THE FOUNDATION</span></span>
        <span>MARKET DATA WILL BE LABELLED BY SOURCE AND DELAY</span>
      </footer>
    </main>
  );
}
