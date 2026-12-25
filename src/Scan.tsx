import React, { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { type Draft, recipe, units, parseDraft } from "./import";
import type { Drink } from "./model";
async function resize(f: File) {
  const img = new Image(),
    url = URL.createObjectURL(f);
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas"),
      s = Math.min(1, 1600 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}
const blank = { q: null, name: "", unit: "" };
export function Scan({
  all,
  save,
  busy,
  online,
  prompt,
  signedIn,
  message,
  login,
  request,
}: {
  all: Drink[];
  save: (x: Drink) => void;
  busy: boolean;
  online: boolean;
  prompt: boolean;
  signedIn: boolean;
  message: string;
  login?: () => void;
  request: (path: string, init: RequestInit) => Promise<Response>;
}) {
  const [photo, P] = useState(""),
    [draft, D] = useState<Draft>(),
    [error, E] = useState(""),
    [waiting, W] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const known = [
    ...new Set(all.flatMap((d) => d.items.map((i) => i.name))),
  ].sort();
  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    E("");
    P("");
    W(true);
    try {
      const resized = await resize(file);
      if (resized.length > 2900000)
        E("Image too large. Crop the recipe closer.");
      else P(resized);
    } catch {
      E("Could not open this photo. Try a screenshot or JPEG.");
    } finally {
      W(false);
    }
  }
  async function scan() {
    if (pending.current || !photo || !online || prompt) return;
    pending.current = new AbortController();
    W(true);
    E("");
    try {
      const r = await request("/.netlify/functions/scan", {
        signal: pending.current.signal,
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: photo,
      });
      if (r.status === 429 && !r.headers.get("Retry-After"))
        throw Error("Too many scans. Wait a minute before trying again.");
      const obj = await r.json().catch(() => ({
        error: "Photo import needs a full Netlify deployment.",
      }));
      if (!r.ok || obj.error)
        throw Error(obj.error || "Check sign-in and scan settings.");
      const x = parseDraft(obj);
      for (const i of x.items) {
        const k = i.name
          .toLowerCase()
          .replace(/^fresh(ly squeezed)? /, "")
          .replace(/ juice$/, "");
        const name = known.find((n) => n.toLowerCase() === k);
        if (name) i.name = name;
      }
      D(x);
    } catch (e) {
      E(e instanceof Error ? e.message : "Unable to scan.");
      pending.current = null;
    } finally {
      W(false);
    }
  }
  function edit(i: number, p: Partial<Draft["items"][number]>) {
    if (draft)
      D({
        ...draft,
        items: draft.items.map((a, j) => (j === i ? { ...a, ...p } : a)),
      });
  }
  return (
    <div className="body scan">
      <small>Recipe library</small>
      <h2>{draft ? "Review recipe" : "Add a recipe"}</h2>
      {!draft && (
        <>
          <p>
            Photograph one written recipe, including quantities and directions.
            A screenshot works too.
          </p>
          {!online ? (
            <p>Photo scans need a connection. You can still type a recipe.</p>
          ) : prompt ? (
            <>
              {busy ? (
                <p role="status">Checking household access…</p>
              ) : (
                <>
                  <p>
                    {message ||
                      (login
                        ? "Only approved household members can scan photos."
                        : "Photo sign-in is unavailable on this device.")}
                  </p>
                  {login && (
                    <button className="gold" onClick={login}>
                      {signedIn ? "Retry photo access" : "Sign in to scan"}
                    </button>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="filters">
              <label className="pill">
                <Camera size={18} /> Camera
                <input
                  hidden
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={waiting}
                  onChange={choose}
                />
              </label>
              <label className="pill">
                <ImagePlus size={18} /> Choose photo
                <input
                  hidden
                  type="file"
                  accept="image/*"
                  disabled={waiting}
                  onChange={choose}
                />
              </label>
            </div>
          )}
        </>
      )}
      {photo && <img alt="Recipe to check" src={photo} />}
      {waiting && (
        <p role="status">{photo ? "Scanning recipe…" : "Preparing photo…"}</p>
      )}
      {photo && !prompt && !draft && (
        <>
          <p>
            Scan sends this image to Tetrate Agent Router and its model
            provider. Crop out private details first. Usage charges may apply.
          </p>
          <button
            className="gold"
            disabled={waiting || !online || busy}
            onClick={scan}
          >
            Scan recipe
          </button>
        </>
      )}
      {!draft && (
        <div>
          <button
            style={{ marginTop: 20 }}
            disabled={waiting || busy}
            onClick={() => {
              E("");
              D({
                name: "",
                items: [blank],
                steps: [],
                finish: "",
                warnings: [],
                servings: 1,
              });
            }}
          >
            Enter manually
          </button>
        </div>
      )}
      {draft && (
        <>
          <p>
            Confirm every amount against the original. Enter the full batch
            below. Ingredient amounts scale to one serving. Quantities in the
            directions stay as written.
          </p>
          {draft.warnings.map((w, i) => (
            <p className="alert" key={i}>
              {w}
            </p>
          ))}
          <label>
            Recipe name
            <input
              maxLength={120}
              value={draft.name}
              onChange={(e) => D({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            Original servings
            <input
              type="number"
              min="1"
              max="100"
              value={draft.servings ?? ""}
              onChange={(e) =>
                D({ ...draft, servings: e.target.valueAsNumber || null })
              }
            />
          </label>
          <h3>Ingredients</h3>
          <datalist id="known">
            {known.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </datalist>
          {draft.items.map((a, i) => (
            <div key={i} className="row">
              <input
                aria-label={"Ingredient " + (i + 1)}
                list="known"
                maxLength={120}
                placeholder="Name"
                value={a.name}
                onChange={(e) => edit(i, { name: e.target.value })}
              />
              <input
                aria-label={"Amount " + (i + 1)}
                placeholder="Qty"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={a.q ?? ""}
                onChange={(e) => edit(i, { q: e.target.valueAsNumber || null })}
              />
              <select
                aria-label={"Unit " + (i + 1)}
                value={a.unit}
                onChange={(e) => edit(i, { unit: e.target.value })}
              >
                <option value="">Unit</option>
                {units.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                aria-label="Remove ingredient"
                onClick={() =>
                  D({ ...draft, items: draft.items.filter((_, j) => j !== i) })
                }
              >
                <X size={17} />
              </button>
            </div>
          ))}
          <button
            disabled={draft.items.length >= 30}
            onClick={() => D({ ...draft, items: [...draft.items, blank] })}
          >
            + Add ingredient
          </button>
          <p>
            Use US fluid ounces for oz. Select existing ingredient names for
            cabinet matching.
          </p>
          <label>
            Directions · one step per line
            <textarea
              rows={5}
              value={draft.steps.join("\n")}
              onChange={(e) =>
                D({ ...draft, steps: e.target.value.split("\n") })
              }
            />
          </label>
          <label>
            Garnish
            <input
              maxLength={250}
              value={draft.finish}
              onChange={(e) => D({ ...draft, finish: e.target.value })}
            />
          </label>
          <button
            disabled={busy}
            className="gold"
            onClick={() => {
              try {
                save(recipe(draft, all));
              } catch (e) {
                E((e as Error).message);
              }
            }}
          >
            Save recipe
          </button>
        </>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
