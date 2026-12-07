export function getPaginationFocusTarget(section: HTMLElement | null, direction: "previous" | "next") {
  const buttons = Array.from(section?.querySelectorAll<HTMLButtonElement>("nav button") ?? []);
  const preferred = direction === "next" ? buttons.at(-1) : buttons[0];
  return preferred && !preferred.disabled ? preferred : buttons.find(button => !button.disabled);
}
