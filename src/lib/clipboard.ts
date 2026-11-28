/**
 * Copies text to the clipboard. Resolves to false when the browser does not allow it.
 *
 * The modern clipboard API exists only on secure pages (https, or localhost). On a plain
 * http address, such as the site opened by its IP on the local network, it is missing, so
 * the older selection-based way is used there.
 */
export const copyText = async (text: string): Promise<boolean> => {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied or the page is not focused: try the older way below
    }
  }

  const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  document.body.appendChild(field);
  field.select();
  field.setSelectionRange(0, text.length);

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }

  field.remove();
  // Selecting the hidden field took the focus: give it back to the button that was pressed
  focused?.focus();
  return copied;
};
