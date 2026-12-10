import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { CalendarDays, Users, Wrench } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Busy } from "@/components/loader";
import { Brand } from "@/components/junta-common";
import { getSession } from "@/lib/junta.functions";
import { pageHead } from "@/lib/metadata";

const messages: Record<string, string> = {
  "nao-cadastrado":
    "Este e-mail ainda não está cadastrado no Diakon6 App. Peça ao administrador para cadastrar você como membro e tente de novo.",
  expirado: "O login demorou demais ou foi interrompido. Tente de novo.",
  cancelado: "O login com Google foi cancelado.",
  falha: "Não foi possível entrar agora. Tente novamente em instantes.",
};

export const Route = createFileRoute("/entrar")({
  validateSearch: z.object({ erro: z.string().optional(), email: z.string().optional() }),
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: "/inicio" });
  },
  head: () => pageHead("Entrar", "Acesse o Diakon6 com sua conta Google."),
  component: SignIn,
});

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

function SignIn() {
  const [leaving, setLeaving] = useState(false);
  const { erro, email } = Route.useSearch();
  return (
    <div className="auth-layout">
      <section className="auth-story" aria-label="Diakon6">
        <Brand />
        <PurposeVisual />
        <div className="auth-story-copy">
          <div className="eyebrow">Soli Deo Gloria</div>
          <h2>
            Servimos pela graça.
            <br />
            <span>Para a glória de Deus.</span>
          </h2>
          <p>
            Um espaço para organizar o ministério diaconal e cuidar do povo da aliança, servindo
            como Cristo nos serviu (Mc&nbsp;10.45).
          </p>
        </div>
        <div className="auth-story-footer">
          <span>DIAKON6</span>
          <span>Feito para servir.</span>
        </div>
      </section>
      <div className="auth-box">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className="auth-form">
          <img
            className="auth-logo"
            src="/brand/icon-512.png"
            alt="Diakon6"
            width={48}
            height={48}
          />
          <div className="page-eyebrow">Seu espaço de cuidado</div>
          <h1>Bom ter você aqui.</h1>
          <p>
            Tudo pronto para servir juntos. Entre na sua conta para acompanhar a vida da nossa
            igreja.
          </p>
          <Button asChild size="lg" variant="outline" className="google-signin w-full h-12">
            <a href="/api/auth/google" onClick={() => setLeaving(true)} aria-busy={leaving}>
              {leaving ? (
                <Busy>Abrindo o Google…</Busy>
              ) : (
                <>
                  <GoogleIcon />
                  Entrar com Google
                </>
              )}
            </a>
          </Button>
          {erro && (
            <div role="alert" className="auth-message bg-danger-soft text-destructive">
              {messages[erro] ?? messages["falha"]}
              {email && (
                <>
                  <br />
                  <strong>{email}</strong>
                </>
              )}
            </div>
          )}
          <p className="auth-access-note">Acesso para membros cadastrados.</p>
          <div className="auth-features">
            <span>
              <CalendarDays />
              Escalas
            </span>
            <span>
              <Users />
              Membros
            </span>
            <span>
              <Wrench />
              Manutenções
            </span>
          </div>
        </div>
        <p className="auth-footer">Cuidar. Servir. Caminhar juntos.</p>
      </div>
    </div>
  );
}

/** The diakon6 symbol inside soft orbits: the visual of the sign-in page. */
function PurposeVisual() {
  return (
    <div className="purpose-visual" aria-hidden="true">
      <div className="purpose-orbit purpose-orbit-outer" />
      <div className="purpose-orbit purpose-orbit-middle" />
      <div className="purpose-orbit purpose-orbit-inner" />
      <div className="purpose-core">
        <span className="brand-symbol-mark" />
      </div>
      <span className="purpose-star" />
    </div>
  );
}
