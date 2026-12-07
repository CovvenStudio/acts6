import type { ReactNode } from "react";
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand, Avatar } from "./junta-common";
import { useJunta } from "./junta-context";
import { GlobalForms } from "./junta-forms";
import { signOut } from "@/lib/junta.functions";

const nav = [
  { label: "Início", icon: Home, to: "/inicio", demo: "/demo", mobile: true },
  { label: "Escalas", icon: CalendarDays, to: "/escalas", demo: "/demo/escalas", mobile: true },
  {
    label: "Manutenções",
    icon: Wrench,
    to: "/manutencoes",
    demo: "/demo/manutencoes",
    mobile: true,
  },
  {
    label: "Visitação",
    icon: HeartHandshake,
    to: "/visitacao",
    demo: "/demo/visitacao",
    mobile: true,
  },
  {
    label: "Assistências",
    icon: ShoppingBasket,
    to: "/assistencias",
    demo: "/demo/assistencias",
    mobile: true,
  },
  {
    label: "Ministérios",
    icon: HandHelping,
    to: "/ministerios",
    demo: "/demo/ministerios",
    mobile: true,
  },
  { label: "Membros", icon: Users, to: "/membros", demo: "/demo/membros", mobile: true },
  { label: "Eventos", icon: Church, to: "/cultos", demo: "/demo/cultos", mobile: true },
  { label: "Perfil", icon: UserRound, to: "/perfil", demo: "/demo/perfil", mobile: true },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const { data } = useJunta();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = nav.find((n) => pathname === (data.demo ? n.demo : n.to)) ?? nav[0];
  const unread = data.notifications.filter((n) => !n.read).length;
  const perfil = data.demo ? "/demo/perfil" : "/perfil";

  async function leave() {
    await signOut();
    queryClient.clear();
    await navigate({ to: "/entrar" });
  }

  return (
    <div className="shell">
      <a href="#conteudo" className="skip-link">
        Ir para o conteúdo
      </a>
      <aside className="sidebar">
        <Brand />
        <div className="nav-label">Seu espaço</div>
        <nav aria-label="Navegação principal">
          {nav.map(({ label, icon: Icon, to, demo }) => (
            <Button key={to} variant="ghost" asChild className="nav-link">
              <Link
                to={data.demo ? demo : to}
                activeProps={{ className: "active" }}
                activeOptions={{ exact: true }}
              >
                <Icon size={19} strokeWidth={1.7} />
                {label}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <p className="verse">
            “Cada um exerça o dom que recebeu para servir os outros.”<small>1 Pedro 4:10</small>
          </p>
          {data.demo ? (
            <Button variant="outline" className="sidebar-signin w-full" asChild>
              <Link to="/entrar">
                <LogIn />
                Entrar
              </Link>
            </Button>
          ) : (
            <Button variant="ghost" className="nav-link" onClick={leave}>
              <LogOut size={19} strokeWidth={1.7} />
              Sair
            </Button>
          )}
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
            <Button variant="ghost" size="icon" asChild title="Notificações" className="relative">
              <Link
                to={perfil}
                hash="notificacoes"
                aria-label={`Notificações${unread ? `: ${unread} não lidas` : ""}`}
              >
                <Bell size={19} strokeWidth={1.7} />
                {unread > 0 && (
                  <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-destructive text-[9px] font-bold text-primary-foreground grid place-items-center">
                    {unread}
                  </span>
                )}
              </Link>
            </Button>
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
        {nav
          .filter((n) => n.mobile)
          .map(({ label, icon: Icon, to, demo }) => (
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
