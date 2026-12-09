// Server-only: Web Push. Sends a notification to every device a user turned on.
import { createHash } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import type { Collections } from "./db";

export interface PushMessage {
  title: string;
  body: string;
  /** Where a tap on the notification opens, e.g. /manutencoes. */
  url?: string;
  /** Notifications with the same tag replace each other on the device. */
  tag?: string;
}

let ready: boolean | undefined;
/** Configures the VAPID keys once; false when they are not set (push stays off). */
function configured() {
  if (ready !== undefined) return ready;
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const privateKey = process.env["VAPID_PRIVATE_KEY"];
  const appUrl = process.env["APP_URL"] ?? "";
  if (!publicKey || !privateKey) return (ready = false);
  // The push services want a way to reach the sender: the app's https address.
  setVapidDetails(
    appUrl.startsWith("https://") ? appUrl : "mailto:push@diakon6.invalid",
    publicKey,
    privateKey,
  );
  return (ready = true);
}

export const pushPublicKey = () => process.env["VAPID_PUBLIC_KEY"] ?? null;
export const endpointId = (endpoint: string) =>
  createHash("sha256").update(endpoint).digest("base64url");

export async function sendPush(db: Collections, userIds: string[], message: PushMessage) {
  if (!userIds.length || !configured()) return;
  const subscriptions = await db.pushSubscriptions
    .find({ user_id: { $in: [...new Set(userIds)] } })
    .toArray();
  const payload = JSON.stringify({ url: "/inicio", ...message });
  await Promise.all(
    subscriptions.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, {
          TTL: 24 * 3600,
          urgency: "normal",
        });
      } catch (error) {
        // The device unsubscribed or the subscription expired: forget it.
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.pushSubscriptions.deleteOne({ _id: s._id });
        else console.error("push failed", status ?? error);
      }
    }),
  );
}
