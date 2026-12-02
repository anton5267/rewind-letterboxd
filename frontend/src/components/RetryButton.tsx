import styles from "./RetryButton.module.css";

interface RetryButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  keepFocusWhileBusy?: boolean;
  size?: "standard" | "large";
}

/**
 * Shared retry action for compact API error states.
 * The surrounding surface owns the message and color; this control owns the
 * minimum touch target, focus treatment and disabled/busy affordance.
 */
export default function RetryButton({
  label,
  onClick,
  disabled = false,
  busy = false,
  keepFocusWhileBusy = false,
  size = "standard",
}: RetryButtonProps) {
  return (
    <button
      className={`${styles.button} ${size === "large" ? styles.large : ""}`}
      type="button"
      data-retry-button="true"
      disabled={disabled || (busy && !keepFocusWhileBusy)}
      aria-disabled={busy && keepFocusWhileBusy ? true : undefined}
      aria-busy={busy}
      onClick={() => { if (!disabled && !busy) onClick(); }}
    >
      {label}
    </button>
  );
}
