import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { isAuthApiError, isAuthSessionMissingError } from "@supabase/supabase-js";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { resetPassword } from "../api/auth.api";
import { getSupabaseClient, isSupabaseAuthConfigured, usesHostedSupabaseAuth } from "../api/supabaseClient";
import { useLocale } from "../i18n";
import { useAuthFieldValidation } from "./useAuthFieldValidation";
import styles from "./ResetPassword.module.css";
import { isPasswordWithinByteLimit, MAX_PASSWORD_BYTES } from "../utils/passwordValidation";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [recoveryCredentials] = useState(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") !== "recovery") return { accessToken: "", refreshToken: "" };
    return { accessToken: hash.get("access_token") ?? "", refreshToken: hash.get("refresh_token") ?? "" };
  });
  const recoveryToken = recoveryCredentials.accessToken;
  const [recoverySessionReady, setRecoverySessionReady] = useState(() => !recoveryToken || !usesHostedSupabaseAuth);
  useEffect(() => {
    if (!recoveryToken) return;
    let active = true;
    const clearRecoveryFragment = () => {
      if (active) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    };
    if (usesHostedSupabaseAuth && isSupabaseAuthConfigured) {
      setRecoverySessionReady(false);
      void getSupabaseClient().auth.setSession({
        access_token: recoveryToken,
        refresh_token: recoveryCredentials.refreshToken,
      }).catch(() => undefined).finally(() => {
        clearRecoveryFragment();
        if (active) setRecoverySessionReady(true);
      });
      return () => { active = false; };
    }
    clearRecoveryFragment();
    if (usesHostedSupabaseAuth) setRecoverySessionReady(true);
    return () => { active = false; };
  }, [recoveryToken, recoveryCredentials.refreshToken]);
  const token = params.get("token") ?? recoveryToken;
  return <ResetPasswordForm key={token} token={token} authSessionReady={recoverySessionReady} />;
}

function ResetPasswordForm({ token, authSessionReady }: { token: string; authSessionReady: boolean }) {
  const { path, t, lang } = useLocale();
  const validation = useAuthFieldValidation();
  const location = useLocation();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<"passwordByteLimitError" | "confirmMismatch" | "resetInvalid" | "resetRequestError" | null>(null);
  const [loading, setLoading] = useState(false);
  const [submission, setSubmission] = useState(0);
  const successMessage = useRef<HTMLParagraphElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const mounted = useRef(false);
  const request = useRef(0);
  const busy = useRef(false);
  const focusIntent = useRef<{ origin: HTMLElement | null } | null>(null);

  const isInvalidRecoveryError = (cause: unknown) => {
    if (isAxiosError(cause)) return cause.response?.status === 400;
    if (isAuthSessionMissingError(cause)) return true;
    return isAuthApiError(cause) && (
      cause.status === 401
      || cause.status === 403
      || ["bad_jwt", "otp_expired", "session_expired", "session_not_found"].includes(cause.code ?? "")
    );
  };

  useEffect(() => {
    if (!usesHostedSupabaseAuth || !authSessionReady) return;
    if (!isSupabaseAuthConfigured) { setError("resetInvalid"); return; }
    let active = true;
    void getSupabaseClient().auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      const session = data.session;
      setError(sessionError || !session || (token && token !== session.access_token) ? "resetInvalid" : null);
    }).catch(() => {
      if (active) setError("resetInvalid");
    });
    return () => { active = false; };
  }, [token, authSessionReady]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current += 1;
      focusIntent.current = null;
    };
  }, []);

  useLayoutEffect(() => { focusIntent.current = null; }, [lang, location.key]);

  useEffect(() => {
    const intent = focusIntent.current;
    if (!intent || loading || (!done && !error)) return;
    const frame = window.requestAnimationFrame(() => {
      if (!mounted.current || focusIntent.current !== intent) return;
      focusIntent.current = null;
      if (document.activeElement !== document.body && document.activeElement !== intent.origin) return;
      if (done) window.scrollTo({ top: 0, behavior: "instant" });
      (done ? successMessage.current : errorMessage.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [done, error, loading, submission, lang, location.key]);

  const validateEdit = (input: HTMLInputElement, nextPassword: string, nextConfirm: string) => {
    validation.onInput(input);
    const mismatchFixed = error === "confirmMismatch" && nextPassword === nextConfirm;
    const byteLimitFixed = error === "passwordByteLimitError"
      && isPasswordWithinByteLimit(nextPassword) && isPasswordWithinByteLimit(nextConfirm);
    if (mismatchFixed || byteLimitFixed) {
      focusIntent.current = null;
      setError(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    focusIntent.current = { origin: document.activeElement instanceof HTMLElement ? document.activeElement : submitter instanceof HTMLElement ? submitter : null };
    setSubmission(value => value + 1);
    setError(null);
    if (!isPasswordWithinByteLimit(password) || !isPasswordWithinByteLimit(confirm)) { setError("passwordByteLimitError"); return; }
    if (password !== confirm) { setError("confirmMismatch"); return; }
    busy.current = true;
    const currentRequest = ++request.current;
    const isCurrent = () => mounted.current && request.current === currentRequest;
    setLoading(true);
    try {
      await resetPassword(token, password);
      if (isCurrent()) setDone(true);
    } catch (cause) {
      if (isCurrent()) setError(isInvalidRecoveryError(cause) ? "resetInvalid" : "resetRequestError");
    }
    finally {
      if (isCurrent()) {
        busy.current = false;
        setLoading(false);
      }
    }
  };

  const missingToken = !token && !usesHostedSupabaseAuth;
  const passwordRejected = error === "passwordByteLimitError" && !isPasswordWithinByteLimit(password);
  const confirmRejected = error === "confirmMismatch"
    || (error === "passwordByteLimitError" && !isPasswordWithinByteLimit(confirm));

  return <main className={styles.page} data-rewind-auth-page data-auth-language={lang} data-auth-state={done ? "success" : error ? "error" : "form"} aria-labelledby="reset-password-title" aria-busy={loading}>
    <section className={styles.card}>
      <Link className={styles.back} to={path("/login")}>← {t("return")}</Link>
      <p className={styles.eyebrow}>{t("accountEyebrow")}</p>
      <h1 className={styles.title} id="reset-password-title">{t("resetTitle")}</h1>
      {missingToken && <p className={styles.missing} role="alert">{t("resetMissing")}</p>}
      {done ? <p ref={successMessage} className={styles.success} role="status" tabIndex={-1}><span className={styles.successText}>{t("resetSuccess")}</span><Link to={path("/login")}>{t("login")}</Link></p> : !missingToken && <form className={styles.form} onSubmit={submit} onInvalidCapture={validation.onInvalid} aria-busy={loading}>
        <div className={styles.field}>
          <label htmlFor="reset-password">{t("newPassword")}</label>
          <div className={styles.passwordField}>
            <input
              className={styles.input}
              id="reset-password"
              name="newPassword"
              type={passwordVisible ? "text" : "password"}
              required
              disabled={loading}
              minLength={8}
              maxLength={MAX_PASSWORD_BYTES}
              autoComplete="new-password"
              value={password}
              onChange={event => {
                const value = event.currentTarget.value;
                setPassword(value);
                validateEdit(event.currentTarget, value, confirm);
              }}
              aria-invalid={passwordRejected || validation.invalid("reset-password")}
              aria-describedby={validation.describedBy("reset-password", `reset-password-hint${passwordRejected ? " reset-password-error" : ""}`)}
            />
            <button type="button" className={styles.passwordVisibility} aria-label={passwordVisible ? t("hidePassword") : t("showPassword")} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(visible => !visible)} disabled={loading}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {passwordVisible && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>
        </div>
        {validation.message("reset-password") && <p className={styles.validation} id="reset-password-validation">{validation.message("reset-password")}</p>}
        <p className={styles.passwordHint} id="reset-password-hint">{t("passwordByteLimitHint")}</p>
        <div className={styles.field}>
          <label htmlFor="reset-password-confirm">{t("confirmPassword")}</label>
          <div className={styles.passwordField}>
            <input
              className={styles.input}
              id="reset-password-confirm"
              name="confirmPassword"
              type={confirmVisible ? "text" : "password"}
              required
              disabled={loading}
              minLength={8}
              maxLength={MAX_PASSWORD_BYTES}
              autoComplete="new-password"
              value={confirm}
              onChange={event => {
                const value = event.currentTarget.value;
                setConfirm(value);
                validateEdit(event.currentTarget, password, value);
              }}
              aria-invalid={confirmRejected || validation.invalid("reset-password-confirm")}
              aria-describedby={validation.describedBy("reset-password-confirm", `reset-password-hint${confirmRejected ? " reset-password-error" : ""}`)}
            />
            <button type="button" className={styles.passwordVisibility} aria-label={confirmVisible ? t("hidePassword") : t("showPassword")} aria-pressed={confirmVisible} onClick={() => setConfirmVisible(visible => !visible)} disabled={loading}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {confirmVisible && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>
        </div>
        {validation.message("reset-password-confirm") && <p className={styles.validation} id="reset-password-confirm-validation">{validation.message("reset-password-confirm")}</p>}
        {error && <p ref={errorMessage} tabIndex={-1} className={styles.error} id="reset-password-error" role="alert">{t(error)}</p>}
        <button className={styles.button} type="submit" aria-busy={loading} disabled={loading || error === "resetInvalid" || error === "confirmMismatch" || !password || !confirm}>{loading ? t("loading") : t("changePassword")}</button>
      </form>}
      {(missingToken || error === "resetInvalid") && <Link className={styles.requestLink} to={path("/forgot-password")}>{t("requestNewResetLink")}</Link>}
    </section>
  </main>;
}
