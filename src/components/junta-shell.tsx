import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Home,
  CalendarDays,
  Wrench,
  Users,
  Church,
  UserRound,
  Bell,
  LogOut,
  LogIn,
  Eye,
  HeartHandshake,
  ShoppingBasket,
  HandHelping,
  ChevronLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "./junta-common";
import { useJunta } from "./junta-context";
import { GlobalForms } from "./junta-forms";
import { signOut } from "@/lib/junta.functions";

const nav = [
  { label: "Início", icon: Home, to: "/inicio", demo: "/demo", group: "Serviço", tone: "orange" },
  {
    label: "Escalas",
    icon: CalendarDays,
    to: "/escalas",
    demo: "/demo/escalas",
    group: "Serviço",
    tone: "blue",
  },
  {
    label: "Manutenções",
    icon: Wrench,
    to: "/manutencoes",
    demo: "/demo/manutencoes",
    group: "Serviço",
    tone: "amber",
  },
  {
    label: "Visitação",
    icon: HeartHandshake,
    to: "/visitacao",
    demo: "/demo/visitacao",
    group: "Cuidado",
    tone: "rose",
  },
  {
    label: "Assistências",
    icon: ShoppingBasket,
    to: "/assistencias",
    demo: "/demo/assistencias",
    group: "Cuidado",
    tone: "green",
  },
  {
    label: "Ministérios",
    icon: HandHelping,
    to: "/ministerios",
    demo: "/demo/ministerios",
    group: "Cuidado",
    tone: "violet",
  },
  {
    label: "Membros",
    icon: Users,
    to: "/membros",
    demo: "/demo/membros",
    group: "Igreja",
    tone: "teal",
  },
  {
    label: "Eventos",
    icon: Church,
    to: "/cultos",
    demo: "/demo/cultos",
    group: "Igreja",
    tone: "indigo",
  },
  {
    label: "Perfil",
    icon: UserRound,
    to: "/perfil",
    demo: "/demo/perfil",
    group: null,
    tone: "slate",
  },
] as const;

const groups = ["Serviço", "Cuidado", "Igreja"] as const;
const COLLAPSED_KEY = "diakon6.sidebar.collapsed";

export function Shell({ children }: { children: ReactNode }) {
  const { data } = useJunta();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = nav.find((n) => pathname === (data.demo ? n.demo : n.to)) ?? nav[0];
  const unread = data.notifications.filter((n) => !n.read).length;
  const perfil = data.demo ? "/demo/perfil" : "/perfil";
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
  }, []);
  function toggle() {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1");
      return !c;
    });
  }
  const today = new Date().toISOString().slice(0, 10);
  const badges: Partial<Record<string, number>> = {
    "/manutencoes": data.maintenance.filter((m) => m.status !== "Concluído").length,
    "/visitacao": data.visits.filter((v) => v.status === "pending").length,
  };
  const late = data.maintenance.some(
    (m) => m.status !== "Concluído" && m.due_date && m.due_date < today,
  );

  async function leave() {
    await signOut();
    queryClient.clear();
    await navigate({ to: "/entrar" });
  }

  return (
    <div className={`shell ${collapsed ? "is-collapsed" : ""}`}>
      <a href="#conteudo" className="skip-link">
        Ir para o conteúdo
      </a>
      <aside className="sidebar">
        <div className="side-head">
          <span className="side-logo" aria-hidden="true">
            <span className="brand-symbol-mark" />
          </span>
          <div className="side-name">
            <span className="brand-wordmark" role="img" aria-label="diakon6" />
            <small>Servindo às mesas</small>
          </div>
          <button
            type="button"
            className="side-toggle"
            onClick={toggle}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            <ChevronLeft size={14} />
          </button>
        </div>
        <nav aria-label="Navegação principal" className="side-nav">
          {groups.map((group) => (
            <div key={group} className="side-group">
              <div className="nav-label">{group}</div>
              {nav
                .filter((n) => n.group === group)
                .map(({ label, icon: Icon, to, demo, tone }) => {
                  const badge = badges[to] ?? 0;
                  return (
                    <Link
                      key={to}
                      to={data.demo ? demo : to}
                      className="side-link"
                      activeProps={{ className: "active" }}
                      activeOptions={{ exact: true }}
                      data-tip={label}
                    >
                      <span className={`side-icon icon-${tone}`}>
                        <Icon size={15} strokeWidth={2} />
                      </span>
                      <span className="side-text">{label}</span>
                      {badge > 0 && (
                        <span
                          className={`side-badge ${to === "/manutencoes" && late ? "hot" : ""}`}
                        >
                          {badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <p className="verse">
            “Cada um exerça o dom que recebeu para servir os outros.”<small>1 Pedro 4:10</small>
          </p>
          <div className="side-user">
            <Link to={perfil} className="side-user-link" data-tip="Meu perfil">
              <Avatar name={data.profile.name || "Membro"} photo={data.profile.photo_url} />
              <span className="side-text">
                <strong>{data.profile.name || "Membro"}</strong>
                <small>{data.profile.email || (data.admin ? "Administrador" : "Membro")}</small>
              </span>
            </Link>
            {data.demo ? (
              <Link to="/entrar" className="side-user-action" aria-label="Entrar" title="Entrar">
                <LogIn size={15} />
              </Link>
            ) : (
              <button
                type="button"
                className="side-user-action"
                onClick={leave}
                aria-label="Sair"
                title="Sair"
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <span className="topbar-breadcrumb">
              Meu espaço <span>/</span>
            </span>
            <span className="topbar-title">{current.label}</span>
            {data.demo && (
              <span className="demo-pill">
                <Eye size={12} />
                Demonstração
              </span>
            )}
          </div>
          <div className="topbar-right">
            <Link
              to={perfil}
              hash="notificacoes"
              className="round-btn"
              title="Notificações"
              aria-label={`Notificações${unread ? `: ${unread} não lidas` : ""}`}
            >
              <Bell size={17} strokeWidth={1.8} />
              {unread > 0 && <span className="round-badge">{unread}</span>}
            </Link>
            {data.demo && (
              <Button size="sm" asChild>
                <Link to="/entrar" aria-label="Entrar com Google">
                  <LogIn />
                  <span className="signin-label">Entrar com Google</span>
                </Link>
              </Button>
            )}
            <Link
              to={perfil}
              aria-label="Meu perfil"
              className="topbar-user no-underline text-foreground"
            >
              <Avatar name={data.profile.name || "Membro"} photo={data.profile.photo_url} />
              <div>
                <strong className="text-sm">{data.profile.name}</strong>
                <small>{data.admin ? "Administrador" : "Membro"}</small>
              </div>
            </Link>
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="content">
          {children}
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Navegação principal no celular">
        {nav.map(({ label, icon: Icon, to, demo }) => (
          <Link
            key={to}
            to={data.demo ? demo : to}
            className="bottom-link"
            activeProps={{ className: "active" }}
            activeOptions={{ exact: true }}
          >
            <Icon strokeWidth={1.7} />
            {label === "Manutenções" ? "Cuidados" : label}
          </Link>
        ))}
      </nav>
      <GlobalForms />
    </div>
  );
}
