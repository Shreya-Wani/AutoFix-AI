import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Activity, Database, Server, RefreshCw } from "lucide-react";
import "./style.css";
function App() {
  const [status, setStatus] = useState(["Checking", "Checking"]);
  async function check() {
    try {
      const res = await fetch("/api/health", {
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json();
      setStatus([
        "Online",
        data.database === "connected" ? "Online" : "Unavailable",
      ]);
    } catch {
      setStatus(["Unavailable", "Unknown"]);
    }
  }
  useEffect(() => {
    check();
  }, []);
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-6 py-20">
      <section className="max-w-xl mx-auto">
        <header className="flex gap-3 items-center font-semibold text-xl">
          <Activity className="text-teal-300" />
          AutoFix AI
        </header>
        <h1 className="text-4xl font-semibold tracking-tight mt-16 mb-3">
          System status
        </h1>
        <p className="text-slate-400 mb-8">Local development services</p>
        {[Server, Database].map((Icon, i) => (
          <div
            key={i}
            className="flex gap-4 items-center border-t border-slate-800 py-6"
          >
            <Icon size={20} />
            {["Express API", "MongoDB"][i]}
            <span
              className={
                "ml-auto " +
                (status[i] === "Online" ? "text-teal-300" : "text-amber-300")
              }
            >
              {status[i]}
            </span>
          </div>
        ))}
        <button
          onClick={check}
          className="mt-6 flex gap-2 items-center bg-teal-300 text-slate-950 rounded-lg px-4 py-3 font-medium cursor-pointer"
        >
          <RefreshCw size={16} />
          Check again
        </button>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
