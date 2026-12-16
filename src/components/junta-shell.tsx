import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Home,
  Contact,
  CalendarDays,
  Wrench,
  Users,
  Church,
  UserRound,
  LogOut,
  LogIn,
  Eye,
  HeartHandshake,
  ShoppingBasket,
  HandHelping,
  ChevronLeft,
  LayoutGrid,
  ChevronRight,
  ArrowLeftRight,
  Inbox,
} from "lucide-react";
import { Drawer } from "vaul";
import { Button } from "@/components/ui/button";
import { Avatar } from "./junta-common";
import { useJunta } from "./junta-context";
import { GlobalForms } from "./junta-forms";
import { NotificationBell } from "./junta-notifications";
import { FetchIndicator, PullToRefresh } from "./loader";
import { signOut } from "@/lib/junta.functions";

/** System owners: requests to register new churches, waiting for them. */
function RequestsNotice({ className }: { className: string }) {
  const { data } = useJunta();
  const n = data.pending_requests;
  if (!n || data.demo) return null;
  return (
    <Link to="/igrejas" className={className} data-tip={`${n} pedido(s) de igreja`}>
      <Inbox size={14} aria-hidden="true" />
      <span className="requests-notice-text">
        {n === 1 ? "1 pedido de nova igreja" : `${n} pedidos de novas igrejas`}
      </span>
      <span className="requests-notice-count">{n}</span>
    </Link>
  );
}

/** The church being viewed; outside the demo, a tap goes to the church picker. */
function ChurchSwitch({ className }: { className: string }) {
  const { data } = useJunta();
  const inner = (
    <>
      <span className="church-switch-icon" aria-hidden="true">
        <Church size={15} />
      </span>
      <span className="church-switch-text">
        <small>Igreja</small>
        <strong>{data.church.name}</strong>
      </span>
      {!data.demo && <ArrowLeftRight size={14} className="church-switch-go" aria-hidden="true" />}
    </>
  );
  if (data.demo)
    return (
      <div className={className} data-tip={data.church.name}>
        {inner}
      </div>
    );
  return (
    <Link
      to="/igrejas"
      className={className}
      data-tip={data.church.name}
      title={`${data.church.name} · ${data.church_count > 1 ? "Trocar de igreja" : "Igrejas"}`}
      aria-label={`${data.church.name}: trocar de igreja`}
    >
      {inner}
    </Link>
  );
}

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
    label: "Ministérios",
    icon: HandHelping,
    to: "/ministerios",
    demo: "/demo/ministerios",
    group: "Serviço",
    tone: "violet",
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
    label: "Famílias",
    icon: Contact,
    to: "/familias",
    demo: "/demo/familias",
    group: "Cuidado",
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
        <ChurchSwitch className="church-switch side-church" />
        <RequestsNotice className="requests-notice side-requests" />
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
              <em className="topbar-church" title={data.church.name}>
                {data.church.name}
              </em>{" "}
              <span>/</span>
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
            <NotificationBell />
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
      <MobileNav badges={badges} late={late} current={current.to} onLeave={() => void leave()} />
      <GlobalForms />
      <FetchIndicator />
      <PullToRefresh />
    </div>
  );
}

/** Main pages on the phone's tab bar; everything else is in the Menu drawer. */
const tabs = ["/inicio", "/escalas", "/manutencoes", "/visitacao"];

function MobileNav({
  badges,
  late,
  current,
  onLeave,
}: {
  badges: Partial<Record<string, number>>;
  late: boolean;
  current: string;
  onLeave: () => void;
}) {
  const { data } = useJunta();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Close the drawer after navigating.
  useEffect(() => setOpen(false), [pathname]);
  const inMenu = !tabs.includes(current);
  const badge = (to: string) => {
    const n = badges[to] ?? 0;
    return n > 0 ? (
      <span className={`tab-badge ${to === "/manutencoes" && late ? "hot" : ""}`}>{n}</span>
    ) : null;
  };
  return (
    <>
      <nav className="bottom-nav" aria-label="Navegação principal no celular">
        {nav
          .filter((n) => tabs.includes(n.to))
          .map(({ label, icon: Icon, to, demo }) => (
            <Link
              key={to}
              to={data.demo ? demo : to}
              className="bottom-link"
              activeProps={{ className: "active" }}
              activeOptions={{ exact: true }}
            >
              <span className="tab-icon">
                <Icon strokeWidth={1.8} />
                {badge(to)}
              </span>
              <span className="tab-label">{label}</span>
            </Link>
          ))}
        <button
          type="button"
          className={`bottom-link ${inMenu ? "active" : ""}`}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span className="tab-icon">
            <LayoutGrid strokeWidth={1.8} />
          </span>
          <span className="tab-label">Menu</span>
        </button>
      </nav>

      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="menu-overlay" />
          <Drawer.Content className="menu-drawer" aria-describedby={undefined}>
            <div className="menu-handle" aria-hidden="true" />
            <Drawer.Title className="sr-only">Menu</Drawer.Title>
            <Link to={data.demo ? "/demo/perfil" : "/perfil"} className="menu-user">
              <Avatar name={data.profile.name || "Membro"} photo={data.profile.photo_url} />
              <span>
                <strong>{data.profile.name || "Membro"}</strong>
                <small>{data.profile.email || (data.admin ? "Administrador" : "Membro")}</small>
              </span>
              <ChevronRight size={16} />
            </Link>
            <ChurchSwitch className="church-switch menu-church" />
            <RequestsNotice className="requests-notice menu-requests" />
            {groups.map((group) => (
              <section key={group} className="menu-group">
                <h3>{group}</h3>
                <div className="menu-grid">
                  {nav
                    .filter((n) => n.group === group)
                    .map(({ label, icon: Icon, to, demo, tone }) => (
                      <Link
                        key={to}
                        to={data.demo ? demo : to}
                        className="menu-item"
                        activeProps={{ className: "active" }}
                        activeOptions={{ exact: true }}
                      >
                        <span className={`side-icon icon-${tone}`}>
                          <Icon size={15} strokeWidth={2} />
                        </span>
                        <span className="menu-label">{label}</span>
                        {(badges[to] ?? 0) > 0 && (
                          <span
                            className={`side-badge ${to === "/manutencoes" && late ? "hot" : ""}`}
                          >
                            {badges[to]}
                          </span>
                        )}
                      </Link>
                    ))}
                </div>
              </section>
            ))}
            <div className="menu-foot">
              <p>
                “Cada um exerça o dom que recebeu para servir os outros.”{" "}
                <small>1 Pedro 4:10</small>
              </p>
              {data.demo ? (
                <Link to="/entrar" className="menu-leave">
                  <LogIn size={15} />
                  Entrar
                </Link>
              ) : (
                <button type="button" className="menu-leave" onClick={onLeave}>
                  <LogOut size={15} />
                  Sair
                </button>
              )}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}
