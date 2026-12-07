import { useState, type ReactNode } from "react";
import { BadgeCheck, BookOpen, DoorOpen, Inbox, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-wordmark" role="img" aria-label="acts6" />
    </div>
  );
}
/** The person's Google photo when there is one, otherwise their initials. */
export function Avatar({
  name,
  variant = 0,
  photo = null,
}: {
  name: string;
  variant?: number;
  photo?: string | null | undefined;
}) {
  const [broken, setBroken] = useState(false);
  if (photo && !broken)
    return (
      <img
        className="avatar avatar-photo"
        src={photo}
        alt=""
        title={name}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    );
  return (
    <span
      className={`avatar ${variant % 3 === 1 ? "blue" : variant % 3 === 2 ? "amber" : ""}`}
      title={name}
    >
      {name
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
/** Icon for a responsibility inside a culto: a Bible for devotional/prayer, and so on. */
export function DutyIcon({ name, size = 14 }: { name: string; size?: number }) {
  const n = name.toLowerCase();
  const Icon = /devocional|ora[çc][ãa]o|palavra|leitura|b[íi]blia/.test(n)
    ? BookOpen
    : /almo[çc]o|refei|lanche|cozinha/.test(n)
      ? UtensilsCrossed
      : /abertura|recep/.test(n)
        ? DoorOpen
        : BadgeCheck;
  return <Icon size={size} strokeWidth={1.75} aria-label={name} className="duty-icon" />;
}
/** The duty names after an icon, e.g. "📖 Oração do ofertório / Devocional". */
export function DutyLabel({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <span className="duty-label">
      <DutyIcon name={names.join(" ")} />
      {names.join(", ")}
    </span>
  );
}
export function Tag({ children, tone = "" }: { children: ReactNode; tone?: string }) {
  return <span className={`tag ${tone}`}>{children}</span>;
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={28} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Modal({
  title,
  description,
  open,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description ?? "Junta Diaconal"}</DialogDescription>
        <div className="dialog-form">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
    </label>
  );
}
export function Submit({
  busy = false,
  label = "Salvar",
  onCancel,
}: {
  busy?: boolean;
  label?: string;
  onCancel: () => void;
}) {
  return (
    <div className="dialog-submit">
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? "Salvando…" : label}
      </Button>
    </div>
  );
}
