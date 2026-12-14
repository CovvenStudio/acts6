import { useEffect, useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { AlertTriangle, HelpCircle, Link2 } from "lucide-react";
import { onConfirmRequest, type ConfirmRequest } from "@/lib/confirm";

/** Shows the confirmations asked with askConfirm(), in the app's style. */
export function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  useEffect(
    () =>
      onConfirmRequest((r) => {
        setRequest(r);
        setText(r?.input?.value ?? "");
        setOpen(Boolean(r));
      }),
    [],
  );
  const finish = (ok: boolean) => {
    request?.resolve(ok, text);
    setOpen(false);
  };
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => !o && finish(false)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="confirm-overlay" />
        <AlertDialog.Content className={`confirm-box${request?.danger ? " danger" : ""}`}>
          <span className="confirm-icon" aria-hidden="true">
            {request?.danger ? <AlertTriangle /> : request?.input ? <Link2 /> : <HelpCircle />}
          </span>
          <AlertDialog.Title className="confirm-title">{request?.title}</AlertDialog.Title>
          {request?.description ? (
            <AlertDialog.Description className="confirm-desc">
              {request.description}
            </AlertDialog.Description>
          ) : (
            <AlertDialog.Description className="sr-only">
              Confirme para continuar.
            </AlertDialog.Description>
          )}
          {request?.input && (
            <form
              id="confirm-input-form"
              onSubmit={(e) => {
                e.preventDefault();
                finish(true);
              }}
            >
              <input
                className="confirm-input"
                type={request.input.type}
                value={text}
                placeholder={request.input.placeholder}
                aria-label={request.title}
                autoFocus
                onChange={(e) => setText(e.target.value)}
              />
            </form>
          )}
          <div className="confirm-actions">
            <AlertDialog.Cancel className="confirm-btn ghost" onClick={() => finish(false)}>
              {request?.cancelLabel}
            </AlertDialog.Cancel>
            <AlertDialog.Action className="confirm-btn primary" onClick={() => finish(true)}>
              {request?.confirmLabel}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
