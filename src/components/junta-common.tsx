import { useState, type ReactNode } from "react";
import { BadgeCheck, BookOpen, DoorOpen, HandHeart, Inbox, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { PHONE_PREFIX, groupDigits, localDigits, storedPhone } from "@/lib/phone";
import { levelLabel, type MemberLevel } from "@/lib/junta-types";
import { Busy } from "./loader";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-wordmark" role="img" aria-label="diakon6" />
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
  // "Oração de Gratidão / Devocional" gets one icon per part: praying hands, then the Bible.
  const icons = [
    ...new Set(
      name
        .toLowerCase()
        .split("/")
        .map((part) =>
          /ora[çc][ãa]o|gratid[ãa]o|intercess/.test(part)
            ? HandHeart
            : /devocional|palavra|leitura|b[íi]blia/.test(part)
              ? BookOpen
              : /almo[çc]o|refei|lanche|cozinha/.test(part)
                ? UtensilsCrossed
                : /abertura|recep/.test(part)
                  ? DoorOpen
                  : BadgeCheck,
        ),
    ),
  ];
  return (
    <span className="duty-icons" aria-label={name} role="img">
      {icons.map((Icon, i) => (
        <Icon key={i} size={size} strokeWidth={1.75} aria-hidden="true" className="duty-icon" />
      ))}
    </span>
  );
}
/** The duty names after an icon, e.g. "📖 Oração de Gratidão / Devocional". */
export function DutyLabel({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <span className="duty-label">
      <DutyIcon name={names.join(" ")} />
      {names.join(", ")}
    </span>
  );
}
/** "Oficial" or "Trainee" next to a name; `short` shows just "T" for trainees (tight spaces). */
export function LevelTag({ level, short = false }: { level: MemberLevel; short?: boolean }) {
  if (short)
    return level === "trainee" ? (
      <span className="level-tag trainee short" title="Trainee">
        T
      </span>
    ) : null;
  return <span className={`level-tag ${level}`}>{levelLabel[level]}</span>;
}
/** Phone field with a fixed +351 prefix; submits the full number under `name`. */
export function PhoneInput({
  name,
  defaultValue,
}: {
  name: string;
  defaultValue?: string | null | undefined;
}) {
  const [digits, setDigits] = useState(() => localDigits(defaultValue));
  return (
    <div className="phone-input">
      <span className="phone-prefix">{PHONE_PREFIX}</span>
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="912 345 678"
        value={groupDigits(digits)}
        onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 9))}
        pattern="\d{3} \d{3} \d{3}"
        title="9 dígitos, ex.: 912 345 678"
      />
      <input type="hidden" name={name} value={storedPhone(digits)} />
    </div>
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
  className,
}: {
  title: string;
  description?: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className={className}>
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
        {busy ? <Busy>Salvando…</Busy> : label}
      </Button>
    </div>
  );
}
