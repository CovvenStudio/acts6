import { useState } from "react";
import { Copy, Download, ExternalLink, Link2Off, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Modal } from "./junta-common";
import { askConfirm } from "@/lib/confirm";
import { getDonationLink, resetDonationLink } from "@/lib/junta.functions";
import { donationList, foodAmount, localDate, type DonationItem } from "@/lib/junta-types";

function monthName(month: string) {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}
function need(item: DonationItem) {
  return item.missing === null
    ? "em falta"
    : `${item.missing > 1 ? "faltam" : "falta"} ${foodAmount(item.missing, item.unit)}`;
}

/** The list of foods to donate, as the public page and the image show it. */
export function DonationSheet({ items, month }: { items: DonationItem[]; month: string }) {
  return (
    <div className="don-sheet">
      <header className="don-head">
        <span className="don-kicker">Doações de alimentos</span>
        <h1>Precisamos da sua ajuda</h1>
        <p>Alimentos em falta para os cabazes de {monthName(month)}</p>
      </header>
      {items.length ? (
        <ul className="don-list">
          {items.map((item) => (
            <li key={item.name}>
              <span className="don-icon" aria-hidden>
                {item.icon}
              </span>
              <span className="don-name">{item.name}</span>
              <span className={`don-qty ${item.missing === null ? "out" : ""}`}>{need(item)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="don-none">
          Neste momento não falta nada nos cabazes. Obrigado a todos que doaram!
        </p>
      )}
      <footer className="don-foot">
        Entregue as doações na igreja ou fale com um diácono.
        <strong>Obrigado! 🙏</strong>
      </footer>
    </div>
  );
}

/** Draws the list as a 1080px-wide PNG, ready to send on WhatsApp or print. */
async function donationPng(items: DonationItem[], month: string) {
  const W = 1080,
    pad = 64,
    rowH = 104,
    gap = 16,
    headH = 360,
    footH = 190;
  const rows = Math.max(1, items.length);
  const H = headH + rows * (rowH + gap) + footH;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const font = (weight: number, size: number) =>
    `${weight} ${size}px -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  const fit = (text: string, max: number) => {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  };

  ctx.fillStyle = "#f6f3ee";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1c2230";
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, headH - 64, 36);
  ctx.fill();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#f5b453";
  ctx.font = font(700, 26);
  ctx.fillText("DOAÇÕES DE ALIMENTOS", pad + 8, 118);
  ctx.fillStyle = "#ffffff";
  ctx.font = font(700, 64);
  ctx.fillText("Precisamos da sua ajuda", pad + 8, 198);
  ctx.fillStyle = "#c9d0db";
  ctx.font = font(400, 32);
  ctx.fillText(
    fit(`Alimentos em falta para os cabazes de ${monthName(month)}`, W - 2 * pad - 16),
    pad + 8,
    252,
  );

  let y = headH;
  if (!items.length) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(pad, y, W - 2 * pad, rowH, 24);
    ctx.fill();
    ctx.fillStyle = "#1c2230";
    ctx.font = font(500, 32);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Neste momento não falta nada. Obrigado!", W / 2, y + rowH / 2);
    ctx.textAlign = "left";
  }
  for (const item of items) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(pad, y, W - 2 * pad, rowH, 24);
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.font = font(400, 54);
    ctx.fillText(item.icon, pad + 28, y + rowH / 2 + 4);
    const label = need(item);
    ctx.font = font(700, 30);
    const pillW = ctx.measureText(label).width + 44;
    const pillX = W - pad - 28 - pillW;
    ctx.fillStyle = item.missing === null ? "#fde8e8" : "#fff3e2";
    ctx.beginPath();
    ctx.roundRect(pillX, y + rowH / 2 - 28, pillW, 56, 28);
    ctx.fill();
    ctx.fillStyle = item.missing === null ? "#a61b1b" : "#8a4b00";
    ctx.fillText(label, pillX + 22, y + rowH / 2 + 1);
    ctx.fillStyle = "#1c2230";
    ctx.font = font(600, 38);
    ctx.fillText(fit(item.name, pillX - (pad + 120) - 20), pad + 116, y + rowH / 2 + 1);
    y += rowH + gap;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#4b5565";
  ctx.font = font(400, 30);
  ctx.fillText("Entregue as doações na igreja ou fale com um diácono.", W / 2, y + 64);
  ctx.fillStyle = "#1c2230";
  ctx.font = font(700, 36);
  ctx.fillText("Obrigado! 🙏", W / 2, y + 118);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"),
  );
}

/** Estoque → "Partilhar o que falta": the list, a public link that stays up to date and a PNG. */
export function ShareDonations({ onClose }: { onClose: () => void }) {
  const { data } = useJunta();
  const month = localDate().slice(0, 7);
  const items = donationList(data, month);
  const [link, setLink] = useState<string | null>(
    data.demo ? `${window.location.origin}/doar/demo` : null,
  );
  const [busy, setBusy] = useState(false);
  const fileName = `doacoes-${month}.png`;

  async function ensureLink() {
    if (link) return link;
    setBusy(true);
    try {
      const url = `${window.location.origin}/doar/${await getDonationLink()}`;
      setLink(url);
      return url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar o link.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    const url = await ensureLink();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.", { description: "A lista do link está sempre atualizada." });
    } catch {
      toast.info(url);
    }
  }
  async function download() {
    const blob = await donationPng(items, month);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const file = typeof File !== "undefined" ? new File([], fileName, { type: "image/png" }) : null;
  const canShareFile = Boolean(file && navigator.canShare?.({ files: [file] }));
  async function shareImage() {
    const blob = await donationPng(items, month);
    try {
      await navigator.share({
        files: [new File([blob], fileName, { type: "image/png" })],
        title: "Alimentos em falta",
      });
    } catch {
      /* closed by the user */
    }
  }
  async function reset() {
    if (
      !(await askConfirm(
        "Desativar o link público? Quem tem o link deixa de ver a lista; um novo link é criado na próxima vez.",
        { confirmLabel: "Desativar", danger: true },
      ))
    )
      return;
    try {
      await resetDonationLink();
      setLink(null);
      toast.success("Link desativado.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível desativar o link.");
    }
  }

  return (
    <Modal
      title="Partilhar o que falta"
      description="Peça doações com a lista dos alimentos em falta: por link ou como imagem."
      open
      onClose={onClose}
    >
      <div className="don-preview">
        <DonationSheet items={items} month={month} />
      </div>
      {link && (
        <div className="don-link">
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <Button size="icon" variant="outline" title="Abrir" asChild>
            <a href={link} target="_blank" rel="noreferrer">
              <ExternalLink />
            </a>
          </Button>
        </div>
      )}
      <div className="don-actions">
        {(data.admin || data.demo) && (
          <Button onClick={() => void copy()} disabled={busy}>
            <Copy />
            {link ? "Copiar link" : "Criar link público"}
          </Button>
        )}
        <Button variant="outline" onClick={() => void download()}>
          <Download />
          Baixar PNG
        </Button>
        {canShareFile && (
          <Button variant="outline" onClick={() => void shareImage()}>
            <Send />
            Enviar imagem
          </Button>
        )}
        {link && data.admin && !data.demo && (
          <Button variant="ghost" className="don-reset" onClick={() => void reset()}>
            <Link2Off />
            Desativar link
          </Button>
        )}
      </div>
    </Modal>
  );
}
