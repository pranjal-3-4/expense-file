import { useState } from "react";
import { Masthead, PaperCollage } from "./Brand.jsx";

export default function AuthScreen({ onSignIn, onSignUp, onGuest, error, busy }) {
  const [mode, setMode] = useState("welcome");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (mode === "signup") await onSignUp({ email, password, displayName });
    else await onSignIn({ email, password });
  }

  return (
    <main className="auth-shell">
      <PaperCollage />
      <div className="auth-content">
        <Masthead />
        {mode === "welcome" ? (
          <section className="paper-panel auth-panel">
            <p className="auth-line">For trips, stays, meals, and everything in between.</p>
            <button className="button button-primary button-wide" onClick={() => setMode("signin")}>Sign in</button>
            <button className="button button-wide" onClick={() => setMode("signup")}>Create an account</button>
            <div className="auth-divider"><span>OR</span></div>
            <button className="button button-guest button-wide" disabled={busy} onClick={onGuest}>Continue without an account</button>
            {error && <p className="notice notice-error" role="alert">{error}</p>}
          </section>
        ) : (
          <section className="paper-panel auth-panel">
            <div className="section-heading">
              <h2>{mode === "signup" ? "Create an account" : "Sign in"}</h2>
              <p>{mode === "signup" ? "Keep your file when you come back." : "Open your expense file."}</p>
            </div>
            <form className="form-stack" onSubmit={submit}>
              {mode === "signup" && <label>Your name<input autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label>}
              <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <label>Password<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required /></label>
              {error && <p className="notice notice-error" role="alert">{error}</p>}
              <button className="button button-primary" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
            </form>
            <div className="auth-bottom row-between">
              <button className="text-button" onClick={() => setMode("welcome")}>Back</button>
              <button className="text-button" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>
                {mode === "signup" ? "I have an account" : "Create an account"}
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
