import React, { useState } from "react";
import { X } from "lucide-react";
import { type Draft, type RecipeAction, recipe, units } from "./import";
import type { Drink } from "./model";

const blank = { q: null, name: "", unit: "" };
export function emptyDraft(): Draft {
  return {
    name: "",
    items: [blank],
    steps: [],
    finish: "",
    warnings: [],
    servings: 1,
  };
}

export function RecipeEditor({
  initial,
  action,
  all,
  busy,
  shared,
  save,
  cancel,
}: {
  initial: Draft;
  action?: RecipeAction;
  all: Drink[];
  busy: boolean;
  shared: boolean;
  save: (drink: Drink) => void;
  cancel?: () => void;
}) {
  const [draft, D] = useState(initial);
  const [error, E] = useState("");
  const known = [
    ...new Set(all.flatMap((d) => d.items.map((i) => i.name))),
  ].sort();
  const copying = action?.mode === "copy";
  function edit(i: number, p: Partial<Draft["items"][number]>) {
    D({
      ...draft,
      items: draft.items.map((a, j) => (j === i ? { ...a, ...p } : a)),
    });
  }

  return (
    <div className="recipe-editor" onChange={() => E("")}>
      {action && (
        <>
          <small>Recipe library</small>
          <h2>{copying ? "Create my version" : "Edit recipe"}</h2>
        </>
      )}
      <p>
        {action
          ? (copying
              ? "Save a separate recipe. The original stays unchanged. "
              : "You’re editing the recipe for one serving. ") +
            "For a larger batch, enter the full quantities and serving count."
          : "Check the full batch and original yield. Ingredient amounts scale to one serving. Quantities in the directions stay as written."}
      </p>
      {shared && (
        <p className="notice">
          This recipe is shared with your household when you save changes in
          Settings.
        </p>
      )}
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
        {action ? "Servings in this batch" : "Original servings"}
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
        Use US fluid ounces for oz. Select existing ingredient names for cabinet
        matching.
      </p>
      <label>
        Directions · one step per line
        <textarea
          rows={5}
          value={draft.steps.join("\n")}
          onChange={(e) => D({ ...draft, steps: e.target.value.split("\n") })}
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

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <div className="editor-actions">
        <button
          disabled={busy}
          className="gold"
          onClick={() => {
            try {
              save(recipe(draft, all, action));
            } catch (error) {
              E((error as Error).message);
            }
          }}
        >
          {!action
            ? "Save recipe"
            : copying
              ? "Save my version"
              : "Save changes"}
        </button>
        {cancel && <button onClick={cancel}>Cancel</button>}
      </div>
    </div>
  );
}
