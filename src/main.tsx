import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Camera,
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
import { Identity, type Session } from "./auth";
import { useCabinet } from "./cabinet";
import { Scan } from "./Scan";
import raw from "./drinks.json";
import { type Drink, missing, amount } from "./model";
import { directions } from "./methods";
import "./style.css";
const photo = (id: number) =>
  (window as any).photos?.[id] || "/" + id + ".webp";
const unique = (a: string[]) => [...new Set(a)];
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
    [detail, D] = state<Drink>(),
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
    message,
    update,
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
  const drinks: Drink[] = [...raw, ...bar.imports];
  const ingredients = unique(drinks.flatMap((d) => d.items.map((i) => i.name)))
    .filter((i) => i !== "Water")
    .sort();
  const problem = session.error || message;
  const showProblem =
    session.error || (session.token && !member && !busy && message);
  function addRecipe() {
    pickerRequested.current = true;
    if (member && online) void startScan();
    setScan("prompt");
  }
  useEffect(() => {
    if (detail || settings || scan) modal.current?.showModal();
    else modal.current?.close();
  }, [detail, settings, scan]);
  useEffect(() => {
    const id = setTimeout(() => notify(""), 2700);
    return () => clearTimeout(id);
  }, [toast]);
  function close() {
    pickerRequested.current = false;
    setScan(undefined);
    D(undefined);
    S(false);
  }
  function show(d: Drink) {
    D(d);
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
  function add(items: string[]) {
    update({ list: unique([...list, ...items]) }, "Shopping list updated");
  }
  function stockItem(k: string) {
    update({ stock: toggle(stock, k), list: list.filter((a) => a !== k) });
  }
  const miss = (d: Drink) => missing(d, stock);
  const ready = drinks.filter((d) => !miss(d).length),
    near = drinks.filter((d) => miss(d).length === 1);
  const search = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const matches = drinks.filter(
    (d) =>
      (tab !== 3 || person.fav.includes(d.id)) &&
      search(
        [
          d.name,
          d.taste,
          d.kind,
          ...d.items.map((i) => i.name + " " + label(i.name)),
        ].join(" "),
      ) &&
      (!taste || taste === d.taste) &&
      (filter === "All" ||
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
  const family = (d: Drink) => d.source.replace("rye-", "");
  const similar = (d: Drink) =>
    drinks.filter(
      (x) =>
        x !== d &&
        family(d) === family(x) &&
        !["house", "zero", "imported"].includes(d.source),
    );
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
    ...[drinks[1], drinks[3], drinks[2], drinks[4]],
    ...drinks,
  ]
    .filter((a, i, arr) => arr.indexOf(a) === i)
    .sort(
      (a, b) =>
        Math.min(2, miss(a).length) - Math.min(2, miss(b).length) ||
        score(b) - score(a),
    );
  const varied = picks.filter(
    (x, i) => picks.findIndex((y) => y.pic === x.pic) === i,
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
              <img alt="" src={photo(d.pic)} />
              <span className="copy">
                <small>{d.taste}</small>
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
          </article>
        ))}
      </div>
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
  const d = detail;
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
          <button className="sync" onClick={() => S(true)}>
            <Cloud size={16} />
            {!member.sync
              ? "Session only · Export before leaving"
              : dirty
                ? "Unsaved changes · Save in Settings"
                : "Shared bar · Refresh or manage"}
          </button>
        )}
        {tab === 0 && (
          <>
            <div className="hero">
              <small>House feature</small>
              <h1>Old Fashioned</h1>
              <p>Bourbon, aromatic bitters and a twist of orange.</p>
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
            <div className="heading">
              <h2>Fresh & pantry</h2>
            </div>
            <p>Tap what you have to update your matches.</p>
            <div className="filters">
              {[
                "Lime",
                "Lemon",
                "Mint",
                "Sugar",
                "Simple syrup",
                "Cranberry juice",
                "Grapefruit soda",
                "Salt",
              ].map((k) => (
                <button
                  key={k}
                  aria-pressed={stock.includes(k)}
                  className={stock.includes(k) ? "selected" : ""}
                  onClick={() => stockItem(k)}
                >
                  {stock.includes(k) ? "✓ " : "+ "}
                  {k}
                </button>
              ))}
            </div>
            <button onClick={() => show(drinks[90])}>
              Elderflower Cosmopolitan <ArrowRight size={16} />
            </button>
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
            {grid([drinks[5], drinks[13], drinks[21], drinks[24]])}
          </>
        )}
        {(tab === 1 || tab === 3) && (
          <>
            <small>{tab === 1 ? "Recipe library" : person.name}</small>
            <h2>
              {tabs[tab]} <em>{matches.length}</em>
            </h2>
            {tab === 1 && (
              <button
                className="gold add-recipe"
                disabled={busy}
                onClick={addRecipe}
              >
                <Camera size={18} /> Add recipe
              </button>
            )}
            {field}
            <div className="filters">
              {[
                "All",
                "Ready now",
                "One away",
                "Imported",
                "Classic",
                "House",
                "Zero proof",
                "Recent",
              ].map((k) => (
                <button
                  key={k}
                  className={filter === k ? "selected" : ""}
                  onClick={() => F(k)}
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
                {unique(drinks.map((d) => d.taste))
                  .sort()
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </select>
            </div>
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
              all={drinks}
              busy={busy}
              online={online}
              prompt={scan === "prompt" || !member}
              signedIn={!!session.token}
              login={
                session.login && !session.restoring ? startScan : undefined
              }
              message={problem}
              request={request}
              save={(recipe) => {
                if (!update({ imports: [...bar.imports, recipe] })) return;
                go(1, "Imported");
                show(recipe);
              }}
            />
          )}
          {d && (
            <>
              <div
                className="banner"
                style={{
                  backgroundImage:
                    "linear-gradient(90deg,#171713 15%,#17171322),url(" +
                    photo(d.pic) +
                    ")",
                }}
              >
                <small>
                  {d.kind} · {d.taste}
                </small>
                <h2>{d.name}</h2>
                {fav(d)}
              </div>
              <div className="body">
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
                {d.kind === "Imported" && (
                  <button
                    onClick={() => {
                      if (
                        !busy &&
                        confirm(
                          member?.sync
                            ? "Delete this recipe from the household cabinet?"
                            : "Delete this imported recipe?",
                        )
                      ) {
                        update({
                          imports: bar.imports.filter((x) => x.id !== d.id),
                          people: bar.people.map((p) => {
                            const ratings = { ...p.ratings },
                              notes = { ...p.notes };
                            delete ratings[d.id];
                            delete notes[d.id];
                            return {
                              ...p,
                              notes,
                              ratings,
                              fav: p.fav.filter((x) => x !== d.id),
                              history: p.history.filter((x) => x !== d.id),
                            };
                          }),
                        });
                        close();
                      }
                    }}
                  >
                    Delete imported recipe
                  </button>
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
                      {d.kind === "Classic"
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
                      ratings, notes and recent drinks are private.
                    </p>
                  )}
                  {member && !member.sync && (
                    <p>
                      Cabinet sync is off. Edits last until you leave or sign
                      out.
                    </p>
                  )}
                  {dirty && (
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
                    Use a one-time email code for household access. Your device
                    cabinet stays separate.
                  </p>
                  <button
                    className="gold"
                    disabled={!online || session.restoring}
                    onClick={() => session.login?.(false)}
                  >
                    Sign in with email
                  </button>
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
