# Profile Password Visibility — Design

## Goal

Let signed-in members reveal or conceal each password they type in Profile → Account settings → Authentication.

## Approach

Add an independent, localized show/hide control to the current password, new password, and confirmation fields. Reuse the eye SVG and shared 44px visibility-button styling already used by the reset-password form. Each control is `type="button"`, exposes the existing translated `showPassword`/`hidePassword` name and `aria-pressed`, and only changes its own input between `password` and `text`.

## Constraints

- Preserve existing password validation, submission, error, and logout behavior.
- Do not send a request when a visibility control is clicked.
- Do not read, log, or persist password values from the visibility behavior.
- Keep the same behavior in Ukrainian and English.

## Acceptance

- All three fields start concealed.
- Each field can be revealed and concealed independently.
- Each control exposes the matching localized label and pressed state.
- Clicking any visibility control does not submit the form.
- Existing password-settings flows remain green.
