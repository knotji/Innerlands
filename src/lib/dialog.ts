// Picture sheets have one interactive control, the button that returns to the result.
// Some in-app browsers treat <dialog> as an ordinary element.
export function openDialog(box: HTMLDialogElement) {
  if (box.hasAttribute("open")) return;
  if (typeof box.showModal === "function" && typeof box.close === "function") {
    box.showModal();
    return;
  }

  const previous = document.activeElement;
  const button = box.querySelector("button");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("open", "");
  box.addEventListener("close", () => {
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }, { once: true });
  button?.focus({ preventScroll: true });
}

// A non-native dialog cannot stop the browser from restoring focus behind it after
// a reload. Capture Tab and Escape even if focus has fallen back to the document.
export function guardDialog(box: HTMLDialogElement) {
  const active = () => box.hasAttribute("open") && box.getAttribute("aria-modal") === "true";
  const focus = () => box.querySelector("button")?.focus({ preventScroll: true });
  const inside = () => {
    if (active() && !box.contains(document.activeElement)) focus();
  };
  const key = (event: KeyboardEvent) => {
    if (!active()) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog(box);
    } else if (event.key === "Tab") {
      event.preventDefault();
      focus();
    }
  };
  document.addEventListener("focusin", inside);
  document.addEventListener("keydown", key, true);
  return () => {
    document.removeEventListener("focusin", inside);
    document.removeEventListener("keydown", key, true);
  };
}

export function closeDialog(box: HTMLDialogElement) {
  if (!box.hasAttribute("open")) return;
  if (typeof box.showModal === "function" && typeof box.close === "function") return box.close();
  box.removeAttribute("open");
  box.dispatchEvent(new Event("close"));
}
