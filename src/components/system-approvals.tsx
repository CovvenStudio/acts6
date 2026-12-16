import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Check, Clock, ShieldCheck, ShieldX, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Busy } from "./loader";
import { Avatar } from "./junta-common";
import { decideAccess, listAccessRequests } from "@/lib/junta.functions";
import { askConfirm } from "@/lib/confirm";
import type { AccessRequest } from "@/lib/junta-types";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("pt-BR", {
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

/** System area: who asked for access to register their church, to approve or refuse.
 * Only reachable by system owners (the /admin layout checks it; the server checks again). */
export function Approvals() {
  const router = useRouter();
  const requests = useQuery({
    queryKey: ["access-requests"],
    queryFn: () => listAccessRequests(),
  });
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(request: AccessRequest, approve: boolean) {
    if (
      !approve &&
      !(await askConfirm(`Recusar o acesso de ${request.user_name}?`, {
        confirmLabel: "Recusar",
        danger: true,
      }))
    )
      return;
    setBusy(request.id);
    try {
      await decideAccess({ data: { id: request.id, approve } });
      toast.success(
        approve
          ? `${request.user_name.split(" ")[0]} já pode cadastrar a igreja.`
          : "Pedido recusado.",
      );
      await Promise.all([
        requests.refetch(),
        // The header counts the pending requests.
        router.invalidate(),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível decidir o pedido.");
    } finally {
      setBusy(null);
    }
  }

  const pending = requests.data?.pending ?? [];
  const decided = requests.data?.decided ?? [];

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Aprovações</h1>
          <p className="heading-subtitle">
            Pessoas que entraram sem pertencer a nenhuma igreja e pedem acesso para cadastrar a sua
          </p>
        </div>
      </div>
      {requests.isPending ? (
        <p className="approvals-loading">
          <Busy>Carregando pedidos…</Busy>
        </p>
      ) : (
        <div className="approvals">
          <section aria-labelledby="aguardam">
            <h2 id="aguardam" className="approvals-title">
              Aguardam aprovação
              {pending.length > 0 && (
                <span className="church-requests-count">{pending.length}</span>
              )}
            </h2>
            {!pending.length ? (
              <div className="approvals-empty">
                <ShieldCheck size={18} aria-hidden="true" />
                Nenhum pedido à espera. Quando alguém pedir acesso, aparece aqui e recebe um aviso
                no telemóvel.
              </div>
            ) : (
              <ul className="approvals-list">
                {pending.map((r) => (
                  <li key={r.id} className="approval-card">
                    <Avatar name={r.user_name} />
                    <div className="approval-who">
                      <strong>{r.user_name}</strong>
                      <small>{r.email}</small>
                      <span className="approval-when">
                        <Clock size={12} aria-hidden="true" />
                        Pediu em {when(r.created_at)}
                      </span>
                    </div>
                    <div className="approval-actions">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void decide(r, false)}
                        disabled={Boolean(busy)}
                      >
                        <X />
                        Recusar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => void decide(r, true)}
                        disabled={Boolean(busy)}
                      >
                        {busy === r.id ? (
                          <Busy>Aprovando…</Busy>
                        ) : (
                          <>
                            <Check />
                            Aprovar
                          </>
                        )}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {decided.length > 0 && (
            <section aria-labelledby="decididos">
              <h2 id="decididos" className="approvals-title">
                Já decididos
              </h2>
              <ul className="approvals-history">
                {decided.map((r) => (
                  <li key={r.id}>
                    <span className="approval-who">
                      <strong>{r.user_name}</strong>
                      <small>{r.email}</small>
                    </span>
                    <span className={`approval-status ${r.status}`}>
                      {r.status === "approved" ? <ShieldCheck size={13} /> : <ShieldX size={13} />}
                      {r.status === "approved" ? "Aprovado" : "Recusado"}
                    </span>
                    <small className="approval-date">{when(r.decided_at)}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
