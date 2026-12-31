import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Pencil,
  CopyPlus,
  Eye,
  EyeOff,
  RotateCcw,
  House,
  Compass,
  Wine,
  Heart,
  ShoppingBag,
  Search,
  X,
  Plus,
  Check,
  ChevronRight,
  Shuffle,
  Star,
  Minus,
  ArrowRight,
  Cloud,
  Settings,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import { GoogleSignIn, Identity, type Session } from "./auth";
import { useCabinet } from "./cabinet";
import { Scan } from "./Scan";
import { RecipeEditor } from "./RecipeEditor";
import { recipeDraft, type RecipeAction } from "./import";
import { library, saveRecipe, deleteRecipe, picture, related } from "./library";
import { type Drink, missing, amount } from "./model";
import { directions } from "./methods";
import "./style.css";
const photo = (id: number) =>
  (window as any).photos?.[id] || "/" + id + ".webp";
const unique = (a: string[]) => [...new Set(a)];
const pantry = [
  "Lime",
  "Lemon",
  "Mint",
  "Sugar",
  "Simple syrup",
  "Cranberry juice",
  "Grapefruit soda",
  "Salt",
  "Orange",
  "Soda water",
  "Ginger beer",
  "Pineapple juice",
  "Agave",
  "Grapefruit juice",
];
const starter = [
  "Bourbon",
  "St-Germain",
  "Vodka",
  "Rye",
  "Mezcal",
  "Tequila",
  "Cointreau",
  "Angostura",
  "Sweet vermouth",
  "Lime",
  "Lemon",
  "Orange",
  "Mint",
  "Sugar",
  "Simple syrup",
  "Agave",
  "Salt",
  "Grapefruit soda",
  "Soda water",
  "Ginger beer",
  "Prosecco",
];
const names: Record<string, string> = {
  Bourbon: "Bulleit Frontier",
  "St-Germain": "Elderflower liqueur",
  Angostura: "Aromatic bitters",
  Lime: "Fresh fruit / juice",
  Orange: "Fresh fruit / juice",
  Lemon: "Fresh fruit / juice",
  Sugar: "Fine white sugar",
  "Simple syrup": "Equal parts sugar and water",
  Tequila: "Reposado",
};
const label = (name: string) => (Object.hasOwn(names, name) ? names[name] : "");
const tabs = ["Home", "Explore", "My bar", "Favourites", "Shopping"];
const icons = [House, Compass, Wine, Heart, ShoppingBag];
const toggle = (arr: string[], x: string) =>
  arr.includes(x) ? arr.filter((a) => a !== x) : [...arr, x];
function App({ session }: { session: Session }) {
  const [scan, setScan] = state<"prompt" | "picker">();
  const [online, setOnline] = state(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const [tab, T] = state(0),
    [query, Q] = state(""),
    [filter, F] = state("All"),
    [taste, A] = state(""),
    [detail, D] = state<string>(),
    [editor, setEditor] = state<RecipeAction>(),
    [settings, S] = state(false),
    [n, N] = state(1),
    [oz, O] = state(false),
    [checks, C] = state<string[]>([]),
    [toast, notify] = state("");
  const modal = useRef<HTMLDialogElement>(null);

  const pickerRequested = useRef(!!session.openScan);
  const {
    bar,
    person,
    member,
    index,
    switchTo,
    changes,
    dirty,
    busy,
    savingStock,
    message,
    update,
    changeStock,
    edit,
    backup,
    restore,
    request,
    startScan,
    refresh,
    save,
    logout,
  } = useCabinet(session, notify, () => {
    if (!pickerRequested.current) return;
    D(undefined);
    S(false);
    setScan("picker");
  });
  const { stock, list } = bar;
  const { all, edited } = library(bar);
  const hidden = new Set(person.hidden);
  const drinks = all.filter((d) => !hidden.has(d.id));
  const hiddenDrinks = all.filter((d) => hidden.has(d.id));
  const d = all.find((x) => x.id === detail);
  const myRecipe = (x: Drink) => x.source === "imported" || edited(x);
  const recipeKind = (x: Drink) =>
    x.source === "imported"
      ? "My recipe"
      : edited(x)
        ? "Edited " + x.kind.toLowerCase()
        : x.kind;
  const ingredients = unique(drinks.flatMap((d) => d.items.map((i) => i.name)))
    .filter((i) => i !== "Water")
    .sort();
  const pantrySuggestions = pantry
    .filter((item) => !stock.includes(item) && ingredients.includes(item))
    .slice(0, 8);
  const problem = session.error || message;
  const showProblem =
    session.error || (session.token && !member && !busy && message);
  function addRecipe() {
    pickerRequested.current = true;
    if (member && online) void startScan();
    setScan("prompt");
  }
  useEffect(() => {
    if (d || settings || scan) modal.current?.showModal();
    else modal.current?.close();
  }, [d?.id, settings, scan, editor]);
  useEffect(() => {
    const id = setTimeout(() => notify(""), 2700);
    return () => clearTimeout(id);
  }, [toast]);
  function close() {
    pickerRequested.current = false;
    setScan(undefined);
    setEditor(undefined);
    D(undefined);
    S(false);
  }
  function show(d: Drink) {
    setEditor(undefined);
    D(d.id);
    N(1);
    C([]);
    if (modal.current) modal.current.scrollTop = 0;
  }
  function go(i: number, f = "All") {
    close();
    T(i);
    Q("");
    F(f);
    A("");
    window.scrollTo(0, 0);
  }
  function openEditor(drink: Drink, mode: RecipeAction["mode"]) {
    setEditor({ drink, mode });
    if (modal.current) modal.current.scrollTop = 0;
  }
  function storeRecipe(drink: Drink) {
    if (
      !update(
        saveRecipe(bar, drink),
        editor?.mode === "edit" ? "Recipe updated" : "Recipe saved",
      )
    )
      return;
    if (editor?.mode !== "edit") go(1, "My recipes");
    show(drink);
  }
  function toggleHidden(drink: Drink) {
    const wasHidden = hidden.has(drink.id);
    if (
      !edit(
        { hidden: toggle(person.hidden ?? [], drink.id) },
        wasHidden
          ? "Recipe back on your menu"
          : "Hidden · Find it in Explore → Hidden",
      )
    )
      return;
    close();
    if (wasHidden && filter === "Hidden" && hiddenDrinks.length === 1) go(1);
  }
  function add(items: string[]) {
    update({ list: unique([...list, ...items]) }, "Shopping list updated");
  }
  function stockItem(k: string) {
    changeStock(
      toggle(stock, k),
      list.filter((a) => a !== k),
    );
  }
  const miss = (d: Drink) => missing(d, stock);
  const ready = drinks.filter((d) => !miss(d).length),
    near = drinks.filter((d) => miss(d).length === 1);
  const search = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const candidates = filter === "Hidden" ? hiddenDrinks : drinks;
  const matches = candidates.filter(
    (d) =>
      (tab !== 3 || person.fav.includes(d.id)) &&
      search(
        [
          d.name,
          d.taste,
          recipeKind(d),
          ...d.items.map((i) => i.name + " " + label(i.name)),
        ].join(" "),
      ) &&
      (!taste || taste === d.taste) &&
      (filter === "All" ||
        filter === "Hidden" ||
        (filter === "My recipes" && myRecipe(d)) ||
        (filter === "Ready now" && !miss(d).length) ||
        (filter === "One away" && miss(d).length === 1) ||
        filter === d.kind ||
        (filter === "Recent" && person.history.includes(d.id))),
  );
  if (filter === "Recent")
    matches.sort(
      (a, b) => person.history.indexOf(a.id) - person.history.indexOf(b.id),
    );
  const featured = drinks[0];
  const spotlight = drinks.find((x) => x.id === "drink-091");
  const fromMenu = drinks.filter((x) =>
    ["drink-006", "drink-014", "drink-022", "drink-025"].includes(x.id),
  );
  const similar = (drink: Drink) => drinks.filter((x) => related(drink, x));
  const score = (d: Drink) =>
    drinks
      .filter((x) => x.taste === d.taste)
      .reduce(
        (a, x) =>
          a +
          (person.ratings[x.id] || 3) -
          3 +
          Number(person.fav.includes(x.id)),
        0,
      );
  const picks = [
    ...ready,
    ...near,
    ...[drinks[1], drinks[3], drinks[2], drinks[4]].filter(Boolean),
    ...drinks,
  ]
    .filter((a, i, arr) => arr.indexOf(a) === i)
    .sort(
      (a, b) =>
        Math.min(2, miss(a).length) - Math.min(2, miss(b).length) ||
        score(b) - score(a),
    );
  const varied = picks.filter(
    (x, i) => picks.findIndex((y) => picture(y) === picture(x)) === i,
  );

  function fav(d: Drink) {
    let on = person.fav.includes(d.id);
    return (
      <button
        className={"heart " + (on ? "liked" : "")}
        aria-label={(on ? "Remove " : "Favourite ") + d.name}
        onClick={() => edit({ fav: toggle(person.fav, d.id) })}
      >
        <Heart size={18} fill={on ? "currentColor" : "none"} />
      </button>
    );
  }
  function grid(ds: Drink[]) {
    return ds.length ? (
      <div className="grid">
        {ds.map((d) => (
          <article key={d.id}>
            <button className="tile" onClick={() => show(d)}>
              <img alt="" src={photo(picture(d))} />
              <span className="copy">
                <small>
                  {edited(d) ? "Edited · " : ""}
                  {d.taste}
                </small>
                <strong>{d.name}</strong>
                <span className={miss(d).length ? "" : "green"}>
                  {miss(d).length
                    ? miss(d).length === 1
                      ? "Needs " + miss(d)[0]
                      : miss(d).length + " missing"
                    : "✓ Ready now"}
                </span>
              </span>
            </button>
            {fav(d)}
            {hidden.has(d.id) && (
              <button
                className="unhide"
                disabled={busy}
                onClick={() => toggleHidden(d)}
              >
                <Eye size={16} /> Show recipe
              </button>
            )}
          </article>
        ))}
      </div>
    ) : filter === "My recipes" && tab === 1 && !query && !taste ? (
      <section>
        <h3>Make a recipe your own</h3>
        Add a recipe, edit one on the menu or use Create my version to save a
        separate copy.
        <div>
          <button onClick={() => go(1)}>
            Explore drinks <ArrowRight size={16} />
          </button>
        </div>
      </section>
    ) : (
      <section>
        <h3>
          {tab === 3 && !person.fav.length
            ? "Tap a heart to save a drink."
            : "No matching recipes"}
        </h3>
        <button onClick={() => go(tab === 3 ? 1 : 2)}>
          {tab === 3 ? "Explore drinks" : "Update my bar"} <ArrowRight />
        </button>{" "}
        <button onClick={() => go(1)}>Show all drinks</button>
      </section>
    );
  }
  const field = (
    <label className="search">
      <Search size={18} />
      <input
        type="search"
        value={query}
        placeholder={
          tab === 2
            ? "Find a bottle or ingredient"
            : "Search drinks, spirits or flavours"
        }
        onChange={(e) => Q(e.target.value)}
      />
    </label>
  );
  function group(title: string, items: string[]) {
    const keys = items.filter((k) => search(k + " " + label(k)));
    return (
      !!keys.length && (
        <>
          <h3>{title}</h3>
          <div className="stock">
            {keys.map((k) => (
              <button
                key={k}
                aria-pressed={stock.includes(k)}
                onClick={() => stockItem(k)}
              >
                {stock.includes(k) ? <Check /> : <Plus />}
                <span>
                  {k}
                  <small>{label(k)}</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )
    );
  }

  return (
    <>
      <header>
        <div className="wrap top">
          <button className="brand" onClick={() => go(0)}>
            <img src="/fox.svg" alt="" />
            The Fox <i>&</i> Flask
          </button>
          <nav>
            {tabs.map((x, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={x}
                  className={tab === i ? "active" : ""}
                  onClick={() => go(i)}
                >
                  <Icon size={18} />
                  {x}
                  {i === 4 && list.length > 0 && <sup>{list.length}</sup>}
                </button>
              );
            })}
          </nav>
          <button
            className="profile"
            aria-label="Profile and settings"
            onClick={() => S(true)}
          >
            {person.name[0].toUpperCase()}
            <Settings size={16} />
          </button>
        </div>
      </header>
      <main className="wrap">
        {showProblem && (
          <div role="alert" className="notice">
            {problem} <button onClick={() => S(true)}>Account settings</button>
          </div>
        )}
        {member && (
          <button className="sync" aria-live="polite" onClick={() => S(true)}>
            <Cloud size={16} />
            {!member.sync
              ? "Session only · Export before leaving"
              : savingStock
                ? "Saving stock…"
                : dirty
                  ? "Unsaved changes · Save in Settings"
                  : message === "Stock saved."
                    ? "Stock saved · Shared bar"
                    : "Shared bar · Refresh or manage"}
          </button>
        )}
        {tab === 0 && !featured && (
          <section>
            <h2>All recipes are hidden</h2>
            <button onClick={() => go(1, "Hidden")}>
              <Eye size={18} /> View hidden recipes
            </button>
            <button disabled={busy} onClick={addRecipe}>
              <Plus size={18} /> Add recipe
            </button>
          </section>
        )}
        {tab === 0 && featured && (
          <>
            <div
              className="hero"
              style={
                featured.id === "drink-001"
                  ? undefined
                  : {
                      backgroundImage:
                        "linear-gradient(90deg,#100e0bf0,transparent 94%),url(" +
                        photo(picture(featured)) +
                        ")",
                    }
              }
            >
              <small>House feature</small>
              <h1>{featured.name}</h1>
              <p>
                {featured.id === "drink-001" && !edited(featured)
                  ? "Bourbon, aromatic bitters and a twist of orange."
                  : featured.items
                      .slice(0, 3)
                      .map((i) => i.name)
                      .join(" · ")}
              </p>
              <button className="gold" onClick={() => show(featured)}>
                View recipe <ArrowRight size={18} />
              </button>
            </div>
            <div className="strip">
              {[
                [2, stock.length, "In my bar"],
                [1, ready.length, "Ready now"],
                [1, near.length, "One away"],
              ].map(([i, v, k]) => (
                <button
                  key={k}
                  onClick={() => go(+i, i === 2 ? "All" : String(k))}
                >
                  <b>{v}</b>
                  {k}
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
            <div className="heading">
              <h2>Tonight’s picks</h2>
              <button onClick={() => go(1)}>
                View all {drinks.length} <ArrowRight size={15} />
              </button>
            </div>
            {grid(varied.slice(0, 4))}
            {pantrySuggestions.length > 0 && (
              <>
                <div className="heading">
                  <h2 id="pantry-heading">Fresh & pantry</h2>
                </div>
                <p>Tap an ingredient to add it to your bar.</p>
                <div
                  className="filters"
                  role="group"
                  aria-labelledby="pantry-heading"
                >
                  {pantrySuggestions.map((item) => (
                    <button
                      key={item}
                      aria-label={"Add " + item + " to My bar"}
                      onClick={() => stockItem(item)}
                    >
                      + {item}
                    </button>
                  ))}
                </div>
              </>
            )}
            {spotlight && (
              <button className="spotlight" onClick={() => show(spotlight)}>
                {spotlight.name} <ArrowRight size={16} />
              </button>
            )}
            <div className="heading">
              <h2>From the menu</h2>
              <button
                onClick={() =>
                  show(drinks[Math.floor(Math.random() * drinks.length)])
                }
              >
                <Shuffle size={17} /> Surprise me
              </button>
            </div>
            {grid(fromMenu.length ? fromMenu : drinks.slice(0, 4))}
          </>
        )}
        {(tab === 1 || tab === 3) && (
          <>
            <div className="library-heading">
              <div>
                <small>{tab === 1 ? "Recipe library" : person.name}</small>
                <h2>
                  {tabs[tab]} <em>{matches.length}</em>
                </h2>
              </div>
              {tab === 1 && (
                <button
                  className="gold add-recipe"
                  disabled={busy}
                  onClick={addRecipe}
                >
                  <Plus size={18} /> Add recipe
                </button>
              )}
            </div>
            {field}
            <div className="filters">
              {[
                "All",
                "Ready now",
                "One away",
                "My recipes",
                "Classic",
                "House",
                "Zero proof",
                "Recent",
                ...(tab === 1 && (hiddenDrinks.length || filter === "Hidden")
                  ? ["Hidden"]
                  : []),
              ].map((k) => (
                <button
                  key={k}
                  className={filter === k ? "selected" : ""}
                  aria-pressed={filter === k}
                  onClick={() => {
                    if (k === "Hidden" || filter === "Hidden") {
                      A("");
                      Q("");
                    }
                    notify("");
                    F(k);
                  }}
                >
                  {k}
                </button>
              ))}
              <select
                aria-label="Flavour"
                value={taste}
                onChange={(e) => A(e.target.value)}
              >
                <option value="">All flavours</option>
                {unique(candidates.map((d) => d.taste))
                  .sort()
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </select>
            </div>
            {filter === "Hidden" && (
              <p>
                Choose Show recipe to put a drink back on this profile’s menu.
              </p>
            )}
            {grid(matches)}
          </>
        )}
        {tab === 2 && (
          <>
            <small>
              {stock.length} stocked · {ready.length} ready to mix
            </small>
            <h2>My bar</h2>
            <p>
              Tap to add or remove. Water and ice are assumed. Garnishes are
              optional.
            </p>
            {member && (
              <p className="fine">
                {!member.sync
                  ? "Sync is off. Export your stock in Settings before reloading."
                  : changes.cabinet
                    ? "You have unsaved cabinet edits. Use Save changes in Settings to save them with your stock."
                    : "Stock changes save automatically to the shared bar."}
              </p>
            )}
            {field}
            {group("In stock", stock)}
            {group(
              "Bar essentials",
              starter.filter((k) => !stock.includes(k)),
            )}
            {group(
              "More ingredients",
              ingredients.filter(
                (k) => !starter.includes(k) && !stock.includes(k),
              ),
            )}
          </>
        )}
        {tab === 4 && (
          <>
            <small>For the next trip</small>
            <h2>
              Shopping <em>{list.length}</em>
            </h2>
            <p>Tap the checkmark to move a purchase into your bar.</p>
            {!list.length && (
              <section>
                Your list is empty. Add missing items from any recipe.
              </section>
            )}
            {list.map((k) => (
              <div className="line" key={k}>
                <button aria-label={"Stock " + k} onClick={() => stockItem(k)}>
                  <Check />
                  {k}
                </button>
                <button
                  aria-label={"Remove " + k}
                  onClick={() => update({ list: toggle(list, k) })}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
            <h3>One ingredient away</h3>
            {!near.length && <p>Update your bar to find more matches.</p>}
            {unique(near.map((x) => miss(x)[0])).map((k) => (
              <div key={k} className="line">
                <span>
                  {k}
                  <small>
                    {near
                      .filter((x) => miss(x)[0] === k)
                      .map((x) => x.name)
                      .join(", ")}
                  </small>
                </span>
                <button onClick={() => add([k])}>
                  {list.includes(k) ? "Listed" : "+ Add"}
                </button>
              </div>
            ))}
          </>
        )}
        <footer>
          <button onClick={() => S(true)}>
            <Settings size={16} /> {person.name} ·{" "}
            {member
              ? member.sync
                ? "Shared bar"
                : "Session only"
              : "Saved on this device"}
          </button>
          <span>Recipe references · IBA & house variations</span>
        </footer>
      </main>
      <dialog
        ref={modal}
        onCancel={close}
        onClick={(e) => {
          if (e.target === modal.current) close();
        }}
      >
        <div className="inside">
          <button className="close" aria-label="Close" onClick={close}>
            <X />
          </button>
          {scan && (
            <Scan
              all={all}
              shared={!!member?.sync}
              busy={busy}
              online={online}
              prompt={scan === "prompt" || !member}
              signedIn={!!session.token}
              login={
                session.login && !session.restoring ? startScan : undefined
              }
              message={problem}
              request={request}
              save={storeRecipe}
            />
          )}
          {editor && (
            <div className="body scan">
              <RecipeEditor
                action={editor}
                initial={recipeDraft(editor, all)}
                all={all}
                busy={busy}
                shared={!!member?.sync}
                save={storeRecipe}
                cancel={() => {
                  setEditor(undefined);
                  if (modal.current) modal.current.scrollTop = 0;
                }}
              />
            </div>
          )}
          {d && !editor && (
            <>
              <div
                className="banner"
                style={{
                  backgroundImage:
                    "linear-gradient(90deg,#171713 15%,#17171322),url(" +
                    photo(picture(d)) +
                    ")",
                }}
              >
                <small>
                  {recipeKind(d)} · {d.taste}
                </small>
                <h2>{d.name}</h2>
                {fav(d)}
              </div>
              <div className="body">
                <div className="recipe-actions">
                  <button disabled={busy} onClick={() => openEditor(d, "edit")}>
                    <Pencil size={16} /> Edit recipe
                  </button>
                  <button disabled={busy} onClick={() => openEditor(d, "copy")}>
                    <CopyPlus size={16} /> Create my version
                  </button>
                </div>
                <div className="line">
                  <button
                    onClick={() => N(Math.max(1, n - 1))}
                    aria-label="Fewer servings"
                  >
                    <Minus size={16} />
                  </button>
                  {n} serving{n > 1 ? "s" : ""}
                  <button
                    aria-label="More servings"
                    onClick={() => N(Math.min(12, n + 1))}
                  >
                    <Plus size={16} />
                  </button>
                  <button className="pill" onClick={() => O(!oz)}>
                    {oz ? "oz → ml" : "ml → oz"}
                  </button>
                </div>
                {d.items.map((i, j) => (
                  <button
                    key={j}
                    className={
                      "line ingredient " +
                      (checks.includes(String(j)) ? "done" : "")
                    }
                    onClick={() => C(toggle(checks, String(j)))}
                  >
                    <span>
                      {checks.includes(String(j)) ? "✓ " : "○ "}
                      {i.name}
                      {i.unit === "ml" &&
                      ["Orange", "Lemon", "Lime"].includes(i.name)
                        ? " juice"
                        : ""}
                      {miss(d).includes(i.name)
                        ? " · missing"
                        : i.name === "Triple sec" && stock.includes("Cointreau")
                          ? " (Cointreau)"
                          : ""}
                    </span>
                    <b>{amount(i, n, oz)}</b>
                  </button>
                ))}
                {miss(d).length ? (
                  <button className="gold" onClick={() => add(miss(d))}>
                    {miss(d).every((k) => list.includes(k))
                      ? "✓ On shopping list"
                      : "Add missing to shopping list"}
                  </button>
                ) : (
                  <p className="green">✓ Ready to make</p>
                )}
                <h3>Method</h3>
                <ol>
                  {directions(d).map((x, j) => (
                    <li key={j}>{x}</li>
                  ))}
                </ol>
                <p>Finish · {d.finish}</p>
                {d.source !== "imported" &&
                  d.source !== "house" &&
                  d.source !== "zero" && (
                    <a
                      href={
                        "https://iba-world.com/iba-cocktail/" + d.source + "/"
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      {d.kind === "Classic" && !edited(d)
                        ? "IBA reference"
                        : "Adapted from IBA"}{" "}
                      <ArrowUpRight size={15} />
                    </a>
                  )}
                {!!similar(d).length && (
                  <>
                    <h3>Other versions</h3>
                    {similar(d).map((x) => (
                      <button
                        key={x.name}
                        className="line ingredient"
                        onClick={() => show(x)}
                      >
                        {x.name}
                        <small>
                          {miss(x).length
                            ? miss(x).length + " missing"
                            : "Ready"}
                        </small>
                      </button>
                    ))}
                  </>
                )}
                <div className="recipe-options">
                  <button disabled={busy} onClick={() => toggleHidden(d)}>
                    {hidden.has(d.id) ? (
                      <>
                        <Eye size={16} /> Show recipe
                      </>
                    ) : (
                      <>
                        <EyeOff size={16} /> Hide recipe
                      </>
                    )}
                  </button>
                  {edited(d) && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            member?.sync
                              ? "Discard the household edits and restore the original recipe?"
                              : "Discard edits to this recipe and restore the original?",
                          ) &&
                          update(
                            {
                              overrides: bar.overrides?.filter(
                                (x) => x.id !== d.id,
                              ),
                            },
                            "Original restored",
                          )
                        )
                          show(d);
                      }}
                    >
                      <RotateCcw size={16} /> Restore original
                    </button>
                  )}
                  {d.source === "imported" && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            member?.sync
                              ? "Delete this recipe from the household cabinet?"
                              : "Delete this recipe from the device and both profiles?",
                          ) &&
                          update(deleteRecipe(bar, d.id), "Recipe deleted")
                        )
                          close();
                      }}
                    >
                      <Trash2 size={16} /> Delete recipe
                    </button>
                  )}
                </div>
                <h3>My notes · {person.name}</h3>
                <div className="stars">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <button
                      key={i}
                      aria-label={i + " stars"}
                      onClick={() =>
                        edit({ ratings: { ...person.ratings, [d.id]: i } })
                      }
                    >
                      <Star
                        fill={
                          person.ratings[d.id] >= i ? "currentColor" : "none"
                        }
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  placeholder="Next time, try…"
                  value={person.notes[d.id] || ""}
                  onChange={(e) =>
                    edit({
                      notes: { ...person.notes, [d.id]: e.target.value },
                    })
                  }
                />
                <button
                  className="gold"
                  onClick={() =>
                    edit(
                      { history: unique([d.id, ...person.history]) },
                      "Saved to Recent",
                    )
                  }
                >
                  I made this <Check size={16} />
                </button>
              </div>
            </>
          )}
          {settings && (
            <div className="body">
              <small>{member ? "Household" : "This device"}</small>
              <h2>Settings</h2>
              {session.logout ? (
                <>
                  <p>
                    {member
                      ? member.email
                      : "Signed in · Using this device’s cabinet"}
                  </p>
                  {member?.sync && (
                    <p>
                      Recipes, stock and shopping are shared. Favourites,
                      ratings, notes, recent drinks and the list of recipes you
                      hide are private.
                    </p>
                  )}
                  {member && !member.sync && (
                    <p>
                      Cabinet sync is off. Export JSON before reloading or
                      signing out. The site owner can enable shared storage by
                      setting <code>BAR_SYNC=yes</code> in Netlify and
                      redeploying.
                    </p>
                  )}
                  {(changes.cabinet || changes.personal) && (
                    <p>
                      Unsaved edits ·{" "}
                      {[
                        changes.cabinet && "Cabinet",
                        changes.personal && "Personal",
                      ]
                        .filter(Boolean)
                        .join(" and ")}
                    </p>
                  )}
                  <div className="filters">
                    {member?.sync && (
                      <button disabled={busy || !dirty} onClick={save}>
                        Save changes
                      </button>
                    )}
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          !dirty ||
                          confirm(
                            "Discard unsaved changes and load the latest copy?",
                          )
                        )
                          void refresh();
                      }}
                    >
                      {member ? "Refresh" : "Retry shared cabinet"}
                    </button>
                    <button
                      onClick={() => {
                        if (
                          !dirty ||
                          confirm("Discard unsaved changes and sign out?")
                        )
                          logout();
                      }}
                    >
                      Sign out
                    </button>
                  </div>
                </>
              ) : session.login ? (
                <>
                  <p>
                    Choose the Google account approved for your household. Your
                    device cabinet stays separate.
                  </p>
                  <GoogleSignIn
                    disabled={!online || session.restoring}
                    onClick={() => session.login?.(false)}
                  />
                </>
              ) : (
                <p>Device mode · Household access is not configured.</p>
              )}
              <p role="status">{problem}</p>
              {!member && (
                <div className="filters">
                  {bar.people.map((p, i) => (
                    <button
                      key={i}
                      className={i === index ? "selected" : ""}
                      onClick={() => switchTo(i)}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
              <label>
                Profile name
                <input
                  key={JSON.stringify([member?.id, index, person.name])}
                  defaultValue={person.name}
                  disabled={busy}
                  maxLength={25}
                  onBlur={(e) => {
                    const name = e.currentTarget.value.trim() || person.name;
                    e.currentTarget.value = name;
                    if (name !== person.name) edit({ name });
                  }}
                />
              </label>
              <h3>Cabinet backup</h3>
              <p>
                {member
                  ? "Includes the cabinet and only your personal records."
                  : "Includes both local profiles and this device’s cabinet."}
              </p>
              <div className="filters">
                <a
                  className="pill"
                  download="fox-bar.json"
                  href={
                    "data:application/json;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(backup))
                  }
                >
                  Export JSON
                </a>
                <label className="pill">
                  Restore JSON
                  <input
                    hidden
                    type="file"
                    accept=".json"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      if (file) void restore(file);
                    }}
                  />
                </label>
              </div>
              <p className="fine">
                {drinks.length} recipes · Checked 23 Dec 2026. Classics use IBA
                proportions with home measures and simplified techniques. Photos
                illustrate drink styles.
              </p>
            </div>
          )}
          {toast && <div className="toast">{toast}</div>}
        </div>
      </dialog>
      {toast && !settings && !detail && !scan && (
        <div className="toast">{toast}</div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <Identity>{(session) => <App session={session} />}</Identity>,
);
if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator &&
  location.protocol !== "file:"
)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
