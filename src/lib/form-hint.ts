// The browser's own "Preencha este campo" bubbles look native: <FormHintHost /> (in the root
// layout) replaces them with one in the app's style. Forms can also point at a field themselves:
// `showFormHint(element, "Escolha pelo menos um diácono.")`.

type Listener = (target: Element, message: string) => void;
let listener: Listener | null = null;

export function onFormHint(fn: Listener) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

export function showFormHint(target: Element | null | undefined, message: string) {
  if (!target) return;
  if (listener) listener(target, message);
  else if (typeof window !== "undefined") window.alert(message);
}

/** A Portuguese message for a field that failed the browser's validation. */
export function validationText(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const v = el.validity;
  const input = el instanceof HTMLInputElement ? el : null;
  if (v.valueMissing) {
    if (el instanceof HTMLSelectElement) return "Escolha uma opção.";
    if (input?.type === "checkbox") return "Marque esta opção.";
    if (input?.type === "radio") return "Escolha uma das opções.";
    if (input?.type === "file") return "Escolha um arquivo.";
    return "Preencha este campo.";
  }
  if (v.typeMismatch) {
    if (input?.type === "email") return "Digite um e-mail válido.";
    if (input?.type === "url") return "Digite um endereço válido (https://…).";
    return "Valor inválido.";
  }
  if (v.tooShort && input) return `Use pelo menos ${input.minLength} caracteres.`;
  if (v.tooShort && el instanceof HTMLTextAreaElement)
    return `Use pelo menos ${el.minLength} caracteres.`;
  if (v.tooLong) return "Texto longo demais.";
  if (v.rangeUnderflow && input)
    return input.type === "date" ? "Escolha uma data mais tarde." : `O mínimo é ${input.min}.`;
  if (v.rangeOverflow && input)
    return input.type === "date" ? "Escolha uma data mais cedo." : `O máximo é ${input.max}.`;
  if (v.badInput) return input?.type === "number" ? "Digite um número." : "Valor inválido.";
  if (v.stepMismatch) return "Use um valor válido.";
  if (v.patternMismatch) return input?.title || "Formato inválido.";
  return el.validationMessage || "Verifique este campo.";
}
