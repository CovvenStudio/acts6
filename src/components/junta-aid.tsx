import { useState, type FormEvent } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Minus,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  ShoppingBasket,
  Trash2,
  Undo2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useJunta } from "./junta-context";
import { Empty, Field, Modal, PhoneInput, Submit } from "./junta-common";
import {
  basketOf,
  foodUnits,
  localDate,
  missingFood,
  type AidFamily,
  type Basket,
  type BasketType,
  type Food,
  type JuntaData,
} from "@/lib/junta-types";
import {
  deleteAidFamily,
  deleteBasketType,
  deleteFood,
  fillBasket,
  saveAidFamily,
  saveBasketType,
  saveFood,
  setBasketDelivered,
  setBasketItem,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm } from "@/lib/confirm";

type Tab = "families" | "food";
type FoodTab = "baskets" | "types" | "foods";

const plural: Record<string, string> = { pacote: "pacotes", lata: "latas", caixa: "caixas" };
const number = (n: number) => n.toLocaleString("pt-PT", { maximumFractionDigits: 2 });
/** "2 latas", "1,5 kg". */
function amount(n: number, unit: string) {
  return `${number(n)} ${n > 1 ? (plural[unit] ?? unit) : unit}`;
}
function monthTitle(month: string) {
  const label = new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label[0]?.toUpperCase() + label.slice(1);
}
function shiftMonth(month: string, n: number) {
  const d = new Date(`${month}-15T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return localDate(d).slice(0, 7);
}

type BasketState = "none" | "empty" | "partial" | "ready" | "delivered";
const stateLabel: Record<BasketState, string> = {
  none: "Sem tipo de cabaz",
  empty: "Vazio",
  partial: "Em montagem",
  ready: "Pronto",
  delivered: "Entregue",
};
/** How full a basket is, 0–1, counting each food up to what its type asks for. */
function progressOf(type: BasketType | undefined, basket: Basket) {
  if (!type?.items.length) return 0;
  const total = type.items.reduce((sum, i) => sum + i.quantity, 0);
  const done = type.items.reduce(
    (sum, i) => sum + Math.min(i.quantity, basket.filled[i.food_id] ?? 0),
    0,
  );
  return total ? done / total : 0;
}
function stateOf(type: BasketType | undefined, basket: Basket): BasketState {
  if (!type) return "none";
  if (basket.delivered_at) return "delivered";
  const p = progressOf(type, basket);
  return p >= 1 ? "ready" : p > 0 ? "partial" : "empty";
}

/** Demo: change one family's basket of the month, creating it when needed. */
function withBasket(
  d: JuntaData,
  familyId: string,
  month: string,
  change: (b: Basket) => Basket,
): JuntaData {
  const current = basketOf(d.baskets, familyId, month);
  const next = { ...change(current), updated_at: new Date().toISOString() };
  return {
    ...d,
    baskets: d.baskets.some((b) => b.id === current.id)
      ? d.baskets.map((b) => (b.id === current.id ? next : b))
      : [...d.baskets, next],
  };
}

export function Assistance() {
  const { data } = useJunta();
  const [tab, setTab] = useState<Tab>("food");
  const [foodTab, setFoodTab] = useState<FoodTab>("baskets");
  const [family, setFamily] = useState<AidFamily | "new" | null>(null);
  const [food, setFood] = useState<Food | "new" | null>(null);
  const [type, setType] = useState<BasketType | "new" | null>(null);
  const activeFamilies = data.aid_families.filter((f) => f.active).length;

  const action =
    !data.admin || (tab === "food" && foodTab === "baskets")
      ? null
      : tab === "families"
        ? { label: "Nova família", run: () => setFamily("new") }
        : foodTab === "types"
          ? { label: "Novo tipo de cabaz", run: () => setType("new") }
          : { label: "Novo alimento", run: () => setFood("new") };

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Assistências</h1>
          <p className="heading-subtitle">Famílias assistidas e os cabazes de alimentação</p>
        </div>
        {action && (
          <Button onClick={action.run}>
            <Plus />
            {action.label}
          </Button>
        )}
      </div>

      <div className="filter-bar">
        <div className="segmented">
          {(
            [
              ["food", "Alimentação"],
              ["families", `Famílias (${activeFamilies})`],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              className={tab === id ? "selected" : ""}
              onClick={() => setTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        {tab === "food" && (
          <nav className="aid-subnav" aria-label="Alimentação">
            {(
              [
                ["baskets", "Cabazes"],
                ["types", "Tipos de cabaz"],
                ["foods", "Alimentos"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={foodTab === id ? "active" : ""}
                onClick={() => setFoodTab(id)}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>

      {tab === "families" ? (
        <FamilyList onEdit={setFamily} />
      ) : foodTab === "baskets" ? (
        <Baskets onFamilies={() => setTab("families")} />
      ) : foodTab === "types" ? (
        <TypeList onEdit={setType} />
      ) : (
        <FoodList onEdit={setFood} />
      )}

      {family && (
        <FamilyForm family={family === "new" ? null : family} onClose={() => setFamily(null)} />
      )}
      {food && <FoodForm food={food === "new" ? null : food} onClose={() => setFood(null)} />}
      {type && <TypeForm type={type === "new" ? null : type} onClose={() => setType(null)} />}
    </>
  );
}

// ---- Cabazes: one per family, filled as donations arrive ----
function Baskets({ onFamilies }: { onFamilies: () => void }) {
  const { data } = useJunta();
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const families = data.aid_families.filter((f) => f.active);
  const missing = missingFood(data, month);
  const states = families.map((f) =>
    stateOf(
      data.basket_types.find((t) => t.id === f.basket_type_id),
      basketOf(data.baskets, f.id, month),
    ),
  );
  const count = (s: BasketState) => states.filter((x) => x === s).length;

  return (
    <>
      <div className="aid-month">
        <div className="aid-month-nav">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mês anterior"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <strong>{monthTitle(month)}</strong>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <p className="help-text">
          {families.length} {families.length === 1 ? "cabaz" : "cabazes"} · {count("ready")}{" "}
          {count("ready") === 1 ? "pronto" : "prontos"} · {count("delivered")}{" "}
          {count("delivered") === 1 ? "entregue" : "entregues"}
        </p>
      </div>

      {missing.size > 0 && (
        <section className="aid-missing" aria-label="O que ainda falta">
          <h3>
            <ShoppingBasket size={16} />
            Ainda falta para os cabazes de {monthTitle(month).split(" ")[0]?.toLowerCase()}
          </h3>
          <ul>
            {[...missing].map(([foodId, n]) => {
              const f = data.foods.find((x) => x.id === foodId);
              return f ? (
                <li key={foodId}>
                  <strong>{f.name}</strong> {amount(n, f.unit)}
                </li>
              ) : null;
            })}
          </ul>
        </section>
      )}

      {families.length ? (
        <div className="basket-grid">
          {families.map((f, i) => (
            <BasketCard key={f.id} family={f} month={month} state={states[i] ?? "none"} />
          ))}
        </div>
      ) : (
        <Empty title="Nenhuma família assistida">
          Cadastre as famílias e o tipo de cabaz de cada uma; os cabazes do mês aparecem aqui.
          {data.admin && (
            <>
              <br />
              <Button className="mt-4" variant="outline" onClick={onFamilies}>
                Ir para Famílias
              </Button>
            </>
          )}
        </Empty>
      )}
    </>
  );
}

function BasketCard({
  family,
  month,
  state,
}: {
  family: AidFamily;
  month: string;
  state: BasketState;
}) {
  const { data, act } = useJunta();
  const type = data.basket_types.find((t) => t.id === family.basket_type_id);
  const basket = basketOf(data.baskets, family.id, month);
  const progress = progressOf(type, basket);
  const locked = Boolean(basket.delivered_at);

  const setItem = (foodId: string, quantity: number) =>
    act(
      () => setBasketItem({ data: { family_id: family.id, month, food_id: foodId, quantity } }),
      "",
      (d) =>
        withBasket(d, family.id, month, (b) => ({
          ...b,
          filled: { ...b.filled, [foodId]: quantity },
        })),
    );
  const fill = (full: boolean) =>
    act(
      () => fillBasket({ data: { family_id: family.id, month, full } }),
      full ? "Cabaz completo." : "Cabaz esvaziado.",
      (d) =>
        withBasket(d, family.id, month, (b) => ({
          ...b,
          filled: full
            ? Object.fromEntries((type?.items ?? []).map((i) => [i.food_id, i.quantity]))
            : {},
        })),
    );
  const deliver = (delivered: boolean) =>
    act(
      () => setBasketDelivered({ data: { family_id: family.id, month, delivered } }),
      delivered ? "Cabaz marcado como entregue." : "Entrega desfeita.",
      (d) =>
        withBasket(d, family.id, month, (b) => ({
          ...b,
          delivered_at: delivered ? new Date().toISOString() : null,
        })),
    );

  return (
    <article className={`basket is-${state}`}>
      <header className="basket-head">
        <div className="min-w-0">
          <h3>{family.name}</h3>
          <p>
            {type?.name ?? "Sem tipo de cabaz"}
            {family.people
              ? ` · ${family.people} ${family.people === 1 ? "pessoa" : "pessoas"}`
              : ""}
          </p>
        </div>
        <span className={`basket-state is-${state}`}>{stateLabel[state]}</span>
      </header>
      {type && (
        <div
          className="basket-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-label="Quanto do cabaz já está montado"
        >
          <span style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      {type ? (
        <ul className="basket-items">
          {type.items.map((item) => {
            const f = data.foods.find((x) => x.id === item.food_id);
            if (!f) return null;
            const have = Math.min(item.quantity, basket.filled[item.food_id] ?? 0);
            const done = have >= item.quantity;
            return (
              <li key={item.food_id} className={done ? "done" : have ? "partial" : ""}>
                <button
                  type="button"
                  className="basket-check"
                  disabled={locked}
                  aria-label={done ? `Tirar ${f.name}` : `${f.name} completo`}
                  onClick={() => void setItem(item.food_id, done ? 0 : item.quantity)}
                >
                  {done && <Check size={12} strokeWidth={3} />}
                </button>
                <span className="basket-food">{f.name}</span>
                <span className="basket-qty">
                  {number(have)}/{amount(item.quantity, f.unit)}
                </span>
                {!locked && (
                  <span className="basket-step">
                    <button
                      type="button"
                      aria-label={`Menos ${f.name}`}
                      disabled={have <= 0}
                      onClick={() => void setItem(item.food_id, Math.max(0, have - 1))}
                    >
                      <Minus size={12} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Mais ${f.name}`}
                      disabled={done}
                      onClick={() => void setItem(item.food_id, Math.min(item.quantity, have + 1))}
                    >
                      <Plus size={12} />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="basket-none">
          {data.admin
            ? "Escolha o tipo de cabaz desta família em Famílias."
            : "O administrador ainda não definiu o tipo de cabaz."}
        </p>
      )}
      {type && (
        <footer className="basket-foot">
          {locked ? (
            <>
              <span className="help-text">
                <PackageCheck size={14} /> Entregue em{" "}
                {new Date(basket.delivered_at!).toLocaleDateString("pt-BR", {
                  day: "numeric",
                  month: "short",
                })}
              </span>
              <Button size="sm" variant="ghost" onClick={() => void deliver(false)}>
                <Undo2 />
                Desfazer
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void fill(progress < 1)}
                className="basket-fill"
              >
                {progress < 1 ? "Completar tudo" : "Esvaziar"}
              </Button>
              <Button
                size="sm"
                variant={progress >= 1 ? "default" : "outline"}
                disabled={progress < 1}
                onClick={() => void deliver(true)}
              >
                <PackageCheck />
                Entregue
              </Button>
            </>
          )}
        </footer>
      )}
    </article>
  );
}

// ---- Tipos de cabaz ----
function TypeList({ onEdit }: { onEdit: (t: BasketType) => void }) {
  const { data, act } = useJunta();
  if (!data.basket_types.length)
    return (
      <Empty title="Nenhum tipo de cabaz">
        {data.foods.length
          ? "Crie tipos como “Cabaz pequeno” ou “Cabaz familiar”, com a quantidade de cada alimento."
          : "Cadastre primeiro os alimentos em “Alimentos”; depois monte os tipos de cabaz."}
      </Empty>
    );
  return (
    <div className="basket-grid">
      {data.basket_types.map((t) => {
        const families = data.aid_families.filter((f) => f.basket_type_id === t.id && f.active);
        return (
          <article className="basket type" key={t.id}>
            <header className="basket-head">
              <div className="min-w-0">
                <h3>{t.name}</h3>
                {t.description && <p>{t.description}</p>}
              </div>
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" title="Mais opções" className="-mr-2 -mt-1">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(t)}>
                      <Pencil />
                      Editar tipo
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(
                          `Excluir o tipo “${t.name}”?${families.length ? ` ${families.length} família(s) ficarão sem tipo de cabaz.` : ""}`,
                        ).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteBasketType({ data: { id: t.id } }),
                              "Tipo de cabaz excluído.",
                              (d) => ({
                                ...d,
                                basket_types: d.basket_types.filter((x) => x.id !== t.id),
                                aid_families: d.aid_families.map((f) =>
                                  f.basket_type_id === t.id ? { ...f, basket_type_id: null } : f,
                                ),
                              }),
                            ),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir tipo
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </header>
            <ul className="type-items">
              {t.items.map((i) => {
                const f = data.foods.find((x) => x.id === i.food_id);
                return f ? (
                  <li key={i.food_id}>
                    <span>{f.name}</span>
                    <span className="basket-qty">{amount(i.quantity, f.unit)}</span>
                  </li>
                ) : null;
              })}
            </ul>
            <footer className="basket-foot">
              <span className="help-text">
                <Users size={14} />
                {families.length
                  ? `${families.length} ${families.length === 1 ? "família recebe" : "famílias recebem"}`
                  : "Nenhuma família recebe"}
              </span>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

function TypeForm({ type, onClose }: { type: BasketType | null; onClose: () => void }) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      description: String(f.get("description")).trim(),
      items: data.foods
        .map((food) => ({
          food_id: food.id,
          quantity: Number(String(f.get(`q-${food.id}`)).replace(",", ".")) || 0,
        }))
        .filter((i) => i.quantity > 0),
    };
    if (!values.items.length) {
      alert("Indique a quantidade de pelo menos um alimento.");
      return;
    }
    setBusy(true);
    const ok = await act(
      () => saveBasketType({ data: { ...values, ...(type ? { id: type.id } : {}) } }),
      "Tipo de cabaz salvo.",
      (d) => ({
        ...d,
        basket_types: type
          ? d.basket_types.map((x) => (x.id === type.id ? { ...x, ...values } : x))
          : [
              ...d.basket_types,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal
      title={type ? "Editar tipo de cabaz" : "Novo tipo de cabaz"}
      description="Quanto de cada alimento vai neste cabaz. Deixe vazio o que não entra."
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Nome">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={type?.name}
            placeholder="Ex.: Cabaz familiar"
          />
        </Field>
        <Field label="Descrição (opcional)">
          <input
            name="description"
            defaultValue={type?.description}
            placeholder="Ex.: Para 3 a 5 pessoas"
          />
        </Field>
        <div className="field">Alimentos</div>
        {data.foods.length ? (
          <div className="type-pick">
            {data.foods.map((food) => (
              <label key={food.id}>
                <span>{food.name}</span>
                <input
                  name={`q-${food.id}`}
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  placeholder="0"
                  defaultValue={type?.items.find((i) => i.food_id === food.id)?.quantity ?? ""}
                />
                <small>{plural[food.unit] ?? food.unit}</small>
              </label>
            ))}
          </div>
        ) : (
          <p className="help-text mb-4">Cadastre os alimentos primeiro, na aba “Alimentos”.</p>
        )}
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

// ---- Alimentos: what we ask for as donations ----
function FoodList({ onEdit }: { onEdit: (f: Food) => void }) {
  const { data, act } = useJunta();
  const month = localDate().slice(0, 7);
  const missing = missingFood(data, month);
  if (!data.foods.length)
    return (
      <Empty title="Nenhum alimento cadastrado">
        Cadastre os alimentos que a Junta quer receber em doação, com a unidade de cada um.
      </Empty>
    );
  return (
    <div className="mem-list">
      <div className="food-row mem-head">
        <span>Alimento</span>
        <span>Unidade</span>
        <span>Nos cabazes</span>
        <span>Falta este mês</span>
        <span />
      </div>
      {data.foods.map((f) => {
        const types = data.basket_types.filter((t) => t.items.some((i) => i.food_id === f.id));
        const gap = missing.get(f.id) ?? 0;
        return (
          <div className="food-row" key={f.id}>
            <strong>{f.name}</strong>
            <span className="text-muted-foreground">{f.unit}</span>
            <span className="text-muted-foreground">
              {types.length ? types.map((t) => t.name).join(", ") : "—"}
            </span>
            <span className={gap ? "food-gap" : "food-ok"}>
              {gap ? amount(gap, f.unit) : "Nada"}
            </span>
            <span className="visit-actions">
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" title="Mais opções">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(f)}>
                      <Pencil />
                      Editar alimento
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(
                          `Excluir ${f.name}?${types.length ? " Ele sai também dos tipos de cabaz." : ""}`,
                        ).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteFood({ data: { id: f.id } }),
                              "Alimento excluído.",
                              (d) => ({
                                ...d,
                                foods: d.foods.filter((x) => x.id !== f.id),
                                basket_types: d.basket_types.map((t) => ({
                                  ...t,
                                  items: t.items.filter((i) => i.food_id !== f.id),
                                })),
                              }),
                            ),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir alimento
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function FoodForm({ food, onClose }: { food: Food | null; onClose: () => void }) {
  const { act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = { name: String(f.get("name")).trim(), unit: String(f.get("unit")) };
    setBusy(true);
    const ok = await act(
      () => saveFood({ data: { ...values, ...(food ? { id: food.id } : {}) } }),
      "Alimento salvo.",
      (d) => ({
        ...d,
        foods: food
          ? d.foods.map((x) => (x.id === food.id ? { ...x, ...values } : x))
          : [
              ...d.foods,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ].sort((a, b) => a.name.localeCompare(b.name)),
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={food ? "Editar alimento" : "Novo alimento"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Alimento">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={food?.name}
            placeholder="Ex.: Arroz"
          />
        </Field>
        <Field label="Unidade">
          <Select name="unit" defaultValue={food?.unit ?? "kg"}>
            {[...new Set([...foodUnits, ...(food ? [food.unit] : [])])].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        </Field>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

// ---- Famílias assistidas ----
function FamilyList({ onEdit }: { onEdit: (f: AidFamily) => void }) {
  const { data, act } = useJunta();
  if (!data.aid_families.length)
    return (
      <Empty title="Nenhuma família assistida">
        {data.admin
          ? "Use “Nova família” para cadastrar nome, morada, telefone e o tipo de cabaz."
          : "O administrador ainda não cadastrou famílias."}
      </Empty>
    );
  const families = [...data.aid_families].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
  );
  return (
    <div className="mem-list">
      <div className="family-row mem-head">
        <span>Família</span>
        <span>Morada</span>
        <span>Telefone</span>
        <span>Cabaz</span>
        <span />
      </div>
      {families.map((f) => {
        const type = data.basket_types.find((t) => t.id === f.basket_type_id);
        return (
          <div className={`family-row ${f.active ? "" : "inactive"}`} key={f.id}>
            <span className="visit-family">
              <strong>
                {f.name}
                {!f.active && <span className="mem-inactive">Inativa</span>}
              </strong>
              <small>
                {f.people ? `${f.people} ${f.people === 1 ? "pessoa" : "pessoas"}` : ""}
                {f.people && f.notes ? " · " : ""}
                {f.notes}
              </small>
            </span>
            <span className="family-cell">
              {f.address ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.address)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin size={14} />
                  {f.address}
                </a>
              ) : (
                "—"
              )}
            </span>
            <span className="family-cell tabular-nums">
              {f.phone ? (
                <a href={`tel:${f.phone.replace(/\s/g, "")}`}>
                  <Phone size={14} />
                  {f.phone}
                </a>
              ) : (
                "—"
              )}
            </span>
            <span className="family-cell">
              {type ? type.name : <span className="food-gap">Sem cabaz</span>}
            </span>
            <span className="visit-actions">
              {data.admin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" title="Mais opções">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(f)}>
                      <Pencil />
                      Editar família
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void askConfirm(`Excluir a ${f.name} e os cabazes dela?`).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteAidFamily({ data: { id: f.id } }),
                              "Família excluída.",
                              (d) => ({
                                ...d,
                                aid_families: d.aid_families.filter((x) => x.id !== f.id),
                                baskets: d.baskets.filter((b) => b.family_id !== f.id),
                              }),
                            ),
                        )
                      }
                    >
                      <Trash2 />
                      Excluir família
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function FamilyForm({ family, onClose }: { family: AidFamily | null; onClose: () => void }) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      address: String(f.get("address")).trim(),
      phone: String(f.get("phone")),
      people: Number(f.get("people")) || null,
      basket_type_id: String(f.get("type")) || null,
      notes: String(f.get("notes")).trim(),
      active: f.get("active") === "on",
    };
    setBusy(true);
    const ok = await act(
      () => saveAidFamily({ data: { ...values, ...(family ? { id: family.id } : {}) } }),
      "Família salva.",
      (d) => ({
        ...d,
        aid_families: family
          ? d.aid_families.map((x) => (x.id === family.id ? { ...x, ...values } : x))
          : [
              ...d.aid_families,
              { ...values, id: crypto.randomUUID(), created_at: new Date().toISOString() },
            ],
      }),
    );
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Modal title={family ? "Editar família" : "Nova família assistida"} open onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Família">
          <input
            name="name"
            required
            minLength={2}
            defaultValue={family?.name}
            placeholder="Ex.: Família Antunes"
          />
        </Field>
        <Field label="Morada">
          <input
            name="address"
            defaultValue={family?.address}
            placeholder="Rua, número, andar, localidade"
          />
        </Field>
        <Field label="Telefone">
          <PhoneInput name="phone" defaultValue={family?.phone} />
        </Field>
        <div className="form-grid">
          <Field label="Pessoas na casa">
            <input
              name="people"
              type="number"
              min="1"
              max="30"
              defaultValue={family?.people ?? ""}
            />
          </Field>
          <Field label="Tipo de cabaz">
            <Select name="type" defaultValue={family?.basket_type_id ?? ""}>
              <option value="">Nenhum por enquanto</option>
              {data.basket_types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Observações (opcional)">
          <textarea name="notes" maxLength={500} rows={2} defaultValue={family?.notes} />
        </Field>
        <label className="form-check">
          <input type="checkbox" name="active" defaultChecked={family?.active ?? true} />
          Recebe assistência atualmente
        </label>
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}
