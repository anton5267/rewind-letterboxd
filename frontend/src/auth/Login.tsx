import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { usesHostedSupabaseAuth } from "../api/supabaseClient";
import styles from "./Login.module.css";
import { useLocale } from "../i18n";
import { useAuthFieldValidation } from "./useAuthFieldValidation";
import { getAuthReturnTo } from "./authReturnTo";
import { readFilmResultOrigin } from "../hooks/useFilmResultReturn";
import { PENDING_PKCE_SIGNUP_CALLBACK } from "./authCallbackState";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login, isAuth, ready } = useAuth();
  const { path, t, lang } = useLocale();
  const validation = useAuthFieldValidation();
  const returnLocation = getAuthReturnTo(location.state, path);
  const cancelLocation = getAuthReturnTo({ returnTo: location.state?.cancelTo }, path);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState<"login" | "confirmation" | "weakPassword" | "profile" | "callback" | "callbackExpired" | null>(null);
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const [providerCallbackError] = useState<"callback" | "callbackExpired" | null>(() => {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const errorCode = query.get("error_code") ?? hash.get("error_code");
    const description = `${query.get("error_description") ?? ""} ${hash.get("error_description") ?? ""}`.toLowerCase();
    if (errorCode === "otp_expired" || description.includes("expired") || description.includes("not found")) return "callbackExpired";
    return query.has("error") || hash.has("error") ? "callback" : null;
  });
  const [pkceConfirmationCallback] = useState(() => !providerCallbackError && (
    new URLSearchParams(window.location.search).has("code")
    || window.sessionStorage.getItem(PENDING_PKCE_SIGNUP_CALLBACK) === "1"
  ));
  const [loading, setLoading] = useState(false);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const mounted = useRef(false);
  const busy = useRef(false);
  const focusScope = useRef(0);
  const errorFocus = useRef<{ scope: number; origin: Element | null } | null>(null);
  const destination = useRef({ to: returnLocation ?? path("/films"), replace: returnLocation !== null });
  destination.current = { to: returnLocation ?? path("/films"), replace: returnLocation !== null };

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; errorFocus.current = null; };
  }, []);

  useLayoutEffect(() => { focusScope.current += 1; errorFocus.current = null; }, [lang, location.key]);

  useEffect(() => {
    if (!providerCallbackError) return;
    window.sessionStorage.removeItem(PENDING_PKCE_SIGNUP_CALLBACK);
    const params = new URLSearchParams(window.location.search);
    ["error", "error_code", "error_description"].forEach((key) => params.delete(key));
    const query = params.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (query ? "?" + query : ""));
    setError(providerCallbackError);
  }, [providerCallbackError]);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") !== "signup" || !hash.has("access_token")) return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    setEmailConfirmed(true);
  }, []);

  useEffect(() => {
    if (!pkceConfirmationCallback || !ready) return;
    if (isAuth) {
      window.sessionStorage.removeItem(PENDING_PKCE_SIGNUP_CALLBACK);
      navigate(destination.current.to, { replace: true });
      return;
    }
    window.sessionStorage.removeItem(PENDING_PKCE_SIGNUP_CALLBACK);
    const params = new URLSearchParams(window.location.search);
    params.delete("code");
    const query = params.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
    setError("callback");
  }, [pkceConfirmationCallback, ready, isAuth, navigate]);

  useEffect(() => {
    const intent = errorFocus.current;
    if (!error || loading || !intent) return;
    const frame = window.requestAnimationFrame(() => {
      if (!mounted.current || errorFocus.current !== intent || focusScope.current !== intent.scope) return;
      errorFocus.current = null;
      if (document.activeElement === document.body || document.activeElement === intent.origin) errorMessage.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [error, loading]);

  const emailRejected = error === "login" || error === "confirmation";
  const passwordRejected = error === "login" || error === "weakPassword";

  const updateCredential = (input: HTMLInputElement, setValue: (value: string) => void, rejected: boolean) => {
    setValue(input.value);
    validation.onInput(input);
    if (rejected) {
      errorFocus.current = null;
      setError(null);
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    const intent = { scope: focusScope.current, origin: document.activeElement };
    errorFocus.current = null;
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
      if (mounted.current) navigate(destination.current.to, { replace: destination.current.replace });
    } catch (cause) {
      if (mounted.current) {
        errorFocus.current = intent;
        const directCode = typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
        const responseCode = isAxiosError(cause) && typeof cause.response?.data === "object" && cause.response.data !== null
          && "code" in cause.response.data ? cause.response.data.code : undefined;
        const code = responseCode ?? directCode;
        setError(code === "email_not_confirmed"
          ? "confirmation"
          : code === "weak_password" ? "weakPassword"
          : usesHostedSupabaseAuth && isAxiosError(cause) ? "profile" : "login");
      }
    } finally {
      if (mounted.current) { busy.current = false; setLoading(false); }
    }
  };

  return (
    <main className={`${styles.page} ${styles.loginPage}`} data-rewind-auth-page aria-labelledby="login-page-title" aria-busy={loading}>
      <div className={styles.card}>
        <button type="button" className={styles.mobileBack} aria-label={t("return")} onClick={() => {
          if (!cancelLocation) return navigate(path("/home"));
          navigate(cancelLocation, { replace: true, state: {
            restoreFilmResult: readFilmResultOrigin(location.state?.filmResultOrigin),
          } });
        }}>←</button>
        <p className={styles.eyebrow}>{t("accountEyebrow")}</p>
        <h1 className={styles.title} id="login-page-title">{t("welcome")}</h1>
        {searchParams.get("passwordChanged") === "1" && <p className={styles.success} role="status">{t("passwordChangedSignIn")}</p>}
        {emailConfirmed && <p className={styles.success} role="status">{t("emailConfirmedSignIn")}</p>}
        <form className={styles.form} onSubmit={submit} onInvalidCapture={validation.onInvalid} aria-busy={loading}>
          <label className={styles.fieldLabel} htmlFor="login-email">{t("email")}</label>
          <input
            id="login-email"
            name="email"
            type="email"
            placeholder={lang === "en" ? "Enter email" : t("email")}
            className={styles.input}
            value={email}
            disabled={loading}
            onChange={(event) => updateCredential(event.currentTarget, setEmail, emailRejected)}
            autoComplete="email"
            maxLength={150}
            aria-invalid={emailRejected || validation.invalid("login-email")}
            aria-describedby={validation.describedBy("login-email", emailRejected ? "login-error" : undefined)}
            required
          />
          {validation.message("login-email") && <p className={styles.validation} id="login-email-validation">{validation.message("login-email")}</p>}
          <label className={styles.fieldLabel} htmlFor="login-password">{t("password")}</label>
          <div className={styles.passwordField}>
            <input
              id="login-password"
              name="password"
              type={passwordVisible ? "text" : "password"}
              placeholder={t("password")}
              className={styles.input}
              value={password}
              disabled={loading}
              onChange={(event) => updateCredential(event.currentTarget, setPassword, passwordRejected)}
              autoComplete="current-password"
              minLength={6}
              maxLength={100}
              aria-invalid={passwordRejected || validation.invalid("login-password")}
              aria-describedby={validation.describedBy("login-password", passwordRejected ? "login-error" : undefined)}
              required
            />
            <button
              type="button"
              className={styles.passwordVisibility}
              aria-label={passwordVisible ? t("hidePassword") : t("showPassword")}
              aria-pressed={passwordVisible}
              onClick={() => setPasswordVisible((visible) => !visible)}
              disabled={loading}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {passwordVisible && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>
          {validation.message("login-password") && <p className={styles.validation} id="login-password-validation">{validation.message("login-password")}</p>}
          <div className={styles.row}>
            <Link className={styles.forgot} to={path("/forgot-password")} state={returnLocation ? { returnTo: returnLocation } : undefined}>
              {t("forgotPassword")}
            </Link>
          </div>
          {error && <p ref={errorMessage} tabIndex={-1} className={styles.error} id="login-error" role="alert">{t(error === "confirmation" ? "emailNotConfirmed" : error === "weakPassword" ? "weakPasswordSignIn" : error === "profile" ? "accountLoadError" : error === "callbackExpired" ? "confirmationLinkExpired" : error === "callback" ? "confirmationCallbackError" : "loginError")}</p>}
          <button type="submit" className={styles.button} aria-busy={loading} disabled={loading}>
            {loading ? t("loggingIn") : t("login")}
          </button>
        </form>
        <p className={styles.footer}>
          {t("noAccount")} <Link to={path("/register")} state={returnLocation ? { returnTo: returnLocation } : undefined}>{t("createOne")}</Link>
        </p>
      </div>
    </main>
  );
}
