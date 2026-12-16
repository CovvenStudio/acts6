import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Church, LogOut, ShieldCheck, Users } from "lucide-react";
import { Avatar } from "@/components/junta-common";
import { FetchIndicator, PullToRefresh } from "@/components/loader";
import { getSession, getSystemAccess, signOut } from "@/lib/junta.functions";
import { pageHead } from "@/lib/metadata";

// The system area: for the system owners (ADMIN_EMAILS) only, apart from any church.
// It does not use the church menu nor the church chosen in the session.
export const Route = createFileRoute("/admin")({
  beforeLoad: async () => {
    if (!(await getSession())) throw redirect({ to: "/entrar" });
  },
  loader: async () => {
    const access = await getSystemAccess();
    if (!access) throw redirect({ to: "/igrejas" });
    return access;
  },
  head: () => pageHead("Administração do sistema", "Área dos responsáveis pelo Diakon6."),
  component: SystemLayout,
});

const sections = [
  { to: "/admin/aprovacoes", label: "Aprovações", icon: ShieldCheck },
  { to: "/admin/igrejas", label: "Igrejas", icon: Church },
  { to: "/admin/usuarios", label: "Usuários", icon: Users },
] as const;

function SystemLayout() {
  const access = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  async function leave() {
    await signOut();
    queryClient.clear();
    await navigate({ to: "/entrar" });
  }

  return (
    <div className="system">
      <header className="system-bar">
        <div className="system-brand">
          <span className="side-logo" aria-hidden="true">
            <span className="brand-symbol-mark" />
          </span>
          <span className="system-name">
            <span className="brand-wordmark" role="img" aria-label="diakon6" />
            <small>Administração do sistema</small>
          </span>
        </div>
        <nav className="system-nav" aria-label="Administração do sistema">
          {sections.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className="system-link" activeProps={{ className: "active" }}>
              <Icon size={15} />
              {label}
              {to === "/admin/aprovacoes" && access.pending > 0 && (
                <span className="system-count">{access.pending}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="system-user">
          <Link to="/igrejas" className="system-action" title="Ir para as igrejas">
            <ArrowLeftRight size={14} />
            <span>Igrejas</span>
          </Link>
          <Avatar name={access.name} photo={access.photo_url} />
          <button type="button" className="system-action" onClick={() => void leave()} title="Sair">
            <LogOut size={14} />
            <span>Sair</span>
          </button>
        </div>
      </header>
      <main className="system-content" id="conteudo">
        <Outlet />
      </main>
      <FetchIndicator />
      {/* Pull down to reload the page's lists and the count of pending requests. */}
      <PullToRefresh onRefresh={() => router.invalidate()} />
    </div>
  );
}
