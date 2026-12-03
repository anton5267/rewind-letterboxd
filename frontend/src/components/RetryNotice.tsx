import RetryButton from "./RetryButton";

interface RetryNoticeProps {
  id?: string;
  className: string;
  message: string;
  retryLabel: string;
  onRetry: () => void;
  role?: "alert" | "status" | null;
  disabled?: boolean;
  busy?: boolean;
  keepFocusWhileBusy?: boolean;
  messageClassName?: string;
}

/**
 * Shared inline failure state for API-backed sections.
 * The parent supplies its Figma-specific class so visual composition stays local.
 */
export default function RetryNotice({
  id,
  className,
  message,
  retryLabel,
  onRetry,
  role = "alert",
  disabled = false,
  busy = false,
  keepFocusWhileBusy = false,
  messageClassName,
}: RetryNoticeProps) {
  return (
    <p id={id} className={className} role={role ?? undefined}>
      {messageClassName ? <span className={messageClassName}>{message}</span> : message}{messageClassName ? null : " "}
      <RetryButton
        label={retryLabel}
        disabled={disabled}
        busy={busy}
        keepFocusWhileBusy={keepFocusWhileBusy}
        onClick={onRetry}
      />
    </p>
  );
}
