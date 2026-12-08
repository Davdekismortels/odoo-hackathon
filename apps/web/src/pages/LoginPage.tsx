import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Globe, KeyRound } from "lucide-react";
import { useAuthStore } from "../store/auth.store";
import { authApi } from "../lib/auth.api";

const EyeIcon = ({ open }: { open: boolean }) =>
  open ? <Eye size={16} strokeWidth={2} /> : <EyeOff size={16} strokeWidth={2} />;

type AuthMode = "login" | "forgot" | "reset";

function validateStrongPassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 72) return "Password must be at most 72 characters.";
  if (!/[A-Z]/.test(password)) return "Include at least one uppercase letter.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Include at least one special character.";
  return null;
}

function getPasswordStrength(password: string): number {
  let s = 0;
  if (password.length >= 8) s++;
  if (/[A-Z]/.test(password)) s++;
  if (/[0-9]/.test(password)) s++;
  if (/[^A-Za-z0-9]/.test(password)) s++;
  return s;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? "/dashboard";
  const { login, isLoading } = useAuthStore();

  const [mode, setMode] = useState<AuthMode>("login");
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);

  // Forgot / Reset password state
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setError(null);
  };

  const switchMode = (nextMode: AuthMode) => {
    setError(null);
    setSuccessMsg(null);
    if (nextMode === "forgot") {
      setRecoveryEmail(form.email);
      setDevResetToken(null);
    }
    setMode(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) {
      setError("Email and password are required.");
      return;
    }
    setError(null);
    setSuccessMsg(null);
    try {
      await login(form.email, form.password);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message ?? "Invalid email or password.";
      setError(msg);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = recoveryEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setRecoveryLoading(true);
    try {
      const res = await authApi.forgotPassword(trimmed);
      setSuccessMsg(res.message);
      if (res.devResetToken) {
        setDevResetToken(res.devResetToken);
        setResetToken(res.devResetToken);
      }
      setMode("reset");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message ?? "Unable to process password reset request.";
      setError(msg);
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken.trim()) {
      setError("Reset token is required.");
      return;
    }
    const pwErr = validateStrongPassword(newPassword);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setRecoveryLoading(true);
    try {
      await authApi.resetPassword(resetToken.trim(), newPassword);
      setForm((f) => ({ email: recoveryEmail.trim() || f.email, password: "" }));
      setNewPassword("");
      setConfirmPassword("");
      setResetToken("");
      setDevResetToken(null);
      setMode("login");
      setSuccessMsg("Your password has been reset. Sign in with your new password.");
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { error?: { message?: string; details?: { message: string }[] } } } })
        ?.response?.data?.error;
      setError(errData?.details?.[0]?.message ?? errData?.message ?? "Invalid or expired reset token.");
    } finally {
      setRecoveryLoading(false);
    }
  };

  const pwStrength = getPasswordStrength(newPassword);
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][pwStrength];
  const strengthClass = ["", "strength--weak", "strength--fair", "strength--good", "strength--strong"][pwStrength];

  return (
    <div className="auth-page">
      {/* Form side */}
      <div className="auth-card">
        <Link to="/" className="auth-logo">
          <Globe size={22} className="auth-logo-icon" />
          <span className="auth-logo-text">Traveloop</span>
        </Link>

        {mode === "login" && (
          <>
            <h1 className="auth-title">Welcome back</h1>
            <p className="auth-subtitle">Sign in to continue planning your adventures</p>

            {successMsg && (
              <div className="alert alert--success" role="status" style={{ marginBottom: "1rem" }}>
                {successMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="auth-form" noValidate>
              <div className="field">
                <label htmlFor="login-email" className="field-label">Email address</label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="field-input"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={handleChange}
                />
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="login-password" className="field-label">Password</label>
                  <button
                    type="button"
                    className="auth-link"
                    onClick={() => switchMode("forgot")}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: "0.85rem" }}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="field-input-wrap">
                  <input
                    id="login-password"
                    name="password"
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    className="field-input"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={handleChange}
                  />
                  <button
                    type="button"
                    className="field-eye-btn"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Toggle password visibility"
                  >
                    <EyeIcon open={showPw} />
                  </button>
                </div>
              </div>

              {error && <div className="alert alert--error" role="alert">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn--full"
                disabled={isLoading}
                style={{ marginTop: "0.5rem" }}
              >
                {isLoading ? <span className="spinner" /> : "Sign in"}
              </button>
            </form>

            <p className="auth-footer">
              Don&apos;t have an account?{" "}
              <Link to="/signup" className="auth-link">Create one free</Link>
            </p>
          </>
        )}

        {mode === "forgot" && (
          <>
            <h1 className="auth-title">Forgot password</h1>
            <p className="auth-subtitle">Enter your account email and we&apos;ll generate a one-time reset token.</p>

            <form onSubmit={handleForgotSubmit} className="auth-form" noValidate>
              <div className="field">
                <label htmlFor="forgot-email" className="field-label">Email address</label>
                <input
                  id="forgot-email"
                  name="recoveryEmail"
                  type="email"
                  autoComplete="email"
                  required
                  className="field-input"
                  placeholder="you@example.com"
                  value={recoveryEmail}
                  onChange={(e) => {
                    setRecoveryEmail(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              {error && <div className="alert alert--error" role="alert">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn--full"
                disabled={recoveryLoading}
                style={{ marginTop: "0.5rem" }}
              >
                {recoveryLoading ? <span className="spinner" /> : "Send reset token"}
              </button>
            </form>

            <div className="auth-footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => switchMode("login")}
                style={{ padding: "0.25rem 0.5rem" }}
              >
                <ArrowLeft size={15} /> Back to sign in
              </button>
              <button
                type="button"
                className="auth-link"
                onClick={() => switchMode("reset")}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: "0.875rem" }}
              >
                Already have a token?
              </button>
            </div>
          </>
        )}

        {mode === "reset" && (
          <>
            <h1 className="auth-title">Set new password</h1>
            <p className="auth-subtitle">Paste your reset token and choose a strong new password.</p>

            {successMsg && (
              <div className="alert alert--success" role="status" style={{ marginBottom: "1rem" }}>
                {successMsg}
              </div>
            )}

            {devResetToken && (
              <div
                className="alert"
                style={{
                  marginBottom: "1rem",
                  background: "rgba(37, 99, 235, 0.12)",
                  border: "1px solid rgba(37, 99, 235, 0.3)",
                  color: "#93C5FD",
                  wordBreak: "break-all",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 600, marginBottom: "0.25rem" }}>
                  <KeyRound size={14} /> Dev Reset Token (auto-filled)
                </div>
                <code style={{ fontSize: "0.8rem" }}>{devResetToken}</code>
              </div>
            )}

            <form onSubmit={handleResetSubmit} className="auth-form" noValidate>
              <div className="field">
                <label htmlFor="reset-token" className="field-label">Reset token</label>
                <input
                  id="reset-token"
                  name="resetToken"
                  type="text"
                  autoComplete="off"
                  required
                  className="field-input"
                  placeholder="Paste your one-time reset token"
                  value={resetToken}
                  onChange={(e) => {
                    setResetToken(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              <div className="field">
                <label htmlFor="reset-new-password" className="field-label">New password</label>
                <div className="field-input-wrap">
                  <input
                    id="reset-new-password"
                    name="newPassword"
                    type={showNewPw ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    className="field-input"
                    placeholder="Min. 8 chars, uppercase, number, symbol"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setError(null);
                    }}
                  />
                  <button
                    type="button"
                    className="field-eye-btn"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label="Toggle new password visibility"
                  >
                    <EyeIcon open={showNewPw} />
                  </button>
                </div>
                {newPassword && (
                  <div className="strength-bar">
                    <div className={`strength-fill ${strengthClass}`} style={{ width: `${pwStrength * 25}%`, flexGrow: 0 }} />
                    <div style={{ flex: 1, height: 4, background: "var(--color-border)", borderRadius: 99 }} />
                    {strengthLabel && <span className={`strength-label ${strengthClass}`}>{strengthLabel}</span>}
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="reset-confirm-password" className="field-label">Confirm new password</label>
                <input
                  id="reset-confirm-password"
                  name="confirmPassword"
                  type={showNewPw ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  className="field-input"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              {error && <div className="alert alert--error" role="alert">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn--full"
                disabled={recoveryLoading}
                style={{ marginTop: "0.5rem" }}
              >
                {recoveryLoading ? <span className="spinner" /> : "Reset password"}
              </button>
            </form>

            <div className="auth-footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => switchMode("login")}
                style={{ padding: "0.25rem 0.5rem" }}
              >
                <ArrowLeft size={15} /> Back to sign in
              </button>
              <button
                type="button"
                className="auth-link"
                onClick={() => switchMode("forgot")}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: "0.875rem" }}
              >
                Request a new token
              </button>
            </div>
          </>
        )}
      </div>

      {/* Visual side */}
      <div className="auth-visual" aria-hidden="true">
        <div className="auth-visual-inner">
          <div className="auth-quote">
            <p className="auth-quote-text">&ldquo;The world is a book, and those who do not travel read only one page.&rdquo;</p>
            <p className="auth-quote-author">— Saint Augustine</p>
          </div>
          <div className="auth-cities">
            {["Paris", "New York", "Tokyo", "Istanbul", "Rome", "Bali"].map((city) => (
              <span key={city} className="city-chip">{city}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
