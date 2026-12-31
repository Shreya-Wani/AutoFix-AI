import { useRef, useState, useEffect } from "react";
import { Bug, History, X, CheckCircle2 } from "lucide-react";

import Editor from "./Editor";
import "./reporter.css";

export default function Reporter({ page }) {
  const modal = useRef(null);
  const [view, show] = useState("");
  const [busy, lock] = useState(false);
  const [image, setImage] = useState(null);
  const [result, saved] = useState(null);
  const [reports, list] = useState(null);
  const [connection, connect] = useState("Connecting");
  useEffect(() => {
    const stream = new EventSource("/api/events");
    stream.onmessage = (e) => {
      list(JSON.parse(e.data));
      connect("Live");
    };
    stream.onerror = () => connect("Reconnecting");
    return () => stream.close();
  }, []);
  const active = reports?.filter((r) => r.status !== "Not Fixed").length;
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
      <dialog
        ref={modal}
        className="report-box"
        aria-labelledby="report-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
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
        {error && <p role="alert">{error}</p>}
        {view === "Report a bug" && image && (
          <Editor
            image={image}
            page={page}
            cancel={close}
            busy={busy}
            setBusy={lock}
            done={(data) => {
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
            </div>
            {!reports ? (
              <p>Loading…</p>
            ) : !reports.length && !error ? (
              <p>No reports yet.</p>
            ) : (
              reports.map((r) => (
                <details key={r.reportId}>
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
    PROPOSE_FIX: "Candidate patch",
    NEEDS_CLARIFICATION: "More detail needed",
    NO_DEFECT_FOUND: "No defect identified",
    FAILED: "Agent failed",
    REJECTED: "Patch rejected",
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
