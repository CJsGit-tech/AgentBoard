/** Copy text for pasting into Claude or Codex. Falls back to a hidden selection when the Clipboard API is refused. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return copyBySelection(text); }
}

function copyBySelection(text: string) {
  const box = document.createElement("textarea");
  box.value = text; box.setAttribute("readonly", ""); box.style.position = "fixed"; box.style.opacity = "0";
  document.body.appendChild(box); box.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { box.remove(); }
}
