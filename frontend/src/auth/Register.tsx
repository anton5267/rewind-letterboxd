import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import styles from "./Register.module.css";
import { register } from "../api/auth.api";
import { useLocale } from "../i18n";
import { isPasswordWithinByteLimit, MAX_PASSWORD_BYTES } from "../utils/passwordValidation";
import { useAuthFieldValidation } from "./useAuthFieldValidation";
import { getAuthReturnTo } from "./authReturnTo";

export default function Register() {
  const navigate = useNavigate();
  const { path, t, lang } = useLocale();
  const validation = useAuthFieldValidation();
  const location = useLocation();
  const returnLocation = getAuthReturnTo(location.state, path);

  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [nicknameTooShort, setNicknameTooShort] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState<"passwordByteLimitError" | "registrationError" | null>(null);
  const [success, setSuccess] = useState(false);
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submission, setSubmission] = useState(0);
  const successHeading = useRef<HTMLHeadingElement>(null);
  const nicknameInput = useRef<HTMLInputElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const mounted = useRef(false);
  const activeRequest = useRef<object | null>(null);
  const focusGeneration = useRef(0);
  const pendingFocus = useRef<{ scope: number; origin: HTMLElement | null; target: "success" | "error" } | null>(null);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      activeRequest.current = null;
      focusGeneration.current += 1;
      pendingFocus.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    focusGeneration.current += 1;
    pendingFocus.current = null;
  }, [lang, location.key]);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending || loading || (pending.target === "success" ? !success : !error)) return;
    const frame = window.requestAnimationFrame(() => {
      if (pendingFocus.current !== pending) return;
      pendingFocus.current = null;
      if (!mounted.current || focusGeneration.current !== pending.scope) return;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      (pending.target === "success" ? successHeading.current : errorMessage.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [error, success, loading, submission, lang, location.key]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeRequest.current !== null) return;
    if (nickname.trim().length < 3) {
      setNicknameTooShort(true);
      nicknameInput.current?.focus();
      return;
    }
    const request = {};
    activeRequest.current = request;
    const scope = focusGeneration.current;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const origin = submitter instanceof HTMLElement ? submitter : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const isCurrent = () => mounted.current && activeRequest.current === request;
    const requestFocus = (target: "success" | "error") => {
      if (isCurrent() && focusGeneration.current === scope) pendingFocus.current = { scope, origin, target };
    };
    pendingFocus.current = null;
    setSubmission(value => value + 1);
    setError(null);
    if (!isPasswordWithinByteLimit(password)) {
      setError("passwordByteLimitError");
      requestFocus("error");
      activeRequest.current = null;
      return;
    }
    setLoading(true);
    try {
      const { data } = await register(email.trim(), password, nickname.trim(), lang);
      if (!isCurrent()) return;
      setConfirmationRequired(Boolean(data?.confirmationRequired));
      setSuccess(true);
      requestFocus("success");
    } catch {
      if (!isCurrent()) return;
      setError("registrationError");
      requestFocus("error");
    } finally {
      if (isCurrent()) { activeRequest.current = null; setLoading(false); }
    }
  };

  if (success) {
    return (
      <main className={`${styles.page} ${styles.registerPage}`} data-rewind-auth-page data-register-success="true" aria-labelledby="register-success-title" aria-busy={false}>
        <div className={styles.card}>
          <p className={styles.eyebrow}>{t("accountEyebrow")}</p>
          <h1 ref={successHeading} tabIndex={-1} className={styles.title} id="register-success-title" aria-live="polite">{t("accountCreated")}</h1>
          {confirmationRequired && <p className={styles.footer} role="status">{t("confirmEmailBeforeLogin")}</p>}

          <button
            type="button"
            className={`${styles.button} ${styles.successButton}`}
            onClick={() => navigate(path("/login"), { state: returnLocation ? { returnTo: returnLocation } : undefined })}
          >
            {t("goToLogin")}
          </button>
        </div>
      </main>
    );
  }

  const passwordRejected = error === "passwordByteLimitError";

  return (
    <main className={`${styles.page} ${styles.registerPage}`} data-rewind-auth-page data-register-error={error ? "true" : undefined} aria-labelledby="register-page-title" aria-busy={loading}>
      <div className={styles.card}>
        <button type="button" className={styles.mobileBack} aria-label={t("return")} onClick={() => navigate(path("/home"))}>←</button>
        <p className={styles.eyebrow}>{t("accountEyebrow")}</p>
        <h1 className={styles.title} id="register-page-title">{t("createAccount")}</h1>

        <form className={styles.form} onSubmit={submit} onInvalidCapture={validation.onInvalid} aria-busy={loading}>
          <label className={styles.fieldLabel} htmlFor="register-username">{t("username")}</label>
          <input
            ref={nicknameInput}
            id="register-username"
            name="username"
            className={styles.input}
            placeholder={lang === "en" ? "Enter username" : t("username")}
            value={nickname}
            disabled={loading}
            onChange={(e) => { setNickname(e.target.value); setNicknameTooShort(false); validation.onInput(e.currentTarget); }}
            autoComplete="username"
            minLength={3}
            maxLength={50}
            aria-invalid={nicknameTooShort || validation.invalid("register-username")}
            aria-describedby={validation.describedBy("register-username", nicknameTooShort ? "register-username-trim-validation" : undefined)}
            required
          />
          {validation.message("register-username") && <p className={styles.validation} id="register-username-validation">{validation.message("register-username")}</p>}
          {nicknameTooShort && <p className={styles.validation} id="register-username-trim-validation" role="alert">{t("authFieldMinLength").replace("{min}", "3")}</p>}

          <label className={styles.fieldLabel} htmlFor="register-email">{t("email")}</label>
          <input
            id="register-email"
            name="email"
            className={styles.input}
            type="email"
            placeholder={lang === "en" ? "Enter email" : t("email")}
            value={email}
            disabled={loading}
            onChange={(e) => { setEmail(e.target.value); validation.onInput(e.currentTarget); }}
            autoComplete="email"
            maxLength={150}
            aria-invalid={validation.invalid("register-email")}
            aria-describedby={validation.describedBy("register-email")}
            required
          />
          {validation.message("register-email") && <p className={styles.validation} id="register-email-validation">{validation.message("register-email")}</p>}

          <label className={styles.fieldLabel} htmlFor="register-password">{t("password")}</label>
          <div className={styles.passwordField}>
            <input
              id="register-password"
              name="password"
              className={styles.input}
              type={passwordVisible ? "text" : "password"}
              placeholder={t("password")}
              value={password}
              disabled={loading}
              onChange={(e) => {
                const value = e.currentTarget.value;
                setPassword(value);
                validation.onInput(e.currentTarget);
                if (passwordRejected && isPasswordWithinByteLimit(value)) {
                  pendingFocus.current = null;
                  setError(null);
                }
              }}
              autoComplete="new-password"
              minLength={8}
              maxLength={MAX_PASSWORD_BYTES}
              aria-invalid={passwordRejected || validation.invalid("register-password")}
              aria-describedby={validation.describedBy("register-password", `register-password-hint${passwordRejected ? " register-error" : ""}`)}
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
          {validation.message("register-password") && <p className={styles.validation} id="register-password-validation">{validation.message("register-password")}</p>}
          <p className={styles.passwordHint} id="register-password-hint">{t("passwordByteLimitHint")}</p>

          {error && <p ref={errorMessage} tabIndex={-1} className={styles.error} id="register-error" role="alert">{t(error)}</p>}

          <button className={styles.button} type="submit" aria-busy={loading} disabled={loading}>
            {loading ? t("loading") : lang === "en" ? "Create Account" : "Створити акаунт"}
          </button>
        </form>

        <p className={styles.footer}>
          <span>{t("alreadyAccount")}</span>{" "}<Link to={path("/login")} state={returnLocation ? { returnTo: returnLocation } : undefined}>{lang === "en" ? "Log In" : t("login")}</Link>
        </p>
      </div>
    </main>
  );
}
