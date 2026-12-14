import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  MoreHorizontal,
  PackageCheck,
  PackageOpen,
  Pencil,
  Plus,
  ShoppingBasket,
  Trash2,
  Undo2,
  Users,
  Share2,
  Tags,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useJunta } from "./junta-context";
import { Empty, Field, Modal, Submit } from "./junta-common";
import {
  dateLabel,
  foodStock,
  foodUnits,
  localDate,
  missingFood,
  type Basket,
  type BasketType,
  type Food,
  type FoodCategory,
  type JuntaData,
  foodCategories,
  foodCategoryOf,
  foodIconChoices,
  isBuiltInCategory,
} from "@/lib/junta-types";
import {
  adjustStock,
  deleteBasket,
  deleteBasketType,
  deleteFood,
  fillBasket,
  saveBasket,
  saveBasketType,
  deleteFoodCategory,
  saveFood,
  saveFoodCategory,
  setBasketDelivered,
  setBasketItem,
} from "@/lib/junta.functions";
import { Select } from "./select";
import { askConfirm, askText } from "@/lib/confirm";
import { ShareDonations } from "./junta-donations";
import { FoodIcon } from "./food-icon";

type Tab = "baskets" | "stock" | "types";

const plural: Record<string, string> = { pacote: "pacotes", lata: "latas", caixa: "caixas" };
const number = (n: number) => n.toLocaleString("pt-PT", { maximumFractionDigits: 2 });
const round = (n: number) => Math.round(n * 1000) / 1000;
/** "2 latas", "1,5 kg". */
function amount(n: number, unit: string) {
  return `${number(n)} ${Math.abs(n) > 1 ? (plural[unit] ?? unit) : unit}`;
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
const toNumber = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", ".")) || 0;

type BasketState = "none" | "empty" | "partial" | "ready" | "delivered";
const stateLabel: Record<BasketState, string> = {
  none: "Sem tipo",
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

/** Demo: change one basket. */
const withBasket = (d: JuntaData, id: string, change: (b: Basket) => Basket): JuntaData => ({
  ...d,
  baskets: d.baskets.map((b) =>
    b.id === id ? { ...change(b), updated_at: new Date().toISOString() } : b,
  ),
});
/** Demo: fill a basket from what the stock has, like the server does. */
function demoFill(d: JuntaData, basket: Basket, type: BasketType): JuntaData {
  const others = { ...d, baskets: d.baskets.filter((b) => b.id !== basket.id) };
  const stock = foodStock(others);
  const filled: Record<string, number> = {};
  for (const i of type.items) {
    const n = Math.min(i.quantity, Math.max(0, stock.get(i.food_id) ?? 0));
    if (n > 0) filled[i.food_id] = n;
  }
  return withBasket(d, basket.id, (b) => ({ ...b, filled }));
}

export function Assistance() {
  const { data } = useJunta();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("baskets");
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [basketForm, setBasketForm] = useState<Basket | { family_id: string } | "new" | null>(null);
  const [food, setFood] = useState<Food | "new" | null>(null);
  const [type, setType] = useState<BasketType | "new" | null>(null);
  const [sharing, setSharing] = useState(false);
  const [managing, setManaging] = useState(false);
  // From Famílias: /assistencias?familia=<id> opens a new basket for that family.
  const linked = useRouterState({
    select: (s) => (s.location.search as Record<string, unknown>)["familia"],
  });
  useEffect(() => {
    if (typeof linked === "string" && data.admin && data.families.some((f) => f.id === linked)) {
      setTab("baskets");
      setBasketForm({ family_id: linked });
      void navigate({ href: window.location.pathname, replace: true, resetScroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);

  const monthBaskets = data.baskets.filter((b) => b.month === month).length;

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="welcome-heading">Assistências</h1>
          <p className="heading-subtitle">Cabazes para as famílias e o estoque de alimentos</p>
        </div>
        <div className="heading-actions">
          {tab === "baskets" && data.admin && (
            <Button
              onClick={() => setBasketForm("new")}
              disabled={!data.families.length || !data.basket_types.length}
            >
              <Plus />
              Novo cabaz
            </Button>
          )}
          {tab === "stock" && data.foods.length > 0 && (
            <Button variant="outline" onClick={() => setSharing(true)}>
              <Share2 />
              Partilhar o que falta
            </Button>
          )}
          {tab === "stock" && data.admin && (
            <Button variant="outline" onClick={() => setManaging(true)}>
              <Tags />
              Categorias
            </Button>
          )}
          {tab === "stock" && data.admin && (
            <Button onClick={() => setFood("new")}>
              <Plus />
              Novo alimento
            </Button>
          )}
          {tab === "types" && data.admin && (
            <Button onClick={() => setType("new")}>
              <Plus />
              Novo tipo de cabaz
            </Button>
          )}
        </div>
      </div>

      <div className="filter-bar">
        <div className="segmented">
          {(
            [
              ["baskets", `Cabazes (${monthBaskets})`],
              ["types", "Tipos de cabaz"],
              ["stock", "Estoque"],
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
      </div>

      {tab === "baskets" ? (
        <Baskets
          month={month}
          onMonth={setMonth}
          onNew={() => setBasketForm("new")}
          onEdit={setBasketForm}
          onTypes={() => setTab("types")}
          onStock={() => setTab("stock")}
        />
      ) : tab === "stock" ? (
        <Stock onEdit={setFood} />
      ) : (
        <TypeList onEdit={setType} onStock={() => setTab("stock")} />
      )}

      {basketForm && (
        <BasketForm
          basket={basketForm === "new" || !("id" in basketForm) ? null : basketForm}
          familyId={
            basketForm !== "new" && !("id" in basketForm) ? basketForm.family_id : undefined
          }
          month={month}
          onClose={() => setBasketForm(null)}
          onSaved={(m) => setMonth(m)}
        />
      )}
      {food && <FoodForm food={food === "new" ? null : food} onClose={() => setFood(null)} />}
      {sharing && <ShareDonations onClose={() => setSharing(false)} />}
      {managing && <FoodCategories onClose={() => setManaging(false)} />}
      {type && <TypeForm type={type === "new" ? null : type} onClose={() => setType(null)} />}
    </>
  );
}

// ---- Cabazes: one per family and month, filled from the stock ----
function Baskets({
  month,
  onMonth,
  onNew,
  onEdit,
  onTypes,
  onStock,
}: {
  month: string;
  onMonth: (m: string) => void;
  onNew: () => void;
  onEdit: (b: Basket) => void;
  onTypes: () => void;
  onStock: () => void;
}) {
  const { data } = useJunta();
  const family = (id: string) => data.families.find((f) => f.id === id);
  const baskets = data.baskets
    .filter((b) => b.month === month)
    .sort((a, b) =>
      (family(a.family_id)?.name ?? "").localeCompare(family(b.family_id)?.name ?? ""),
    );
  const states = baskets.map((b) =>
    stateOf(
      data.basket_types.find((t) => t.id === b.type_id),
      b,
    ),
  );
  const count = (s: BasketState) => states.filter((x) => x === s).length;
  const missing = missingFood(data, month);
  const stock = foodStock(data);

  return (
    <>
      <div className="aid-month">
        <div className="aid-month-nav">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mês anterior"
            onClick={() => onMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <strong>{monthTitle(month)}</strong>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => onMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        {baskets.length > 0 && (
          <p className="help-text">
            {baskets.length} {baskets.length === 1 ? "cabaz" : "cabazes"} · {count("ready")}{" "}
            {count("ready") === 1 ? "pronto" : "prontos"} · {count("delivered")}{" "}
            {count("delivered") === 1 ? "entregue" : "entregues"}
          </p>
        )}
      </div>

      {missing.size > 0 && (
        <section className="aid-need" aria-label="O que falta para os cabazes">
          <header>
            <h3>
              <ShoppingBasket size={16} />
              Para terminar os cabazes de {monthTitle(month).split(" ")[0]?.toLowerCase()}
            </h3>
            <Button size="sm" variant="ghost" onClick={onStock}>
              Ver estoque
              <ChevronRight />
            </Button>
          </header>
          <ul>
            {[...missing].map(([foodId, need]) => {
              const f = data.foods.find((x) => x.id === foodId);
              if (!f) return null;
              const have = Math.max(0, stock.get(foodId) ?? 0);
              const short = have < need;
              return (
                <li key={foodId} className={short ? "short" : "ok"}>
                  <strong>
                    <FoodIcon food={f} size="sm" />
                    {f.name}
                  </strong>
                  <span>falta {amount(need, f.unit)}</span>
                  <em>{have ? `${amount(have, f.unit)} no estoque` : "sem estoque"}</em>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {baskets.length ? (
        <div className="basket-grid">
          {baskets.map((b, i) => (
            <BasketCard
              key={b.id}
              basket={b}
              state={states[i] ?? "none"}
              onEdit={() => onEdit(b)}
            />
          ))}
        </div>
      ) : (
        <Empty title={`Nenhum cabaz em ${monthTitle(month).split(" ")[0]?.toLowerCase()}`}>
          {!data.families.length ? (
            <>
              Cadastre primeiro as famílias na página Famílias.
              <br />
              <Button className="mt-4" variant="outline" asChild>
                <Link to={data.demo ? "/demo/familias" : "/familias"}>Ir para Famílias</Link>
              </Button>
            </>
          ) : !data.basket_types.length ? (
            <>
              Crie os tipos de cabaz (o que vai em cada um) antes de montar os cabazes.
              <br />
              <Button className="mt-4" variant="outline" onClick={onTypes}>
                Ir para Tipos de cabaz
              </Button>
            </>
          ) : data.admin ? (
            <>
              Crie um cabaz para cada família que vai receber este mês, escolhendo o tipo.
              <br />
              <Button className="mt-4" onClick={onNew}>
                <Plus />
                Novo cabaz
              </Button>
            </>
          ) : (
            "O administrador ainda não criou os cabazes deste mês."
          )}
        </Empty>
      )}
    </>
  );
}

function BasketCard({
  basket,
  state,
  onEdit,
}: {
  basket: Basket;
  state: BasketState;
  onEdit: () => void;
}) {
  const { data, act } = useJunta();
  const family = data.families.find((f) => f.id === basket.family_id);
  const type = data.basket_types.find((t) => t.id === basket.type_id);
  const progress = progressOf(type, basket);
  const locked = Boolean(basket.delivered_at);
  const stock = foodStock(data);
  const hasItems = Object.values(basket.filled).some((n) => n > 0);
  // Something the basket still needs that the stock has.
  const canFill =
    type?.items.some(
      (i) => (basket.filled[i.food_id] ?? 0) < i.quantity && (stock.get(i.food_id) ?? 0) > 0,
    ) ?? false;

  const setItem = (foodId: string, quantity: number) =>
    act(
      () => setBasketItem({ data: { id: basket.id, food_id: foodId, quantity } }),
      "",
      (d) =>
        withBasket(d, basket.id, (b) => ({ ...b, filled: { ...b.filled, [foodId]: quantity } })),
    );
  const fill = async () => {
    if (!type) return;
    let short = 0;
    await act(
      async () => {
        short = (await fillBasket({ data: { id: basket.id, full: true } })).short;
      },
      "",
      (d) => demoFill(d, basket, type),
    );
    if (data.demo) {
      const after = demoFill(data, basket, type).baskets.find((b) => b.id === basket.id)!;
      short = type.items.filter((i) => (after.filled[i.food_id] ?? 0) < i.quantity).length;
    }
    if (short)
      toast.warning("Cabaz montado com o que havia no estoque.", {
        description: `${short} ${short === 1 ? "alimento ficou" : "alimentos ficaram"} em falta.`,
      });
    else toast.success("Cabaz completo.");
  };
  const empty = () =>
    act(
      () => fillBasket({ data: { id: basket.id, full: false } }),
      "Cabaz esvaziado: os alimentos voltaram para o estoque.",
      (d) => withBasket(d, basket.id, (b) => ({ ...b, filled: {} })),
    );
  const deliver = (delivered: boolean) =>
    act(
      () => setBasketDelivered({ data: { id: basket.id, delivered } }),
      delivered ? "Cabaz marcado como entregue." : "Entrega desfeita.",
      (d) =>
        withBasket(d, basket.id, (b) => ({
          ...b,
          delivered_at: delivered ? new Date().toISOString() : null,
        })),
    );
  const remove = () =>
    void askConfirm(
      `Excluir o cabaz de ${family?.name ?? "esta família"}?${
        hasItems && !locked ? " O que já está nele volta para o estoque." : ""
      }`,
    ).then(
      (ok) =>
        ok &&
        void act(
          () => deleteBasket({ data: { id: basket.id } }),
          "Cabaz excluído.",
          (d) => ({ ...d, baskets: d.baskets.filter((b) => b.id !== basket.id) }),
        ),
    );

  return (
    <article className={`basket is-${state}`}>
      <header className="basket-head">
        <div className="min-w-0">
          <h3>{family?.name ?? "Família excluída"}</h3>
          <p>
            {type?.name ?? "Sem tipo de cabaz"}
            {family?.members.length
              ? ` · ${family.members.length} ${family.members.length === 1 ? "pessoa" : "pessoas"}`
              : ""}
          </p>
        </div>
        <span className={`basket-state is-${state}`}>{stateLabel[state]}</span>
        {data.admin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" title="Mais opções" className="-mr-2 -mt-1">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!locked && (
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil />
                  Trocar tipo ou mês
                </DropdownMenuItem>
              )}
              {!locked && hasItems && (
                <DropdownMenuItem onSelect={() => void empty()}>
                  <PackageOpen />
                  Esvaziar (devolver ao estoque)
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={remove}
              >
                <Trash2 />
                Excluir cabaz
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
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
            const onShelf = Math.max(0, stock.get(item.food_id) ?? 0);
            // What one tap on the check can put in: up to the need, as far as the stock goes.
            const topUp = round(Math.min(item.quantity, have + onShelf));
            return (
              <li key={item.food_id} className={done ? "done" : have ? "partial" : ""}>
                <button
                  type="button"
                  className="basket-check"
                  disabled={locked || (!done && topUp <= have)}
                  aria-label={done ? `Tirar ${f.name}` : `Pôr ${f.name}`}
                  onClick={() => void setItem(item.food_id, done ? 0 : topUp)}
                >
                  {done && <Check size={12} strokeWidth={3} />}
                </button>
                <span className="basket-food">
                  <span>
                    <FoodIcon food={f} size="sm" />
                    {f.name}
                  </span>
                  {!done && !locked && (
                    <small className={onShelf ? "basket-stock" : "basket-stock out"}>
                      {onShelf ? `${number(onShelf)} no estoque` : "sem estoque"}
                    </small>
                  )}
                </span>
                <span className="basket-qty">
                  {number(have)}/{amount(item.quantity, f.unit)}
                </span>
                {!locked && (
                  <span className="basket-step">
                    <button
                      type="button"
                      aria-label={`Menos ${f.name}`}
                      disabled={have <= 0}
                      onClick={() => void setItem(item.food_id, round(Math.max(0, have - 1)))}
                    >
                      <Minus size={12} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Mais ${f.name}`}
                      disabled={done || onShelf <= 0}
                      onClick={() =>
                        void setItem(
                          item.food_id,
                          round(Math.min(item.quantity, have + Math.min(1, onShelf))),
                        )
                      }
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
            ? "O tipo deste cabaz foi excluído: escolha outro em “Trocar tipo ou mês”."
            : "Este cabaz está sem tipo."}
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
              {progress < 1 ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void fill()}
                  disabled={!canFill}
                  className="basket-fill"
                  title={canFill ? undefined : "O estoque não tem o que falta"}
                >
                  Completar com o estoque
                </Button>
              ) : (
                <span />
              )}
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

function BasketForm({
  basket,
  familyId,
  month,
  onClose,
  onSaved,
}: {
  basket: Basket | null;
  familyId: string | undefined;
  month: string;
  onClose: () => void;
  onSaved: (month: string) => void;
}) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  const [monthValue, setMonthValue] = useState(basket?.month ?? month);
  const [famValue, setFamValue] = useState(basket?.family_id ?? familyId ?? "");
  const already = data.baskets.filter(
    (b) => b.family_id === famValue && b.month === monthValue && b.id !== basket?.id,
  ).length;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      family_id: String(f.get("family")),
      type_id: String(f.get("type")),
      month: String(f.get("month")),
    };
    const type = data.basket_types.find((t) => t.id === values.type_id);
    setBusy(true);
    const ok = await act(
      () => saveBasket({ data: { ...values, ...(basket ? { id: basket.id } : {}) } }),
      basket ? "Cabaz atualizado." : "Cabaz criado: agora é só montá-lo.",
      (d) => ({
        ...d,
        baskets: basket
          ? d.baskets.map((b) =>
              b.id === basket.id
                ? {
                    ...b,
                    ...values,
                    filled: Object.fromEntries(
                      Object.entries(b.filled).filter(([id]) =>
                        type?.items.some((i) => i.food_id === id),
                      ),
                    ),
                  }
                : b,
            )
          : [
              ...d.baskets,
              {
                ...values,
                id: crypto.randomUUID(),
                filled: {},
                delivered_at: null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
            ],
      }),
    );
    setBusy(false);
    if (ok) {
      onSaved(values.month);
      onClose();
    }
  }
  const months = [-1, 0, 1, 2].map((n) => shiftMonth(localDate().slice(0, 7), n));
  if (!months.includes(monthValue)) months.unshift(monthValue);
  return (
    <Modal
      title={basket ? "Trocar tipo ou mês" : "Novo cabaz"}
      description="Escolha a família e o tipo de cabaz. Depois monte-o com o que há no estoque."
      open
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Field label="Família">
          <Select
            name="family"
            required
            value={famValue}
            onChange={(e) => setFamValue(e.currentTarget.value)}
          >
            <option value="" disabled>
              Escolha a família
            </option>
            {data.families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.members.length ? ` (${f.members.length})` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="form-grid">
          <Field label="Tipo de cabaz">
            <Select name="type" required defaultValue={basket?.type_id ?? data.basket_types[0]?.id}>
              {data.basket_types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mês">
            <Select
              name="month"
              required
              value={monthValue}
              onChange={(e) => setMonthValue(e.currentTarget.value)}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthTitle(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {already > 0 && (
          <p className="help-text mb-4">
            Esta família já tem {already} {already === 1 ? "cabaz" : "cabazes"} neste mês.
          </p>
        )}
        <Submit busy={busy} onCancel={onClose} label={basket ? "Salvar" : "Criar cabaz"} />
      </form>
    </Modal>
  );
}

// ---- Estoque: how much of each food there is; baskets take from it as they are filled ----
function Stock({ onEdit }: { onEdit: (f: Food) => void }) {
  const { data, act } = useJunta();
  const month = localDate().slice(0, 7);
  const stock = foodStock(data);
  const missing = missingFood(data, month);
  const categories = foodCategories(data);

  if (!data.foods.length)
    return (
      <Empty title="Nenhum alimento cadastrado">
        {data.admin
          ? "Use “Novo alimento” para cadastrar o que a Junta recebe (arroz, massa, leite…), com a unidade de cada um."
          : "O administrador ainda não cadastrou os alimentos."}
      </Empty>
    );

  return (
    <>
      <p className="help-text mb-4">
        Indique quanto há de cada alimento. Ao montar os cabazes, a quantidade diminui sozinha.
      </p>
      <div className="mem-list">
        <div className="stock-row mem-head">
          <span>Alimento</span>
          <span>Em estoque</span>
          <span>Falta nos cabazes de {monthTitle(month).split(" ")[0]?.toLowerCase()}</span>
          <span />
        </div>
        {categories.flatMap((c) => {
          const foods = data.foods.filter((f) => foodCategoryOf(f, categories) === c.id);
          if (!foods.length) return [];
          return [
            <div className="stock-group" key={`group-${c.id}`}>
              {c.name}
              <small>{foods.length}</small>
            </div>,
            ...foods.map((f) => {
              const have = stock.get(f.id) ?? 0;
              const need = missing.get(f.id) ?? 0;
              const types = data.basket_types.filter((t) =>
                t.items.some((i) => i.food_id === f.id),
              );
              return (
                <div className="stock-row" key={f.id}>
                  <span className="stock-name">
                    <FoodIcon food={f} />
                    <strong>{f.name}</strong>
                    <small>
                      {types.length ? types.map((t) => t.name).join(", ") : "Em nenhum cabaz"}
                    </small>
                  </span>
                  <StockInput food={f} value={have} />
                  <span className={`stock-qty ${need > Math.max(0, have) ? "buy" : "muted"}`}>
                    <small>Falta nos cabazes</small>
                    {need ? amount(need, f.unit) : "—"}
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
                                `Excluir ${f.name}? Ele sai dos tipos de cabaz, dos cabazes e do estoque.`,
                              ).then(
                                (ok) =>
                                  ok &&
                                  void act(
                                    () => deleteFood({ data: { id: f.id } }),
                                    "Alimento excluído.",
                                    (d) => ({
                                      ...d,
                                      foods: d.foods.filter((x) => x.id !== f.id),
                                      food_moves: d.food_moves.filter((m) => m.food_id !== f.id),
                                      basket_types: d.basket_types.map((t) => ({
                                        ...t,
                                        items: t.items.filter((i) => i.food_id !== f.id),
                                      })),
                                      baskets: d.baskets.map((b) => {
                                        const filled = { ...b.filled };
                                        delete filled[f.id];
                                        return { ...b, filled };
                                      }),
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
            }),
          ];
        })}
      </div>
    </>
  );
}

/** The quantity on the shelf, edited in place: saved on Enter, on leaving the field, or a
 *  moment after the last tap on − / +. */
function StockInput({ food, value }: { food: Food; value: number }) {
  const { act } = useJunta();
  const shown = Math.max(0, value);
  const [text, setText] = useState(String(shown));
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setText(String(shown)), [shown]);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  const parse = (t: string) => round(Math.max(0, Number(t.replace(",", ".")) || 0));
  const save = async (t: string) => {
    clearTimeout(timer.current ?? undefined);
    const counted = parse(t);
    setText(String(counted));
    if (counted === shown) return;
    const diff = round(counted - value);
    setSaving(true);
    await act(
      () => adjustStock({ data: { food_id: food.id, counted, note: "" } }),
      `${food.name}: ${amount(counted, food.unit)} em estoque.`,
      (d) => ({
        ...d,
        food_moves: [
          {
            id: crypto.randomUUID(),
            food_id: food.id,
            quantity: diff,
            kind: "adjust" as const,
            note: "",
            date: localDate(),
            by: d.profile.name,
            created_at: new Date().toISOString(),
          },
          ...d.food_moves,
        ],
      }),
    );
    setSaving(false);
  };
  const step = (n: number) => {
    const next = String(round(Math.max(0, parse(text) + n)));
    setText(next);
    clearTimeout(timer.current ?? undefined);
    timer.current = setTimeout(() => void save(next), 700);
  };
  return (
    <span className={`stock-edit ${shown <= 0 ? "out" : ""} ${saving ? "saving" : ""}`}>
      <small>Em estoque</small>
      <span className="stock-field">
        <button
          type="button"
          aria-label={`Menos ${food.name}`}
          disabled={parse(text) <= 0}
          onClick={() => step(-1)}
        >
          <Minus size={13} />
        </button>
        <input
          value={text}
          inputMode="decimal"
          aria-label={`${food.name} em estoque (${food.unit})`}
          onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ""))}
          onFocus={(e) => e.target.select()}
          onBlur={() => void save(text)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setText(String(shown));
              clearTimeout(timer.current ?? undefined);
            }
          }}
        />
        <button type="button" aria-label={`Mais ${food.name}`} onClick={() => step(1)}>
          <Plus size={13} />
        </button>
      </span>
      <em>{plural[food.unit] && parse(text) !== 1 ? plural[food.unit] : food.unit}</em>
    </span>
  );
}

// ---- Tipos de cabaz ----
function TypeList({ onEdit, onStock }: { onEdit: (t: BasketType) => void; onStock: () => void }) {
  const { data, act } = useJunta();
  const month = localDate().slice(0, 7);
  if (!data.basket_types.length)
    return (
      <Empty title="Nenhum tipo de cabaz">
        {data.foods.length ? (
          "Crie tipos como “Cabaz pequeno” ou “Cabaz familiar”, com a quantidade de cada alimento."
        ) : (
          <>
            Cadastre primeiro os alimentos no Estoque; depois monte os tipos de cabaz.
            <br />
            <Button className="mt-4" variant="outline" onClick={onStock}>
              Ir para Estoque
            </Button>
          </>
        )}
      </Empty>
    );
  return (
    <div className="basket-grid">
      {data.basket_types.map((t) => {
        const used = data.baskets.filter((b) => b.type_id === t.id && b.month === month).length;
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
                          `Excluir o tipo “${t.name}”?${used ? ` ${used} cabaz(es) deste mês ficarão sem tipo.` : ""}`,
                        ).then(
                          (ok) =>
                            ok &&
                            void act(
                              () => deleteBasketType({ data: { id: t.id } }),
                              "Tipo de cabaz excluído.",
                              (d) => ({
                                ...d,
                                basket_types: d.basket_types.filter((x) => x.id !== t.id),
                                baskets: d.baskets.map((b) =>
                                  b.type_id === t.id ? { ...b, type_id: null } : b,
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
                    <span>
                      <FoodIcon food={f} size="sm" />
                      {f.name}
                    </span>
                    <span className="basket-qty">{amount(i.quantity, f.unit)}</span>
                  </li>
                ) : null;
              })}
            </ul>
            <footer className="basket-foot">
              <span className="help-text">
                <Users size={14} />
                {used
                  ? `${used} ${used === 1 ? "cabaz" : "cabazes"} em ${monthTitle(month).split(" ")[0]?.toLowerCase()}`
                  : "Nenhum cabaz este mês"}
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
        .map((food) => ({ food_id: food.id, quantity: toNumber(f.get(`q-${food.id}`)) }))
        .filter((i) => i.quantity > 0),
    };
    if (!values.items.length) {
      toast.error("Indique a quantidade de pelo menos um alimento.");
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
                <span>
                  <FoodIcon food={food} size="sm" />
                  {food.name}
                </span>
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
          <p className="help-text mb-4">Cadastre os alimentos primeiro, na aba “Estoque”.</p>
        )}
        <Submit busy={busy} onCancel={onClose} />
      </form>
    </Modal>
  );
}

function FoodForm({ food, onClose }: { food: Food | null; onClose: () => void }) {
  const { data, act } = useJunta();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(food?.name ?? "");
  const [icon, setIcon] = useState(food?.icon ?? "");
  const categories = foodCategories(data);
  const [category, setCategory] = useState(food ? foodCategoryOf(food, categories) : "");
  async function newCategory() {
    const label = await askText("Nova categoria de alimentos", {
      placeholder: "Ex.: Produtos de limpeza",
      confirmLabel: "Criar",
    });
    if (!label?.trim()) return;
    const id = crypto.randomUUID();
    const created = { id, name: label.trim(), created_at: new Date().toISOString() };
    const ok = await act(
      () => saveFoodCategory({ data: { id, name: created.name } }),
      "Categoria criada.",
      (d) => ({ ...d, food_categories: [...d.food_categories, created] }),
    );
    if (ok) setCategory(id);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values = {
      name: String(f.get("name")).trim(),
      unit: String(f.get("unit")),
      icon,
      category,
    };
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
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            placeholder="Ex.: Arroz"
          />
        </Field>
        <div className="field">Tipo</div>
        <div className="food-category-pick">
          <Select
            name="category"
            required
            value={category}
            onChange={(e) => setCategory(e.currentTarget.value)}
          >
            <option value="" disabled>
              Escolha o tipo do alimento
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          {data.admin && (
            <Button type="button" variant="outline" onClick={() => void newCategory()}>
              <Plus />
              Nova
            </Button>
          )}
        </div>
        <div className="field">Ícone</div>
        <div className="icon-pick" role="radiogroup" aria-label="Ícone do alimento">
          <button
            type="button"
            role="radio"
            aria-checked={!icon}
            className={!icon ? "selected auto" : "auto"}
            title="Escolhido pelo nome"
            onClick={() => setIcon("")}
          >
            <FoodIcon food={{ name, icon: "" }} size="sm" />
            <small>Auto</small>
          </button>
          {foodIconChoices.map((choice) => (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={icon === choice}
              className={icon === choice ? "selected" : ""}
              title={choice}
              onClick={() => setIcon(choice)}
            >
              <FoodIcon icon={choice} size="sm" />
            </button>
          ))}
        </div>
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

/** Estoque → Categorias: the built-in kinds of food and those the Junta created. */
function FoodCategories({ onClose }: { onClose: () => void }) {
  const { data, act } = useJunta();
  const categories = foodCategories(data);
  const count = (id: string) =>
    data.foods.filter((f) => foodCategoryOf(f, categories) === id).length;
  async function edit(c?: FoodCategory) {
    const name = (
      await askText(c ? "Renomear categoria" : "Nova categoria de alimentos", {
        value: c?.name ?? "",
        placeholder: "Ex.: Produtos de limpeza",
        confirmLabel: c ? "Salvar" : "Criar",
      })
    )?.trim();
    if (!name) return;
    const id = c?.id ?? crypto.randomUUID();
    await act(
      () => saveFoodCategory({ data: { id, name } }),
      c ? "Categoria renomeada." : "Categoria criada.",
      (d) => ({
        ...d,
        food_categories: c
          ? d.food_categories.map((x) => (x.id === id ? { ...x, name } : x))
          : [...d.food_categories, { id, name, created_at: new Date().toISOString() }],
      }),
    );
  }
  async function remove(c: FoodCategory) {
    const n = count(c.id);
    if (
      !(await askConfirm(
        `Excluir a categoria ${c.name}?${n ? ` Os ${n} alimentos dela voltam para a categoria do seu ícone.` : ""}`,
        { confirmLabel: "Excluir", danger: true },
      ))
    )
      return;
    await act(
      () => deleteFoodCategory({ data: { id: c.id } }),
      "Categoria excluída.",
      (d) => ({
        ...d,
        food_categories: d.food_categories.filter((x) => x.id !== c.id),
        foods: d.foods.map((f) => (f.category === c.id ? { ...f, category: "" } : f)),
      }),
    );
  }
  return (
    <Modal
      title="Categorias de alimentos"
      description="Organizam o estoque e a lista de doações. Cada alimento tem a sua."
      open
      onClose={onClose}
    >
      <ul className="category-list">
        {categories.map((c) => (
          <li key={c.id}>
            <span>
              <strong>{c.name}</strong>
              <small>
                {count(c.id)} {count(c.id) === 1 ? "alimento" : "alimentos"}
                {isBuiltInCategory(c.id) ? " · padrão" : ""}
              </small>
            </span>
            {!isBuiltInCategory(c.id) && (
              <span className="visit-actions">
                <Button size="icon" variant="ghost" title="Renomear" onClick={() => void edit(c)}>
                  <Pencil />
                </Button>
                <Button size="icon" variant="ghost" title="Excluir" onClick={() => void remove(c)}>
                  <Trash2 />
                </Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className="dialog-submit">
        <Button variant="outline" onClick={() => void edit()}>
          <Plus />
          Nova categoria
        </Button>
        <Button onClick={onClose}>Concluir</Button>
      </div>
    </Modal>
  );
}
