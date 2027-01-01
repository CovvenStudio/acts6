import { useEffect, useState } from "react";
import { Download, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  dateLabel,
  ministryDates,
  monthLabel,
  rosterSlots,
  rosterWeekLabel,
  servedDate,
  type Ministry,
  type Roster,
} from "@/lib/junta-types";
import { Modal } from "./junta-common";
import { Busy } from "./loader";

interface RosterImageInput {
  title: string;
  month: string;
  ministries: Ministry[];
  /** Every ministry, so each keeps the same color as in the app. */
  allMinistries: Ministry[];
  rosters: Roster[];
  names: Map<string, string>;
}

/** The text colors of .tone-0 … .tone-5 in styles.css. */
const tones = ["#2459c9", "#7044c7", "#0f7a63", "#a35a00", "#b4234a", "#3b4658"];

/** One line of a day: a ministry or role, and who serves. */
interface Line {
  label: string;
  color: string;
  names: string[];
}

/** Who serves on each day of the month, as the image shows it (open slots are left out). */
function rosterDays({ month, ministries, allMinistries, rosters, names }: RosterImageInput) {
  const dates = [...new Set(ministries.flatMap((m) => ministryDates(rosters, m, month)))].sort();
  return dates.map((date) => {
    const here = ministries.filter((m) => ministryDates(rosters, m, month).includes(date));
    const lines = here.flatMap((m): Line[] => {
      const index = allMinistries.findIndex((x) => x.id === m.id);
      const color = tones[Math.max(0, index) % tones.length]!;
      const served = servedDate(rosters, m, date);
      const day =
        m.weekday !== null
          ? ""
          : ` (${served ? dateLabel(served, { weekday: "short", day: "numeric" }).replace(".", "") : "dia a combinar"})`;
      const slots = rosterSlots(rosters, m, date).map((ids) =>
        ids.flatMap((id) => names.get(id) ?? []).join(" & "),
      );
      if (m.roles.length)
        return m.roles.map((role, i) => ({
          label: `${ministries.length > 1 ? `${m.name} · ` : ""}${role}${day}`,
          color,
          names: slots[i] ? [slots[i]] : [],
        }));
      // A single ministry is already the title: no need to repeat it on every day.
      const label = `${ministries.length > 1 ? m.name : ""}${day}`.trim();
      return [{ label, color, names: slots.filter(Boolean) }];
    });
    return { date, weekly: here.every((m) => m.weekday === null), lines };
  });
}

/** Draws the month as a 1080px-wide PNG, ready to send on WhatsApp: one card per day. */
function rosterPng(input: RosterImageInput) {
  const W = 1080,
    pad = 48,
    dateW = 170,
    lineH = 42,
    gap = 16;
  const serif = (weight: number, size: number) =>
    `${weight} ${size}px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
  const sans = (weight: number, size: number) =>
    `${weight} ${size}px -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const width = (text: string) => ctx.measureText(text).width;
  /** Breaks a text in lines: between `parts`, or inside one that is too long by itself. */
  const wrap = (parts: string[], joint: string, max: number) => {
    const lines: string[] = [];
    let line = "";
    for (const part of parts) {
      const next = line ? `${line}${joint}${part}` : part;
      if (line && width(next) > max) {
        lines.push(line + joint.trimEnd());
        line = part;
      } else line = next;
      while (width(line) > max && line.includes(" ")) {
        let cut = line.lastIndexOf(" ");
        while (cut > 0 && width(line.slice(0, cut)) > max) cut = line.lastIndexOf(" ", cut - 1);
        if (cut <= 0) break;
        lines.push(line.slice(0, cut));
        line = line.slice(cut + 1);
      }
    }
    return line ? [...lines, line] : lines;
  };

  // Measure the wrapped texts, then size the canvas.
  const labelFont = sans(600, 25),
    nameFont = sans(600, 30),
    titleFont = serif(600, 58);
  const textX = pad + dateW + 28;
  const plain = rosterDays(input);
  // The label column is as wide as its longest text, up to a limit (then it wraps).
  ctx.font = labelFont;
  const labelW = Math.min(
    380,
    Math.max(...plain.flatMap((d) => d.lines.map((l) => Math.ceil(width(l.label)))), 0),
  );
  const nameX = labelW ? textX + labelW + 32 : textX;
  const days = plain.map((day) => {
    const lines = day.lines.map((line) => {
      ctx.font = labelFont;
      const label = wrap(line.label.split(" "), " ", labelW);
      ctx.font = nameFont;
      const names = wrap(line.names.length ? line.names : ["—"], ", ", W - pad - 28 - nameX);
      return { ...line, label, names, h: Math.max(label.length, names.length) * lineH + 14 };
    });
    return { ...day, lines, h: Math.max(130, lines.reduce((h, l) => h + l.h, 0) + 34) };
  });
  ctx.font = titleFont;
  const title = wrap(input.title.replace(/\s*\/\s*/g, " / ").split(" "), " ", W - 2 * pad - 60);
  const headH = 150 + title.length * 66 + 42;
  const H = 24 + headH + 24 + days.reduce((h, d) => h + d.h + gap, 0) + 76;
  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = "#f7f3ea";
  ctx.fillRect(0, 0, W, H);
  // Header
  ctx.fillStyle = "#1c2230";
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, headH, 32);
  ctx.fill();
  ctx.fillStyle = "#c9a24a";
  ctx.font = sans(700, 24);
  ctx.letterSpacing = "4px";
  ctx.fillText("ESCALA", pad + 24, 94);
  ctx.letterSpacing = "0px";
  ctx.fillRect(pad + 24, 114, 72, 3);
  ctx.fillStyle = "#ffffff";
  ctx.font = titleFont;
  title.forEach((line, i) => ctx.fillText(line, pad + 24, 186 + i * 66));
  ctx.fillStyle = "#c9d0db";
  ctx.font = sans(500, 32);
  const month = monthLabel(input.month);
  ctx.fillText(
    month.charAt(0).toUpperCase() + month.slice(1),
    pad + 24,
    186 + (title.length - 1) * 66 + 56,
  );

  // Days
  let y = 24 + headH + 24;
  for (const day of days) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(pad, y, W - 2 * pad, day.h, 22);
    ctx.fill();
    const middle = y + day.h / 2;
    ctx.textAlign = "center";
    const dateX = pad + dateW / 2;
    ctx.fillStyle = "#1c2230";
    ctx.font = day.weekly ? serif(600, 32) : serif(600, 60);
    ctx.fillText(
      day.weekly ? rosterWeekLabel(day.date) : String(Number(day.date.slice(8))),
      dateX,
      middle + 12,
    );
    ctx.fillStyle = "#7a6a45";
    ctx.font = sans(600, 22);
    ctx.fillText(
      day.weekly ? "semana" : dateLabel(day.date, { weekday: "long" }).replace("-feira", ""),
      dateX,
      middle + 44,
    );
    ctx.textAlign = "left";
    ctx.fillStyle = "#e3d9c3";
    ctx.fillRect(pad + dateW, y + 22, 2, day.h - 44);
    let top = y + (day.h - day.lines.reduce((h, l) => h + l.h, 0)) / 2;
    for (const line of day.lines) {
      const base = top + 7 + 30;
      ctx.fillStyle = line.color;
      ctx.font = labelFont;
      line.label.forEach((text, i) => ctx.fillText(text, textX, base + i * lineH));
      ctx.fillStyle = line.names[0] === "—" ? "#8a93a3" : "#1c2230";
      ctx.font = nameFont;
      line.names.forEach((text, i) => ctx.fillText(text, nameX, base + i * lineH));
      top += line.h;
    }
    y += day.h + gap;
  }

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#9a7a2e";
  ctx.font = `italic ${serif(600, 28)}`;
  ctx.fillText("Soli Deo gloria", W / 2, y + 34);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"),
  );
}

/** Ministérios → Compartilhar → "Gerar imagem": the month as a PNG, to download or send. */
export function RosterImage({ onClose, ...input }: RosterImageInput & { onClose: () => void }) {
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  // Drawn once, when the dialog opens: the roster can't change behind it.
  const [drawing] = useState(input);
  useEffect(() => {
    let url = "";
    let closed = false;
    const slug = drawing.title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    rosterPng(drawing).then(
      (blob) => {
        if (closed) return;
        url = URL.createObjectURL(blob);
        setImage({
          url,
          file: new File([blob], `escala-${slug}-${drawing.month}.png`, { type: "image/png" }),
        });
      },
      () => toast.error("Não foi possível gerar a imagem."),
    );
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [drawing]);

  const canShare = Boolean(image && navigator.canShare?.({ files: [image.file] }));
  async function share() {
    if (!image) return;
    try {
      await navigator.share({ files: [image.file], title: drawing.title });
    } catch {
      /* closed by the user */
    }
  }
  return (
    <Modal
      title="Imagem da escala"
      description={`${drawing.title} · ${monthLabel(drawing.month)}`}
      open
      onClose={onClose}
    >
      <div className="roster-image">
        {image ? (
          <img src={image.url} alt={`Escala de ${monthLabel(drawing.month)}`} />
        ) : (
          <Busy>Gerando imagem…</Busy>
        )}
      </div>
      <div className="roster-image-actions">
        {canShare && (
          <Button variant="outline" onClick={() => void share()}>
            <Send />
            Enviar
          </Button>
        )}
        {image && (
          <Button asChild>
            <a href={image.url} download={image.file.name}>
              <Download />
              Baixar imagem
            </a>
          </Button>
        )}
      </div>
    </Modal>
  );
}
