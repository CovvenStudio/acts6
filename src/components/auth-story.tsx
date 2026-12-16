import { Brand } from "@/components/junta-common";

/** The dark left panel of the sign-in pages: brand, purpose and verse. */
export function AuthStory() {
  return (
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
          Um espaço para organizar o ministério diaconal e cuidar do povo da aliança, servindo como
          Cristo nos serviu (Mc&nbsp;10.45).
        </p>
      </div>
      <div className="auth-story-footer">
        <span>DIAKON6</span>
        <span>Feito para servir.</span>
      </div>
    </section>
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
