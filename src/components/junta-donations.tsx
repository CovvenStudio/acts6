import { useRef, useState } from "react";
import {
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Link2Off,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import { Modal } from "./junta-common";
import { FoodIcon } from "./food-icon";
import { askConfirm } from "@/lib/confirm";
import { getDonationLink, resetDonationLink } from "@/lib/junta.functions";
import {
  donationGroups,
  donationList,
  foodAmount,
  foodIconGroup,
  foodTileColors,
  localDate,
  type DonationItem,
} from "@/lib/junta-types";

const verse = {
  text: "Não negligencieis, igualmente, a prática do bem e a mútua cooperação; pois, com tais sacrifícios, Deus se compraz.",
  ref: "Hebreus 13.16",
};

function monthName(month: string) {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}
/** "6 latas" when the baskets need a known amount; nothing when it is only out of stock. */
function need(item: DonationItem) {
  return item.missing === null ? "" : foodAmount(item.missing, item.unit);
}

/** The list of foods to donate, as the public page and the image show it: grouped by kind,
 *  in a grid of small cards, so that 30 or 50 foods still read at a glance. */
export function DonationSheet({ items, month }: { items: DonationItem[]; month: string }) {
  return (
    <article className="don-sheet">
      <header className="don-head">
        <span className="don-kicker">Junta Diaconal</span>
        <h1>Repartir com quem precisa</h1>
        <p>
          Alimentos em falta nos cabazes de {monthName(month)} para as famílias que a igreja
          acompanha.
        </p>
        {items.length > 0 && (
          <span className="don-total">
            {items.length} {items.length === 1 ? "alimento em falta" : "alimentos em falta"}
          </span>
        )}
      </header>
      {items.length ? (
        donationGroups(items).map((g) => (
          <section className="don-group" key={g.group}>
            <h2>{g.label}</h2>
            <ul className="don-grid">
              {g.items.map((item) => (
                <li key={item.name}>
                  <FoodIcon icon={item.icon} size="sm" />
                  <span className="don-item">
                    <span className="don-name">{item.name}</span>
                    {item.missing !== null && <span className="don-qty">{need(item)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="don-none">
          Precisamos de alimentos não perecíveis para os cabazes: arroz, massa, leite, enlatados,
          azeite, açúcar. Toda a oferta é bem-vinda.
        </p>
      )}
      <blockquote className="don-verse">
        “{verse.text}”<cite>{verse.ref}</cite>
      </blockquote>
      <footer className="don-foot">
        Entregue a sua oferta na igreja ou a um dos diáconos.
        <span className="don-sdg">Soli Deo gloria</span>
      </footer>
    </article>
  );
}

/** An icon of the preview as an image, in its tile colour, to draw on the canvas. */
function iconImage(svg: SVGSVGElement, color: string) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("stroke", color);
  copy.setAttribute("width", "48");
  copy.setAttribute("height", "48");
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(copy.outerHTML)}`;
  return new Promise<HTMLImageElement>((resolve) => {
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
  });
}

/**
 * Draws the list as a 1080px-wide PNG, ready to send on WhatsApp or print: grouped by kind,
 * two columns of small cards (three when the list is long).
 */
async function donationPng(items: DonationItem[], month: string, svgs: SVGSVGElement[]) {
  const W = 1080,
    pad = 56;
  const groups = donationGroups(items);
  const ordered = groups.flatMap((g) => g.items);
  const cols = items.length > 12 ? 3 : 2;
  const colGap = 14,
    rowGap = 12,
    cellW = (W - 2 * pad - colGap * (cols - 1)) / cols,
    cellH = cols === 3 ? 64 : 70,
    tile = cols === 3 ? 42 : 46,
    nameSize = cols === 3 ? 23 : 26,
    qtySize = cols === 3 ? 19 : 21,
    groupHead = 62;
  const serif = (weight: number, size: number, italic = false) =>
    `${italic ? "italic " : ""}${weight} ${size}px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
  const sans = (weight: number, size: number) =>
    `${weight} ${size}px -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const wrap = (text: string, max: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  const fit = (text: string, max: number) => {
    if (ctx.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  };

  // Measure the wrapped texts, then size the canvas.
  ctx.font = sans(400, 29);
  const sub = wrap(
    `Alimentos em falta nos cabazes de ${monthName(month)} para as famílias que a igreja acompanha.`,
    W - 2 * pad - 60,
  );
  ctx.font = serif(400, 30, true);
  const verseLines = wrap(`“${verse.text}”`, W - 2 * pad - 80);
  const headBottom = 300 + sub.length * 38 + (items.length ? 56 : 0);
  const listH = items.length
    ? groups.reduce(
        (h, g) => h + groupHead + Math.ceil(g.items.length / cols) * (cellH + rowGap),
        0,
      )
    : 150;
  const verseH = verseLines.length * 44 + 80;
  const H = headBottom + 24 + listH + 30 + verseH + 150;
  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = "#f7f3ea";
  ctx.fillRect(0, 0, W, H);
  // Header
  ctx.fillStyle = "#1c2230";
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, headBottom - 24, 32);
  ctx.fill();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#c9a24a";
  ctx.font = sans(700, 24);
  ctx.letterSpacing = "4px";
  ctx.fillText("JUNTA DIACONAL", pad + 28, 108);
  ctx.letterSpacing = "0px";
  ctx.fillRect(pad + 28, 132, 72, 3);
  ctx.fillStyle = "#ffffff";
  ctx.font = serif(600, 64);
  ctx.fillText("Repartir com quem precisa", pad + 28, 214);
  ctx.fillStyle = "#c9d0db";
  ctx.font = sans(400, 29);
  sub.forEach((line, i) => ctx.fillText(line, pad + 28, 268 + i * 38));
  if (items.length) {
    const total = `${items.length} ${items.length === 1 ? "alimento em falta" : "alimentos em falta"}`;
    ctx.font = sans(700, 24);
    const tw = ctx.measureText(total).width + 36;
    const ty = 268 + sub.length * 38 - 6;
    ctx.fillStyle = "#c9a24a";
    ctx.beginPath();
    ctx.roundRect(pad + 28, ty, tw, 44, 22);
    ctx.fill();
    ctx.fillStyle = "#1c2230";
    ctx.textBaseline = "middle";
    ctx.fillText(total, pad + 46, ty + 23);
    ctx.textBaseline = "alphabetic";
  }

  // Groups of cards
  let y = headBottom + 24;
  const icons = await Promise.all(
    ordered.map((item, i) =>
      svgs[i] ? iconImage(svgs[i], foodTileColors[foodIconGroup(item.icon)].fg) : null,
    ),
  );
  if (!items.length) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(pad, y, W - 2 * pad, 120, 22);
    ctx.fill();
    ctx.fillStyle = "#1c2230";
    ctx.font = sans(500, 29);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Precisamos de alimentos não perecíveis.", W / 2, y + 60);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    y += 150;
  }
  let index = 0;
  for (const g of groups) {
    ctx.fillStyle = "#7a6a45";
    ctx.font = sans(700, 22);
    ctx.letterSpacing = "3px";
    const label = g.label.toUpperCase();
    ctx.fillText(label, pad + 4, y + 38);
    const lw = ctx.measureText(label).width;
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#e3d9c3";
    ctx.fillRect(pad + lw + 24, y + 30, W - 2 * pad - lw - 24, 2);
    y += groupHead;
    g.items.forEach((item, i) => {
      const x = pad + (i % cols) * (cellW + colGap);
      const top = y + Math.floor(i / cols) * (cellH + rowGap);
      const mid = top + cellH / 2;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(x, top, cellW, cellH, 18);
      ctx.fill();
      const colors = foodTileColors[foodIconGroup(item.icon)];
      ctx.fillStyle = colors.bg;
      ctx.beginPath();
      ctx.roundRect(x + 14, mid - tile / 2, tile, tile, 14);
      ctx.fill();
      const img = icons[index++];
      const is = tile * 0.6;
      if (img?.complete && img.naturalWidth)
        ctx.drawImage(img, x + 14 + (tile - is) / 2, mid - is / 2, is, is);
      const tx = x + 14 + tile + 16;
      const maxW = cellW - (tx - x) - 14;
      ctx.fillStyle = "#1c2230";
      ctx.font = sans(600, nameSize);
      const qty = need(item);
      ctx.textBaseline = qty ? "alphabetic" : "middle";
      ctx.fillText(fit(item.name, maxW), tx, qty ? mid - 3 : mid + 1);
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = item.missing === null ? "#a61b1b" : "#8a5a0c";
      ctx.font = sans(600, qtySize);
      if (qty) ctx.fillText(fit(qty, maxW), tx, mid + qtySize + 1);
    });
    y += Math.ceil(g.items.length / cols) * (cellH + rowGap);
  }

  // Verse
  y += 30;
  ctx.fillStyle = "#c9a24a";
  ctx.fillRect(pad + 20, y, 4, verseLines.length * 44 + 40);
  ctx.fillStyle = "#3b4658";
  ctx.font = serif(400, 30, true);
  verseLines.forEach((line, i) => ctx.fillText(line, pad + 50, y + 34 + i * 44));
  ctx.fillStyle = "#7a6a45";
  ctx.font = sans(600, 22);
  ctx.fillText(verse.ref.toUpperCase(), pad + 50, y + 34 + verseLines.length * 44);
  y += verseH;

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#4b5565";
  ctx.font = sans(400, 27);
  ctx.fillText("Entregue a sua oferta na igreja ou a um dos diáconos.", W / 2, y + 40);
  ctx.fillStyle = "#9a7a2e";
  ctx.font = serif(600, 30, true);
  ctx.fillText("Soli Deo gloria", W / 2, y + 96);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"),
  );
}

/** Estoque → "Partilhar o que falta": the list, a public link that stays up to date and a PNG. */
export function ShareDonations({ onClose }: { onClose: () => void }) {
  const { data } = useJunta();
  const month = localDate().slice(0, 7);
  const items = donationList(data, month);
  const preview = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<string | null>(
    data.demo ? `${window.location.origin}/doar/demo` : null,
  );
  const [busy, setBusy] = useState(false);
  const fileName = `doacoes-${month}.png`;
  const canLink = data.admin || data.demo;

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
  const png = () =>
    donationPng(items, month, [
      ...(preview.current?.querySelectorAll<SVGSVGElement>(".don-grid .food-tile svg") ?? []),
    ]);
  async function download() {
    const blob = await png();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const probe = typeof File !== "undefined" ? new File([], fileName, { type: "image/png" }) : null;
  const canShareFile = Boolean(probe && navigator.canShare?.({ files: [probe] }));
  async function shareImage() {
    const blob = await png();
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
      description="Peça ofertas à igreja com a lista dos alimentos em falta."
      open
      onClose={onClose}
      className="don-dialog"
    >
      <div className="don-share">
        <div className="don-preview" ref={preview}>
          <DonationSheet items={items} month={month} />
        </div>
        <aside className="don-panel">
          <p className="don-summary">
            <strong>{items.length}</strong>{" "}
            {items.length === 1 ? "alimento em falta" : "alimentos em falta"} para{" "}
            {monthName(month).split(" ")[0]}
          </p>
          {canLink && (
            <section>
              <h3>
                <Link2 size={16} />
                Link público
              </h3>
              <p>
                Qualquer pessoa com o link vê esta lista, sempre atualizada com o estoque. Sem nomes
                das famílias.
              </p>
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
              <div className="don-buttons">
                <Button onClick={() => void copy()} disabled={busy}>
                  <Copy />
                  {link ? "Copiar link" : "Criar link público"}
                </Button>
                {link && data.admin && !data.demo && (
                  <Button variant="ghost" className="don-reset" onClick={() => void reset()}>
                    <Link2Off />
                    Desativar
                  </Button>
                )}
              </div>
            </section>
          )}
          <section>
            <h3>
              <ImageIcon size={16} />
              Imagem
            </h3>
            <p>Um cartaz em PNG para enviar no WhatsApp, projetar ou imprimir.</p>
            <div className="don-buttons">
              <Button variant={canLink ? "outline" : "default"} onClick={() => void download()}>
                <Download />
                Baixar PNG
              </Button>
              {canShareFile && (
                <Button variant="outline" onClick={() => void shareImage()}>
                  <Send />
                  Enviar
                </Button>
              )}
            </div>
          </section>
        </aside>
      </div>
    </Modal>
  );
}
