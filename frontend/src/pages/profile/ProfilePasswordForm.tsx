import { useEffect, useState } from "react";
import { useLocale } from "../../i18n";
import styles from "../Profile.module.css";
import { MAX_PASSWORD_BYTES, isPasswordWithinByteLimit } from "../../utils/passwordValidation";
import { type ProfileAccountModel } from "./useProfileAccount";
import { type ProfileFeedbackModel } from "./useProfileFeedback";

interface Props {
  account: Pick<
    ProfileAccountModel,
    | "savePassword"
    | "passwordBusy"
    | "currentPassword"
    | "setCurrentPassword"
    | "newPassword"
    | "setNewPassword"
    | "setPasswordConfirmError"
    | "confirmNewPassword"
    | "setConfirmNewPassword"
    | "passwordConfirmError"
  >;
  feedback: Pick<ProfileFeedbackModel, "setError" | "error">;
}

export default function ProfilePasswordForm({ account, feedback }: Props) {
  const {
    savePassword,
    passwordBusy,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    setPasswordConfirmError,
    confirmNewPassword,
    setConfirmNewPassword,
    passwordConfirmError,
  } = account;
  const { setError, error } = feedback;
  const { t } = useLocale();
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  useEffect(() => () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmNewPassword("");
    setPasswordConfirmError(false);
  }, [setCurrentPassword, setNewPassword, setConfirmNewPassword, setPasswordConfirmError]);

  const byteLimitError = t("passwordByteLimitError");
  const changeNewPassword = (value: string) => {
    setNewPassword(value);
    setPasswordConfirmError(false);
    setError(current => current === t("confirmMismatch") || (current === byteLimitError && isPasswordWithinByteLimit(value)) ? "" : current);
  };
  const visibilityButton = (visible: boolean, setVisible: (value: boolean) => void) => <button
    type="button"
    className={styles.passwordVisibility}
    aria-label={visible ? t("hidePassword") : t("showPassword")}
    aria-pressed={visible}
    onClick={() => setVisible(!visible)}
    disabled={passwordBusy}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible && <path d="m4 4 16 16" />}
    </svg>
  </button>;

  return <form id="settings-form-authentication" className={styles.form} aria-labelledby="profile-password-form-title" onSubmit={savePassword} aria-busy={passwordBusy}>
    <h2 id="profile-password-form-title">{t("passwordChangeTitle")}</h2>
    <div className={styles.passwordField}>
      <label htmlFor="profile-current-password">{t("currentPassword")}</label>
      <div className={styles.passwordInput}>
        <input id="profile-current-password" type={currentPasswordVisible ? "text" : "password"} required disabled={passwordBusy} autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
        {visibilityButton(currentPasswordVisible, setCurrentPasswordVisible)}
      </div>
    </div>
    <div className={styles.passwordField}>
      <label htmlFor="profile-new-password">{t("newPassword")}</label>
      <div className={styles.passwordInput}>
        <input id="profile-new-password" type={newPasswordVisible ? "text" : "password"} required disabled={passwordBusy} minLength={8} maxLength={MAX_PASSWORD_BYTES} autoComplete="new-password" value={newPassword} onChange={event => changeNewPassword(event.target.value)} aria-invalid={error === byteLimitError && !isPasswordWithinByteLimit(newPassword)} aria-describedby={`profile-password-hint${error ? " profile-action-error" : ""}`} />
        {visibilityButton(newPasswordVisible, setNewPasswordVisible)}
      </div>
    </div>
    <div className={styles.passwordField}>
      <label htmlFor="profile-confirm-new-password">{t("confirmNewPassword")}</label>
      <div className={styles.passwordInput}>
        <input id="profile-confirm-new-password" type={confirmPasswordVisible ? "text" : "password"} required disabled={passwordBusy} maxLength={MAX_PASSWORD_BYTES} autoComplete="new-password" value={confirmNewPassword} onChange={e => { setConfirmNewPassword(e.target.value); setPasswordConfirmError(false); setError(current => current === t("confirmMismatch") ? "" : current); }} aria-invalid={passwordConfirmError} aria-describedby={passwordConfirmError ? "profile-action-error" : undefined} />
        {visibilityButton(confirmPasswordVisible, setConfirmPasswordVisible)}
      </div>
    </div>
    <p className={styles.passwordHint} id="profile-password-hint">{t("passwordByteLimitHint")}</p>
    <button className={styles.primaryButton} type="submit" disabled={passwordBusy}>{passwordBusy ? t("saving") : t("changePassword")}</button>
  </form>;
}
