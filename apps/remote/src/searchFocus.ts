// The Search field, so a re-tap on the Search tab can focus it inside the tap (iOS needs that to open the keyboard).
let input: HTMLInputElement | null = null;

export function registerSearchInput(el: HTMLInputElement | null): void {
  input = el;
}

export function focusSearchInput(): boolean {
  if (!input) return false;
  input.focus();
  return true;
}
