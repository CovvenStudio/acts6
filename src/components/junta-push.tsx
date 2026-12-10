import { useEffect, useState } from "react";
import { BellRing, BellOff, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useJunta } from "./junta-context";
import {
  deletePushSubscription,
  getPushKey,
  savePushSubscription,
  sendTestPush,
} from "@/lib/junta.functions";

type State = "loading" | "unsupported" | "install" | "server-off" | "denied" | "off" | "on";

/** The VAPID public key (base64url) as the bytes the browser expects. */
function keyBytes(key: string) {
  const base64 = (key + "=".repeat((4 - (key.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Perfil: turns push notifications on or off for this device. */
export function PushSettings() {
  const { data } = useJunta();
  const [state, setState] = useState<State>("loading");
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data.demo) return;
    void (async () => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        // iPhone and iPad only allow push for apps added to the Home Screen.
        setState(isIos() && !isInstalled() ? "install" : "unsupported");
        return;
      }
      const k = await getPushKey().catch(() => null);
      setKey(k);
      if (!k) return setState("server-off");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, [data.demo]);

  async function enable() {
    if (!key) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(key),
        }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await savePushSubscription({ data: { endpoint: json.endpoint, keys: json.keys } });
      setState("on");
      toast.success("Notificações ativadas neste aparelho.");
    } catch (error) {
      toast.error("Não foi possível ativar as notificações.", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription({ data: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      setState("off");
      toast.success("Notificações desativadas neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const devices = await sendTestPush();
      toast.success("Notificação de teste enviada.", {
        description: `Para ${devices} ${devices === 1 ? "aparelho" : "aparelhos"}.`,
      });
    } finally {
      setBusy(false);
    }
  }

  const text: Record<State, string> = {
    loading: "Verificando este aparelho…",
    unsupported:
      "Este navegador não recebe notificações. Tente o Chrome, o Edge ou o Safari atualizado.",
    install:
      "No iPhone, primeiro adicione o Diakon6 à Tela de Início: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra o app por lá e ative aqui.",
    "server-off": "As notificações ainda não foram configuradas no servidor.",
    denied:
      "As notificações estão bloqueadas para este site. Libere nas configurações do navegador e volte aqui.",
    off: "Receba um aviso no dia anterior às suas escalas e visitas, e quando um chamado for atribuído a você.",
    on: "Ativadas neste aparelho. Você recebe um aviso no dia anterior às suas escalas e visitas, e quando um chamado for atribuído a você.",
  };

  return (
    <div className="push-card">
      <span className="mc-icon">
        {state === "on" ? <BellRing size={14} /> : <Smartphone size={14} />}
      </span>
      <div className="push-text">
        <strong>Notificações no celular</strong>
        <p>{data.demo ? "Entre na sua conta para receber avisos no celular." : text[state]}</p>
      </div>
      {!data.demo && state === "off" && (
        <div className="push-actions">
          <Button size="sm" onClick={() => void enable()} disabled={busy}>
            <BellRing />
            Ativar
          </Button>
        </div>
      )}
      {!data.demo && state === "on" && (
        <div className="push-actions">
          <Button size="sm" variant="outline" onClick={() => void test()} disabled={busy}>
            <Send />
            Testar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void disable()} disabled={busy}>
            <BellOff />
            Desativar
          </Button>
        </div>
      )}
    </div>
  );
}
