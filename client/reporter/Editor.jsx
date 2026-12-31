import { useRef, useState, useLayoutEffect } from "react";
import { Pencil, Square, Undo2, Eraser, LoaderCircle } from "lucide-react";

export default function Editor({ image, page, done, cancel, busy, setBusy }) {
  const canvas = useRef(null),
    active = useRef(null);
  const [zoom, setZoom] = useState(false);
  const [strokes, change] = useState([]);
  const [tool, choose] = useState("Draw");
  const [note, type] = useState("");
  const [error, warn] = useState("");
  function paint(list) {
    const c = canvas.current.getContext("2d");
    c.drawImage(image, 0, 0);
    c.lineWidth = Math.max(3, image.width / 280);
    c.lineJoin = c.lineCap = "round";
    c.strokeStyle = "#e11d48";
    for (const { mode, points } of list) {
      const [x, y] = points[0];
      const [a, b] = points.at(-1);
      if (mode === "Rectangle") c.strokeRect(x, y, a - x, b - y);
      else {
        c.beginPath();
        c.moveTo(x, y);
        for (const point of points) c.lineTo(...point);
        c.stroke();
      }
    }
  }
  useLayoutEffect(() => paint(strokes), [strokes]);
  function point(e) {
    const box = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - box.left) * image.width) / box.width,
      ((e.clientY - box.top) * image.height) / box.height,
    ];
  }
  function start(e) {
    if (tool === "Scroll" || busy || active.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = { id: e.pointerId, mode: tool, points: [point(e)] };
  }
  function move(e) {
    const line = active.current;
    if (line?.id !== e.pointerId) return;
    line.points.push(point(e));
    paint([...strokes, line]);
  }
  function finish(e) {
    const line = active.current;
    if (line?.id !== e.pointerId) return;
    move(e);
    active.current = null;
    const [x, y] = line.points[0];
    const [a, b] = line.points.at(-1);
    const visible =
      line.mode === "Rectangle"
        ? Math.abs(x - a) > 2 && Math.abs(y - b) > 2
        : line.points.some(([u, v]) => Math.hypot(x - u, y - v) > 3);
    if (visible) change([...strokes, line]);
    else paint(strokes);
  }
  async function send() {
    setBusy(true);
    warn("");
    try {
      const blob = await new Promise((resolve) =>
        canvas.current.toBlob(resolve, "image/png"),
      );
      if (!blob || blob.size > 5242880)
        throw Error("Screenshot too large. Reduce your window size and retry.");
      const body = new FormData();
      body.append("page", page);
      body.append("description", note.trim());
      body.append("screenshot", blob, "report.png");
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "X-AutoFix": "report" },
        body,
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      done(data);
    } catch (err) {
      warn(
        err.message?.startsWith("Screenshot")
          ? err.message
          : "Could not confirm submission. Check recent reports before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="tools">
        {[
          ["Draw", Pencil],
          ["Rectangle", Square],
        ].map(([name, Icon]) => (
          <button
            key={name}
            disabled={busy}
            aria-pressed={name === tool}
            onClick={() => choose(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
        <button
          disabled={busy || !strokes.length}
          onClick={() => change(strokes.slice(0, -1))}
        >
          <Undo2 />
          Undo
        </button>
        <button disabled={busy || !strokes.length} onClick={() => change([])}>
          <Eraser />
          Clear
        </button>
      </div>
      <div className="scale">
        <button
          onClick={() => {
            setZoom(!zoom);
            choose("Draw");
          }}
        >
          {zoom ? "Fit screenshot" : "Enlarge screenshot"}
        </button>
        {zoom && (
          <button
            aria-pressed={tool === "Scroll"}
            onClick={() => choose(tool === "Scroll" ? "Draw" : "Scroll")}
          >
            {tool === "Scroll" ? "Resume drawing" : "Scroll"}
          </button>
        )}
      </div>
      <div className={zoom ? "board enlarged" : "board"}>
        <canvas
          aria-label="Mark the problem on this screenshot"
          ref={canvas}
          style={
            tool === "Scroll" ? { touchAction: "pan-y", cursor: "auto" } : {}
          }
          width={image.width}
          height={image.height}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={() => {
            active.current = null;
            paint(strokes);
          }}
        />
      </div>
      <div className="instructions">
        {strokes.length
          ? strokes.length +
            (strokes.length === 1 ? " annotation." : " annotations.")
          : "Draw or box the problem above."}{" "}
        Codex may receive this image, note and shop code. Remove private
        information before sending.
      </div>
      <label htmlFor="note">
        What went wrong?<span>{note.length}/1000</span>
      </label>
      <textarea
        id="note"
        value={note}
        disabled={busy}
        rows="2"
        maxLength={1000}
        placeholder="Describe what happened and what you expected."
        onChange={(e) => type(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button
          className="solid"
          disabled={busy || !note.trim() || !strokes.length}
          onClick={send}
        >
          {busy && (
            <LoaderCircle
              size={17}
              className="report-spinner"
              aria-hidden="true"
            />
          )}
          {busy ? "Sending…" : "Submit report"}
        </button>
      </div>
    </>
  );
}
