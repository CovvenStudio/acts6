import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Avatar, Brand, DutyLabel } from "@/components/junta-common";
import { getSession } from "@/lib/junta.functions";
import { pageHead } from "@/lib/metadata";

const messages: Record<string, string> = {
  "nao-cadastrado":
    "Este e-mail ainda não está cadastrado na Junta. Peça ao administrador para cadastrar você como membro e tente de novo.",
  expirado: "O login demorou demais ou foi interrompido. Tente de novo.",
  cancelado: "O login com Google foi cancelado.",
  falha: "Não foi possível entrar agora. Tente novamente em instantes.",
  config: "O servidor está sem uma configuração obrigatória:",
  banco:
    "O servidor não conseguiu falar com o banco de dados (MongoDB). Confira MONGODB_URI e o acesso de rede no Atlas.",
  google:
    "O Google recusou o login. Confira GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APP_URL e a URI de redirecionamento no Google Cloud.",
};

export const Route = createFileRoute("/entrar")({
  validateSearch: z.object({
    erro: z.string().optional(),
    email: z.string().optional(),
    detalhe: z.string().optional(),
  }),
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: "/inicio" });
  },
  head: () => pageHead("Entrar", "Acesse a Junta Diaconal com sua conta Google."),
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
  const { erro, email, detalhe } = Route.useSearch();
  return (
    <div className="auth-layout">
      <section className="auth-story" aria-label="Junta Diaconal">
        <Brand />
        <SchedulePreview />
        <div className="auth-story-copy">
          <h2>
            Quem serve em cada culto,
            <br />
            <span>sem precisar de planilha</span>
          </h2>
          <p>Escalas, membros e manutenções da Junta Diaconal em um só lugar</p>
        </div>
      </section>
      <div className="auth-box">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className="auth-form">
          <h1>Entrar no acts6</h1>
          <p>Use a conta Google do e-mail que a Junta cadastrou para você.</p>
          <Button asChild size="lg" variant="outline" className="google-signin w-full h-12">
            <a href="/api/auth/google">
              <GoogleIcon />
              Entrar com Google
            </a>
          </Button>
          {erro && (
            <div role="alert" className="auth-message bg-danger-soft text-destructive">
              {messages[erro] ?? messages["falha"]}
              {detalhe && (
                <>
                  {" "}
                  <code>{detalhe}</code>
                </>
              )}
              {email && (
                <>
                  <br />
                  <strong>{email}</strong>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** A static example of one Sunday in the escala: shows what the app does before signing in. */
function SchedulePreview() {
  const events = [
    {
      name: "Culto de Adoração",
      time: "10:00",
      tone: "tone-0",
      people: [
        { name: "Gabriel Oliveira", duty: "Oração do ofertório" },
        { name: "Paulo Ferreira", duty: null },
      ],
    },
    {
      name: "Reunião de Oração",
      time: "18:00",
      tone: "tone-1",
      people: [{ name: "Lucas Ribeiro", duty: "Devocional" }],
    },
  ];
  return (
    <div className="auth-preview" aria-hidden="true">
      <div className="auth-preview-head">
        <span>Domingo</span>
        <strong>13 de dezembro</strong>
      </div>
      {events.map((e) => (
        <div className={`auth-preview-event ${e.tone}`} key={e.name}>
          <div className="auth-preview-title">
            <strong>{e.name}</strong>
            <span>{e.time}</span>
          </div>
          {e.people.map((p, i) => (
            <div className="auth-preview-person" key={p.name}>
              <Avatar name={p.name} variant={i} />
              <span>{p.name}</span>
              {p.duty && (
                <small>
                  <DutyLabel names={[p.duty]} />
                </small>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
