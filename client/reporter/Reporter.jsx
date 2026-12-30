import { useRef, useState } from "react";
import { Bug, History, X, CheckCircle2 } from "lucide-react";

import Editor from "./Editor";
import "./reporter.css";

export default function Reporter({ page }) {
  const modal = useRef(null);
  const [view, show] = useState("");
  const [busy, lock] = useState(false);
  const [image, setImage] = useState(null);
  const [result, saved] = useState(null);
  const [reports, list] = useState([]);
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
  async function history() {
    open("Recent reports");
    list(null);
    try {
      const response = await fetch("/api/reports", {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error();
      list(await response.json());
    } catch {
      warn("Cannot load reports. Check the local server and MongoDB.");
      list([]);
    }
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
            <p>Waiting · Saved for review. No repair has run.</p>
            <button onClick={history}>View recent reports</button>
          </div>
        )}
        {view === "Recent reports" && (
          <>
            {!reports ? (
              <p>Loading…</p>
            ) : !reports.length && !error ? (
              <p>No reports yet.</p>
            ) : (
              reports.map((r) => (
                <details key={r.reportId}>
                  <summary>
                    {r.page} · {r.status} ·{" "}
                    {new Date(r.createdAt).toLocaleString()}
                    <span>{r.description}</span>
                  </summary>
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
