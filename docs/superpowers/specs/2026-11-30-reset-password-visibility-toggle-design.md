# Reset password visibility toggles

## Intent

Let a user reveal either password they are entering on the reset-password form to catch typing mistakes, while keeping both values concealed by default.

## Approaches

- **One toggle per field (chosen):** reveal only the new password or its confirmation. This matches the existing login-page control and keeps the two values independently private.
- One shared toggle for both fields: slightly less UI, but reveals the confirmation value even when the user only needs to inspect the first field.
- No reveal control: leaves the reported usability issue unresolved.

## Design and constraints

Add accessible show/hide buttons beside the new-password and confirmation inputs in `ResetPassword`. Reuse the existing localized `showPassword`/`hidePassword` labels and visual treatment from `Login`. Each control changes only its own input between `password` and `text`, exposes its current state with `aria-pressed`, and remains a non-submit button. Password values, reset requests, validation, and recovery-session behavior do not change.

## Acceptance

- Both fields start concealed.
- Each toggle reveals and conceals only its own field.
- Each button has a localized accessible name and announces its pressed state.
- The reset-password flow and password validation remain unchanged.
