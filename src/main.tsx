import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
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
import { acceptInvite, getUser, login, logout } from "@netlify/identity";
import raw from "./drinks.json";
import {
  type Drink,
  type Bar,
  type Profile,
  seed,
  valid,
  missing,
  amount,
} from "./model";
import { directions } from "./methods";
import "./style.css";
const photo = (id: number) =>
  (window as any).photos?.[id] || "/" + id + ".webp";
const drinks: Drink[] = raw;
const unique = (a: string[]) => [...new Set(a)];
const ingredients = unique(drinks.flatMap((d) => d.items.map((i) => i.name)))
  .filter((i) => i !== "Water")
  .sort();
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
const tabs = ["Home", "Explore", "My bar", "Favourites", "Shopping"];
const icons = [House, Compass, Wine, Heart, ShoppingBag];
const toggle = (arr: string[], x: string) =>
  arr.includes(x) ? arr.filter((a) => a !== x) : [...arr, x];
const url = "/.netlify/functions/bar";
function load() {
  try {
    let data = JSON.parse(localStorage.fox);
    if (valid(data)) return data;
  } catch {}
  return seed;
}
function App() {
  const [invitation, setInvitation] = state(() =>
    new URLSearchParams(location.hash.slice(1)).get("invite_token"),
  );
  const [local, setLocal] = state<Bar>(load),
    [cloud, setCloud] = state<Bar | null>(null),
    [signedIn, setSignedIn] = state(false),
    [rev, setRev] = state(0),
    [dirty, setDirty] = state(false),
    [busy, setBusy] = state(false),
    [message, msg] = state(""),
    [profile, switchTo] = state(0);
  const [tab, T] = state(0),
    [query, Q] = state(""),
    [filter, F] = state("All"),
    [taste, A] = state(""),
    [detail, D] = state<Drink>(),
    [settings, S] = state(!!invitation),
    [n, N] = state(1),
    [oz, O] = state(false),
    [checks, C] = state<string[]>([]),
    [toast, notify] = state("");
  const modal = useRef<HTMLDialogElement>(null);
  const operationPending = useRef(false);
  const bar = cloud || local,
    { stock, list } = bar,
    person = bar.people[profile];
  async function runOperation(action: () => Promise<void>) {
    if (operationPending.current) {
      notify("Wait for the current operation to finish.");
      return;
    }
    operationPending.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      operationPending.current = false;
      setBusy(false);
    }
  }
  function replaceCabinet(next: Bar, success?: string) {
    if (cloud) {
      setCloud(next);
      setDirty(true);
    } else {
      setLocal(next);
      try {
        localStorage.fox = JSON.stringify(next);
      } catch {
        notify("Storage unavailable. Export a backup before closing.");
        return;
      }
    }
    if (success) notify(success);
  }
  function update(patch: Partial<Bar>, success?: string) {
    if (operationPending.current) {
      notify("Wait for the current operation to finish.");
      return;
    }
    replaceCabinet({ ...bar, ...patch }, success);
  }
  function edit(patch: Partial<Profile>, success?: string) {
    update(
      {
        people: bar.people.map((p, i) =>
          i === profile ? { ...p, ...patch } : p,
        ),
      },
      success,
    );
  }
  async function sync(save = false) {
    msg("");
    try {
      const r = await fetch(
        url,
        save
          ? {
              method: "PUT",
              body: JSON.stringify({ data: cloud, rev }),
              headers: { "Content-Type": "application/json" },
            }
          : { cache: "no-store" },
      );
      if (r.status === 409)
        throw Error(
          "Newer changes on another device. Export your edits before reloading the shared bar.",
        );
      if (!r.ok) throw Error("Check Identity, BAR_EMAILS and database setup.");
      const data = await r.json();
      if (!save) {
        if (data.data !== null && !valid(data.data))
          throw Error("Invalid shared data");
        setCloud(data.data ?? local);
        if (!cloud) switchTo(0);
      }
      setRev(data.rev);
      setDirty(!save && !data.data);
      msg(
        save
          ? "Shared changes saved."
          : data.data
            ? "Shared cabinet loaded."
            : "First visit. Save to share this device’s cabinet.",
      );
    } catch (e) {
      msg(String(e));
    }
  }
  async function signIn(values: FormData) {
    const password = String(values.get("password"));
    let email = String(values.get("email") || "");
    if (invitation) {
      try {
        const member = await acceptInvite(invitation, password);
        email = member.email ?? "";
        setInvitation(null);
        history.replaceState(null, "", location.pathname + location.search);
      } catch {
        msg("Could not accept the invitation. Check the link and try again.");
        return;
      }
    }
    try {
      if (!email) throw Error("Missing email");
      await login(email, password);
    } catch {
      msg(
        invitation
          ? "Invitation accepted. Sign in with your invited email and new password."
          : "Sign-in failed. Check your email and password.",
      );
      return;
    }
    setSignedIn(true);
    await sync();
  }
  async function signOut() {
    try {
      await logout();
      setSignedIn(false);
      setCloud(null);
      setDirty(false);
      msg("Signed out");
    } catch {
      msg("Could not sign out. Try again.");
    }
  }
  useEffect(() => {
    if (
      import.meta.env.VITE_LOCAL !== "yes" &&
      location.protocol === "https:" &&
      !invitation
    )
      void runOperation(async () => {
        const member = await getUser().catch(() => null);
        if (member) {
          setSignedIn(true);
          await sync();
        }
      });
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (detail || settings) modal.current?.showModal();
    else modal.current?.close();
  }, [detail, settings]);
  useEffect(() => {
    const id = setTimeout(() => notify(""), 2700);
    return () => clearTimeout(id);
  }, [toast]);
  function close() {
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
      (tab !== 3 || person.fav.includes(d.name)) &&
      search(
        [
          d.name,
          d.taste,
          d.kind,
          ...d.items.map((i) => i.name + " " + (names[i.name] || "")),
        ].join(" "),
      ) &&
      (!taste || taste === d.taste) &&
      (filter === "All" ||
        (filter === "Ready now" && !miss(d).length) ||
        (filter === "One away" && miss(d).length === 1) ||
        filter === d.kind ||
        (filter === "Recent" && person.history.includes(d.name))),
  );
  if (filter === "Recent")
    matches.sort(
      (a, b) => person.history.indexOf(a.name) - person.history.indexOf(b.name),
    );
  const featured = drinks[0];
  const family = (d: Drink) => d.source.replace("rye-", "");
  const similar = (d: Drink) =>
    drinks.filter(
      (x) =>
        x !== d &&
        family(d) === family(x) &&
        !["house", "zero"].includes(d.source),
    );
  const score = (d: Drink) =>
    drinks
      .filter((x) => x.taste === d.taste)
      .reduce(
        (a, x) =>
          a +
          (person.ratings[x.name] || 3) -
          3 +
          Number(person.fav.includes(x.name)),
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
    let on = person.fav.includes(d.name);
    return (
      <button
        className={"heart " + (on ? "liked" : "")}
        aria-label={(on ? "Remove " : "Favourite ") + d.name}
        onClick={() => edit({ fav: toggle(person.fav, d.name) })}
      >
        <Heart size={18} fill={on ? "currentColor" : "none"} />
      </button>
    );
  }
  function grid(ds: Drink[]) {
    return ds.length ? (
      <div className="grid">
        {ds.map((d) => (
          <article key={d.name}>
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
    const keys = items.filter((k) => search(k + " " + (names[k] || "")));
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
                  <small>{names[k]}</small>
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
        {cloud && (
          <button className="sync" onClick={() => S(true)}>
            <Cloud size={16} />
            {dirty
              ? "Unsaved changes · Save to shared bar"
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
            {field}
            <div className="filters">
              {[
                "All",
                "Ready now",
                "One away",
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
            {cloud ? "Shared bar" : "Saved on this device"}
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
                {d.items.map((i) => (
                  <button
                    key={i.name}
                    className={
                      "line ingredient " +
                      (checks.includes(i.name) ? "done" : "")
                    }
                    onClick={() => C(toggle(checks, i.name))}
                  >
                    <span>
                      {checks.includes(i.name) ? "✓ " : "○ "}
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
                  {directions(d).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ol>
                <p>Finish · {d.finish}</p>
                {d.source !== "house" && d.source !== "zero" && (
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
                        edit({ ratings: { ...person.ratings, [d.name]: i } })
                      }
                    >
                      <Star
                        fill={
                          person.ratings[d.name] >= i ? "currentColor" : "none"
                        }
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  placeholder="Next time, try…"
                  value={person.notes[d.name] || ""}
                  onChange={(e) =>
                    edit({
                      notes: { ...person.notes, [d.name]: e.target.value },
                    })
                  }
                />
                <button
                  className="gold"
                  onClick={() =>
                    edit(
                      { history: unique([d.name, ...person.history]) },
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
              <small>Household</small>
              <h2>Settings</h2>
              <div className="filters">
                {bar.people.map((p, i) => (
                  <button
                    key={i}
                    className={i === profile ? "selected" : ""}
                    onClick={() => switchTo(i)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <label>
                Profile name
                <input
                  key={`${cloud ? "shared" : "local"}-${profile}-${person.name}`}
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
              <p>Includes both profiles, ratings and notes.</p>
              <div className="filters">
                <a
                  className="pill"
                  download="fox-bar.json"
                  href={
                    "data:application/json;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(bar))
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
                      if (!file) return;
                      void runOperation(async () => {
                        try {
                          const backup = JSON.parse(await file.text());
                          if (!valid(backup)) throw Error();
                          if (
                            confirm(
                              "Replace this cabinet and both profiles with the backup?",
                            )
                          )
                            replaceCabinet(backup, "Backup restored");
                        } catch {
                          notify("Invalid backup");
                        }
                      });
                    }}
                  />
                </label>
              </div>
              <h3>Shared bar</h3>
              {signedIn ? (
                <>
                  <p>
                    {cloud
                      ? "Both members can see both profiles. Save before switching devices."
                      : "Signed in. You are using this device’s cabinet until the shared cabinet loads."}
                  </p>
                  <div className="filters">
                    {cloud && (
                      <button
                        disabled={busy || !dirty}
                        onClick={() => runOperation(() => sync(true))}
                      >
                        Save changes
                      </button>
                    )}
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (!dirty || confirm("Discard unsaved changes?"))
                          void runOperation(() => sync());
                      }}
                    >
                      {cloud ? "Refresh" : "Retry shared cabinet"}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (!dirty || confirm("Discard unsaved changes?"))
                          void runOperation(signOut);
                      }}
                    >
                      Sign out
                    </button>
                  </div>
                </>
              ) : location.protocol === "file:" ||
                import.meta.env.VITE_LOCAL === "yes" ? (
                <p>
                  This edition stores changes locally. Use the Netlify project
                  for household sharing.
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const values = new FormData(e.currentTarget);
                    void runOperation(() => signIn(values));
                  }}
                >
                  <p>
                    Local mode is active. Sign in only on your configured
                    household site.
                  </p>
                  {!invitation && (
                    <input
                      name="email"
                      type="email"
                      placeholder="Invited email"
                      required
                    />
                  )}
                  <input
                    type="password"
                    name="password"
                    placeholder={invitation ? "Choose a password" : "Password"}
                    required
                  />
                  <button className="gold" disabled={busy}>
                    {invitation ? "Accept invitation" : "Sign in"}
                  </button>
                </form>
              )}
              <p role="status">{message}</p>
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
      {toast && !settings && !detail && <div className="toast">{toast}</div>}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator &&
  location.protocol !== "file:"
)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
