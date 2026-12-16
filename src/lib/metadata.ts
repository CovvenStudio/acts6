export const pageHead = (title: string, description: string) => ({
  meta: [
    { title: `${title} · Diakon6` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} · Diakon6` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});

/**
 * The preview a shared link shows (WhatsApp, Telegram, iMessage…): its own title and text,
 * and the brand image. `site` is the app's address: previews need full URLs.
 */
export const shareHead = ({
  title,
  description,
  site,
  path,
}: {
  title: string;
  description: string;
  site: string;
  path: string;
}) => ({
  meta: [
    { title: `${title} · Diakon6` },
    { name: "description", content: description },
    { name: "robots", content: "noindex, nofollow" },
    { property: "og:site_name", content: "Diakon6 — Servimos pela graça. Para a glória de Deus." },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:locale", content: "pt_BR" },
    ...(site
      ? [
          { property: "og:url", content: `${site}${path}` },
          { property: "og:image", content: `${site}/brand/og-soli-deo-gloria.png` },
          { property: "og:image:width", content: "1200" },
          { property: "og:image:height", content: "630" },
          {
            property: "og:image:alt",
            content: "Diakon6 — Servimos pela graça. Para a glória de Deus.",
          },
        ]
      : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    ...(site ? [{ name: "twitter:image", content: `${site}/brand/og-soli-deo-gloria.png` }] : []),
  ],
});
