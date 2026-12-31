import { useRef, useState, useEffect } from "react";
import { Bug, History, X, CheckCircle2 } from "lucide-react";

import Editor from "./Editor";
import "./reporter.css";

export default function Reporter({ page }) {
  const modal = useRef(null);
  const previousRevision = useRef(null);
  const waiting = useRef(false);
  const drafting = useRef(false);
  const [pending, setPending] = useState(false);
  function reload() {
    try {
      sessionStorage.setItem(
        "autofix.openHistory",
        previousRevision.current ?? "",
      );
    } catch {
      // Storage can be disabled. A verified update still needs to load.
    }
    location.reload();
  }
  function finishDraft() {
    drafting.current = false;
    if (waiting.current) reload();
  }
  const [view, show] = useState("");
  const [busy, lock] = useState(false);
  const [image, setImage] = useState(null);
  const [result, saved] = useState(null);
  const [notice, notify] = useState(false);
  const [reports, list] = useState(null);
  const [connection, connect] = useState("Connecting");
  useEffect(() => {
    const stream = new EventSource("/api/events");
    const version = document.querySelector(
      'meta[name="autofix-build"]',
    )?.content;
    stream.addEventListener("release", (event) => {
      if (version && event.data !== version) {
        if (drafting.current) {
          waiting.current = true;
          setPending(true);
        } else reload();
      }
    });
    stream.onmessage = (e) => {
      const rows = JSON.parse(e.data);
      list(rows);
      connect("Live");
      // A restart creates a new build ID without creating a new repair.
      const last = rows.find((row) => row.commit);
      const revision = last?.revertCommit ?? last?.commit ?? "";
      previousRevision.current ??= revision;
      try {
        const prior = sessionStorage.getItem("autofix.openHistory");
        if (prior !== null) {
          sessionStorage.removeItem("autofix.openHistory");
          notify(Boolean(revision) && prior !== revision);
        }
      } catch {
        // History remains accessible when session storage is unavailable.
      }
    };
    stream.onerror = () => connect("Reconnecting");
    return () => stream.close();
  }, []);
  const active = reports?.filter((r) =>
    ["Waiting", "Working"].includes(r.status),
  ).length;
  const lastRelease = reports?.find((r) => r.commit);
  const latest = lastRelease?.status === "Fixed" ? lastRelease : null;
  async function undo() {
    if (
      !latest ||
      !window.confirm(
        "Undo the last verified fix? This restores the previous cart, including its original defect.",
      )
    )
      return;
    if (!modal.current.open) history();
    lock(true);
    warn("");
    try {
      const response = await fetch("/api/fixes/undo", {
        method: "POST",
        headers: { "X-AutoFix": "undo", "X-Fix-Commit": latest.commit },
      });
      if (!response.ok) warn((await response.json()).error);
    } catch {
      warn("Unable to confirm undo. Check report history.");
    } finally {
      lock(false);
    }
  }
  const current =
    reports?.find((r) => r.reportId === result?.reportId) ?? result;
  const [error, warn] = useState("");
  function open(title) {
    warn("");
    show(title);
    if (!modal.current.open) modal.current.showModal();
  }
  function close() {
    if (!busy) modal.current.close();
  }
  async function capture() {
    drafting.current = true;
    lock(true);
    try {
      const { toCanvas } = await import("html-to-image");
      await document.fonts.ready;
      const node = document.getElementById("root");
      const w = node.scrollWidth,
        h = node.scrollHeight;
      const pixelRatio = Math.min(
        1.5,
        4096 / w,
        4096 / h,
        Math.sqrt(5500000 / (w * h)),
      );
      const snapshot = await toCanvas(node, {
        width: w,
        height: h,
        pixelRatio,
        backgroundColor: "#fafbfd",
        filter: (n) => !n.matches?.(".report-ui,dialog"),
      });
      setImage(snapshot);
      open("Report a bug");
    } catch {
      open("Capture failed");
      warn("Could not capture the page. Reload and try again.");
    } finally {
      lock(false);
    }
  }
  function history() {
    notify(false);
    open("Recent reports");
  }
  return (
    <div className="report-ui">
      <button disabled={busy} className="trigger" onClick={capture}>
        <Bug size={17} />
        Report a bug
      </button>
      <button
        className="recent"
        disabled={busy}
        aria-label="Recent reports"
        title="Recent reports"
        onClick={history}
      >
        <History size={19} />
        {active > 0 && <b>{active}</b>}
      </button>
      {notice && lastRelease && !view && (
        <div role="status" className="release-notice">
          <span>{latest ? "Verified fix published" : "Last fix reverted"}</span>
          <button onClick={history}>Details</button>
          {latest && (
            <button disabled={busy || active > 0} onClick={undo}>
              Undo Last Fix
            </button>
          )}
          <button
            aria-label="Dismiss release notice"
            onClick={() => notify(false)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <dialog
        ref={modal}
        className="report-box"
        aria-labelledby="report-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          finishDraft();
          show("");
          setImage(null);
        }}
      >
        <div className="report-heading">
          <h2 id="report-title">{view}</h2>
          <button
            disabled={busy}
            aria-label="Close report window"
            onClick={close}
          >
            <X />
          </button>
        </div>
        {pending && (
          <p role="status">
            Update ready. The page will reload after you submit or close this
            report.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {view === "Report a bug" && image && (
          <Editor
            image={image}
            page={page}
            cancel={close}
            busy={busy}
            setBusy={lock}
            done={(data) => {
              finishDraft();
              saved(data);
              show("Report saved");
            }}
          />
        )}
        {view === "Report saved" && (
          <div className="success">
            <CheckCircle2 />
            <p>{result.reportId}</p>
            <Progress report={current} />
            <small>{connection}</small>
            <button onClick={history}>View recent reports</button>
          </div>
        )}
        {view === "Recent reports" && (
          <>
            <div className="live" role="status">
              {connection} · {active || 0} active
              {latest && (
                <button
                  className="undo-fix"
                  onClick={undo}
                  disabled={busy || active > 0}
                >
                  Undo Last Fix
                </button>
              )}
            </div>
            {!reports ? (
              <p>Loading…</p>
            ) : !reports.length && !error ? (
              <p>No reports yet.</p>
            ) : (
              reports.map((r) => (
                <details key={r.reportId} open={!!r.commit && r === reports[0]}>
                  <summary>
                    {r.page} · {r.status} {r.position ? "#" + r.position : ""} ·{" "}
                    {new Date(r.createdAt).toLocaleString()}
                    <span>{r.description}</span>
                  </summary>
                  <Progress report={r} />
                  <p>{r.reportId}</p>
                  <img
                    loading="lazy"
                    alt="Saved annotated screenshot"
                    src={"/api/reports/" + r.reportId + "/screenshot"}
                  />
                </details>
              ))
            )}
          </>
        )}
      </dialog>
    </div>
  );
}

function Progress({ report }) {
  const agent = report.agent?.decision ? report.agent : null;
  const labels = {
    PROPOSE_FIX: report.commit ? "Verified patch" : "Candidate patch",
    NEEDS_CLARIFICATION: "More detail needed",
    NO_DEFECT_FOUND: "No defect identified",
    FAILED: "Agent failed",
    REJECTED: "Patch rejected",
    LIMIT_REACHED: "Usage limit reached",
    USAGE_UNAVAILABLE: "Usage check failed",
    DISABLED: "Agent disabled",
    TIMEOUT: "Time limit reached",
  };
  return (
    <div className="progress" aria-live="polite">
      <strong>
        {report.status}
        {report.position ? " · Queue position " + report.position : ""}
      </strong>
      {agent && (
        <div className="agent-result">
          <b>{labels[agent.decision]}</b>
          {agent.rootCause && <p>{agent.rootCause}</p>}
          {agent.explanation && <p>{agent.explanation}</p>}
          {agent.targets?.length > 0 && (
            <p>Proposed edits · {agent.targets.join(", ")}</p>
          )}
          {agent.model && (
            <small>
              {agent.model} · {(agent.durationMs / 1000).toFixed(1)} s
            </small>
          )}
        </div>
      )}
      <p>{report.message}</p>
      {report.commit && (
        <p>
          Fix <code>{report.commit.slice(0, 8)}</code>
          {report.revertCommit && (
            <>
              {" "}
              · Reverted by <code>{report.revertCommit.slice(0, 8)}</code>
            </>
          )}
        </p>
      )}
      {report.verification?.build === "passed" &&
        report.verification.regressions === "passed" &&
        report.verification.browser === "passed" &&
        !report.verification.remaining?.length &&
        !report.verification.remainingTests?.length && (
          <p>
            Pricing tests, build and browser checks passed before publication.
          </p>
        )}
      <ol>
        {report.events
          ?.filter((e, i, a) => e.status !== a[i - 1]?.status)
          .map((event, i) => (
            <li key={i} title={event.message}>
              {event.status}
            </li>
          ))}
      </ol>
    </div>
  );
}
