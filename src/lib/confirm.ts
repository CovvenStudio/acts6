// A themed replacement for window.confirm: `if (!(await askConfirm("Excluir X? Detalhe."))) return;`
// The first sentence (up to "?") becomes the title, the rest the description.
// <ConfirmHost /> (in the root layout) shows it.

export interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

type Listener = (request: ConfirmRequest | null) => void;
let listener: Listener | null = null;

export function onConfirmRequest(fn: Listener) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

const dangerVerbs = ["excluir", "tirar", "limpar", "cancelar", "remover", "apagar"];

export function askConfirm(
  message: string,
  options: Partial<Pick<ConfirmRequest, "confirmLabel" | "cancelLabel" | "danger">> = {},
): Promise<boolean> {
  // Fallback while the host isn't mounted (shouldn't happen in the app).
  if (!listener) return Promise.resolve(typeof window !== "undefined" && window.confirm(message));
  const cut = message.indexOf("?");
  const title = cut >= 0 ? message.slice(0, cut + 1).trim() : message.trim();
  const description = cut >= 0 ? message.slice(cut + 1).trim() : "";
  const verb = (title.split(/\s+/)[0] ?? "").replace(/[?.,]/g, "");
  const lower = verb.toLowerCase();
  const danger = options.danger ?? dangerVerbs.includes(lower);
  const confirmLabel =
    options.confirmLabel ??
    (lower === "cancelar"
      ? "Sim, cancelar"
      : verb
        ? verb[0]!.toUpperCase() + verb.slice(1)
        : "Confirmar");
  const cancelLabel = options.cancelLabel ?? (lower === "cancelar" ? "Voltar" : "Cancelar");
  return new Promise((resolve) =>
    listener?.({ title, description, confirmLabel, cancelLabel, danger, resolve }),
  );
}
