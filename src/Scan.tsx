import React, { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus } from "lucide-react";
import { GoogleSignIn } from "./auth";
import { type Draft, parseDraft } from "./import";
import { RecipeEditor, emptyDraft } from "./RecipeEditor";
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
export function Scan({
  all,
  save,
  busy,
  shared,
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
  shared: boolean;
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
  return (
    <div className="body scan">
      <small>Recipe library</small>
      <h2>{draft ? "Review recipe" : "Add a recipe"}</h2>
      {!draft && (
        <>
          <p>
            {online && !prompt
              ? "Photograph one written recipe with quantities and directions, or choose a screenshot."
              : "Add ingredients, quantities and directions to your collection."}
          </p>
          {!online ? (
            <p>Photo scans need a connection. You can still type a recipe.</p>
          ) : prompt ? (
            <>
              {busy ? (
                <p role="status">Checking household access…</p>
              ) : (
                <>
                  {(message || login) && (
                    <p>
                      {message ||
                        "Only approved household members can scan photos."}
                    </p>
                  )}
                  {login &&
                    (signedIn ? (
                      <button className="gold" onClick={login}>
                        Retry photo access
                      </button>
                    ) : (
                      <GoogleSignIn onClick={login} />
                    ))}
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
            className={(!login && prompt) || !online ? "gold" : "manual"}
            disabled={waiting || busy}
            onClick={() => {
              E("");
              D(emptyDraft());
            }}
          >
            Enter manually
          </button>
        </div>
      )}
      {draft && (
        <RecipeEditor
          initial={draft}
          all={all}
          save={save}
          busy={busy}
          shared={shared}
        />
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
