import { useState } from "react";

declare global {
  interface Window {
    greet?: (name: string) => Promise<string>;
  }
}

export default function App() {
  const [msg, setMsg] = useState("Built with Husk + Vite + React");

  async function handleGreet() {
    if (!window.greet) {
      setMsg("Husk IPC is not available");
      return;
    }
    const reply = await window.greet("Husk");
    setMsg(reply);
  }

  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        margin: 0,
        background: "#0b1120",
        color: "#e2e8f0",
      }}
    >
      <div
        style={{
          textAlign: "center",
          padding: "2rem 2.5rem",
          border: "1px solid #1e293b",
          borderRadius: 12,
          background: "#0f172a",
        }}
      >
        <h1>Husk Vite React App</h1>
        <p>{msg}</p>
        <button
          onClick={handleGreet}
          style={{
            marginTop: "1rem",
            padding: "0.6rem 1.2rem",
            borderRadius: 8,
            border: 0,
            background: "#38bdf8",
            color: "#082f49",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Greet from Pace
        </button>
      </div>
    </main>
  );
}
