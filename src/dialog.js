// Our own prompt and confirm, instead of the browser's (whose "don't let this site show dialogs" checkbox we can't hide).
// A native <dialog>: it traps focus, Esc cancels, the backdrop dims; Enter submits.
const BTN = "inline-flex h-9 items-center justify-center rounded-md px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50";
function open(message, { value, ok = "OK", danger = false, placeholder = "" } = {}) {
  const d = document.createElement("dialog"), input = value !== undefined;
  d.className = "m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/30";
  d.innerHTML = `<form method="dialog" class="grid gap-4"><p class="text-sm leading-relaxed"></p>${input ? `<input class="h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />` : ""}
    <div class="flex flex-row-reverse gap-2"><button value="ok" class="${BTN} text-white ${danger ? "bg-red-600 hover:bg-red-700" : "bg-primary hover:bg-primary/90"}"></button><button value="" class="${BTN} border hover:bg-muted">Cancel</button></div></form>`; // OK first, so Enter picks it
  d.querySelector("p").textContent = message;
  d.querySelector("button[value=ok]").textContent = ok;
  const field = d.querySelector("input");
  if (field) (field.value = value), (field.placeholder = placeholder), field.setAttribute("aria-label", message);
  document.body.append(d), d.showModal();
  field ? (field.focus(), field.select()) : d.querySelector(danger ? "button[value='']" : "button[value=ok]").focus(); // a destructive one starts on Cancel
  return new Promise((done) => d.addEventListener("close", () => { done(d.returnValue === "ok" ? (field ? field.value : true) : field ? null : false); d.remove(); }, { once: true }));
}
export const ask = (message, value = "", o) => open(message, { ...o, value }); // → the text, or null if cancelled
export const sure = (message, o) => open(message, o); // → true or false
