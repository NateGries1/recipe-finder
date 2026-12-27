"use client";
import { createClient } from "@/utils/supabase/client";
import { useEffect, useMemo, useState } from "react";
import {
  Recipe,
  Section,
  Cuisine,
  Difficulty,
  Ingredient,
  RecipeIngredient,
} from "@/types/database";
import { Search } from "@/components/Icons";
import SearchInput from "@/components/SearchInput";
import SelectButton from "@/components/SelectButton";
import LoginPopup from "@/components/LoginPopup";
import RecipeFormFields from "@/components/RecipeFormFields";

const supabase = createClient();

export default function Find() {
  const [query, setQuery] = useState<string>("");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);

  const [cuisines, setCuisines] = useState<Cuisine[]>([]);
  const [difficulties, setDifficulties] = useState<Difficulty[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);

  // Keep raw rows around; derive the lookup Map via useMemo
  const [recipeIngredientRows, setRecipeIngredientRows] = useState<
    RecipeIngredient[]
  >([]);

  const recipeIngredientMap = useMemo(() => {
    const map = new Map<number, Set<number>>();
    for (const row of recipeIngredientRows) {
      if (!map.has(row.recipe_id)) map.set(row.recipe_id, new Set());
      map.get(row.recipe_id)!.add(row.ingredient_id);
    }
    return map;
  }, [recipeIngredientRows]);

  const [selectedCuisine, setSelectedCuisine] = useState<Cuisine | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty | null>(null);
  const [ingredientQuery, setIngredientQuery] = useState<string>("");
  const [selectedIngredients, setSelectedIngredients] = useState<Ingredient[]>(
    [],
  );
  const [maxTime, setMaxTime] = useState<number | "">("");

  const [sections, setSections] = useState<Section[]>([]);
  const [loginOpen, setLoginOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const [editName, setEditName] = useState("");
  const [editSource, setEditSource] = useState("");
  const [editSourceUrl, setEditSourceUrl] = useState("");
  const [editSection, setEditSection] = useState<Section | null>(null);
  const [editCuisine, setEditCuisine] = useState<Cuisine | null>(null);
  const [editDifficulty, setEditDifficulty] = useState<Difficulty | null>(null);
  const [editTime, setEditTime] = useState<number | "">("");
  const [editIngredients, setEditIngredients] = useState<Ingredient[]>([]);
  const [editIngredientQuery, setEditIngredientQuery] = useState("");
  const [editError, setEditError] = useState("");
  const [editSuccess, setEditSuccess] = useState("");

  const handleSelect = async (option: Recipe) => {
    setSelected(option);
    setEditing(false);
    setEditError("");
    setEditSuccess("");

    setEditName(option.name);
    setEditSource(option.source ?? "");
    setEditSourceUrl(option.source_url ?? "");
    setEditTime(option.total_cooking_time ?? "");

    const section =
      sections.find((item) => item.id === option.section_id) ?? null;
    const cuisine =
      cuisines.find((item) => item.id === option.cuisine_id) ?? null;
    const difficulty =
      difficulties.find((item) => item.id === option.difficulty_id) ?? null;

    setSelectedSection(section);
    setEditSection(section);
    setEditCuisine(cuisine);
    setEditDifficulty(difficulty);

    const ids = recipeIngredientMap.get(option.id);
    setEditIngredients(
      ids ? ingredients.filter((ingredient) => ids.has(ingredient.id)) : [],
    );
  };

  useEffect(() => {
    async function fetchAll() {
      const [
        recipesRes,
        cuisinesRes,
        difficultiesRes,
        ingredientsRes,
        recipeIngredientRes,
        sectionsRes,
      ] = await Promise.all([
        supabase.from("recipes").select("*"),
        supabase.from("cuisines").select("*"),
        supabase.from("difficulty").select("*"),
        supabase.from("ingredients").select("*"),
        supabase.from("recipe_ingredient").select("*"),
        supabase.from("sections").select("*"),
      ]);

      if (recipesRes.error) console.error(recipesRes.error);
      if (cuisinesRes.error) console.error(cuisinesRes.error);
      if (difficultiesRes.error) console.error(difficultiesRes.error);
      if (ingredientsRes.error) console.error(ingredientsRes.error);
      if (recipeIngredientRes.error) console.error(recipeIngredientRes.error);
      if (sectionsRes.error) console.error(sectionsRes.error);

      setRecipes(recipesRes.data ?? []);
      setCuisines(cuisinesRes.data ?? []);
      setDifficulties(difficultiesRes.data ?? []);
      setIngredients(ingredientsRes.data ?? []);
      setRecipeIngredientRows(recipeIngredientRes.data ?? []);
      setSections(sectionsRes.data ?? []);
    }
    fetchAll();
  }, []);

  const recipeOptions = recipes.filter((r) =>
    r.name?.toLowerCase().includes(query.toLowerCase()),
  );

  const ingredientOptions = ingredients.filter(
    (ing) =>
      ing.name?.toLowerCase().includes(ingredientQuery.toLowerCase()) &&
      !selectedIngredients.some((sel) => sel.id === ing.id),
  );

  const addIngredient = (ing: Ingredient) => {
    setSelectedIngredients((prev) => [...prev, ing]);
    setIngredientQuery("");
  };

  const removeIngredient = (id: number) => {
    setSelectedIngredients((prev) => prev.filter((i) => i.id !== id));
  };

  const editIngredientOptions = ingredients.filter(
    (ingredient) =>
      ingredient.name
        .toLowerCase()
        .includes(editIngredientQuery.toLowerCase()) &&
      !editIngredients.some((item) => item.id === ingredient.id),
  );

  const addEditIngredient = (ingredient: Ingredient) => {
    setEditIngredients((previous) => [...previous, ingredient]);
    setEditIngredientQuery("");
  };

  const openEditor = async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setLoginOpen(true);
      return;
    }
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!selected) return;
    setEditError("");
    setEditSuccess("");

    const name = editName.trim();
    if (!name) return setEditError("Recipe name is required.");
    if (!editSection) return setEditError("Section is required.");
    if (!editCuisine) return setEditError("Cuisine is required.");
    if (!editDifficulty) return setEditError("Difficulty is required.");
    if (editTime === "") return setEditError("Total cooking time is required.");

    const response = await fetch("/api/recipes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selected.id,
        name,
        source: editSource.trim(),
        source_url: editSourceUrl.trim(),
        section: editSection.name,
        cuisine: editCuisine.name,
        difficulty: editDifficulty.name,
        total_cooking_time: editTime,
        ingredients: editIngredients.map((ingredient) => ingredient.name),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Recipe validation or update failed:", data);
      setEditError(data.error ?? "Could not save the recipe.");
      return;
    }

    const updated: Recipe = data.recipe;

    setSelected(updated);
    setSelectedSection(editSection);
    setRecipes((previous) =>
      previous.map((recipe) => (recipe.id === updated.id ? updated : recipe)),
    );
    setRecipeIngredientRows((previous) => [
      ...previous.filter((row) => row.recipe_id !== selected.id),
      ...editIngredients.map((ingredient) => ({
        created_at: "",
        recipe_id: selected.id,
        ingredient_id: ingredient.id,
      })),
    ]);
    setEditing(false);
    setEditSuccess("Recipe updated.");
  };

  const results = useMemo(() => {
    return recipes
      .filter((r) => {
        const matchesQuery = r.name
          ?.toLowerCase()
          .includes(query.toLowerCase());
        if (!matchesQuery) return false;

        if (selectedCuisine && r.cuisine_id !== selectedCuisine.id) {
          return false;
        }

        if (selectedDifficulty && r.difficulty_id !== selectedDifficulty.id) {
          return false;
        }

        if (selectedIngredients.length > 0) {
          const ingredientSet = recipeIngredientMap.get(r.id);
          const hasAll = selectedIngredients.every((ing) =>
            ingredientSet?.has(ing.id),
          );
          if (!hasAll) return false;
        }

        if (maxTime !== "" && r.total_cooking_time > (maxTime as number)) {
          return false;
        }

        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [
    recipes,
    query,
    selectedCuisine,
    selectedDifficulty,
    selectedIngredients,
    maxTime,
    recipeIngredientMap,
  ]);

  const sourceOptions = useMemo(() => {
    const names = Array.from(
      new Set(
        recipes
          .map((recipe) => recipe.source?.trim())
          .filter((source): source is string => Boolean(source)),
      ),
    );
    return names.map((name, index) => ({ id: index + 1, name }));
  }, [recipes]);

  return (
    <div className="flex flex-col items-center px-4 sm:px-8 lg:px-12 py-10 sm:py-16">
      {/* Top: name + tag selection */}
      <div className="flex flex-col rounded-2xl w-[clamp(350px,calc(350px+650*((100vw-393px)/1047)),1000px)] px-[clamp(24px,calc(24px+32*((100vw-393px)/1047)),56px)] light pl-8 py-7 sm:py-9 text-[16px] sm:text-xl gap-y-4">
        <div>
          <p>Recipe Name</p>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="rounded-[10px] border border-(--dark-color) font-regular h-10 lg:h-12.5 px-3 w-full bg-transparent"
            placeholder="Search recipe name"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex flex-col flex-1">
            <p>Cuisine</p>
            <SelectButton
              options={cuisines}
              value={selectedCuisine}
              onSelect={setSelectedCuisine}
              onClear={() => setSelectedCuisine(null)}
              placeholder="Any cuisine"
            />
          </div>

          <div className="flex flex-col flex-1">
            <p>Difficulty</p>
            <SelectButton
              options={difficulties}
              value={selectedDifficulty}
              onSelect={setSelectedDifficulty}
              onClear={() => setSelectedDifficulty(null)}
              placeholder="Any difficulty"
            />
          </div>

          <div className="flex flex-col flex-1">
            <p>Max Cooking Time (mins)</p>
            <input
              type="number"
              min={0}
              value={maxTime}
              onChange={(e) =>
                setMaxTime(e.target.value === "" ? "" : Number(e.target.value))
              }
              className="rounded-[10px] border border-(--dark-color) h-10 lg:h-12.5 px-3 w-full bg-transparent"
              placeholder="Any"
            />
          </div>
        </div>

        <div>
          <p>Ingredients</p>
          <SearchInput
            query={ingredientQuery}
            onQueryChange={setIngredientQuery}
            options={ingredientOptions}
            onSelect={addIngredient}
            placeholder="Search ingredients"
            closeOnSelect={false}
          />

          {selectedIngredients.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedIngredients.map((ing) => (
                <button
                  type="button"
                  key={ing.id}
                  onClick={() => removeIngredient(ing.id)}
                  className="px-3 py-1 rounded-full border border-(--dark-color) text-sm bg-(--dark-color) text-(--light-color)"
                >
                  {ing.name} ✕
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="mt-6 flex w-[clamp(350px,calc(350px+650*((100vw-393px)/1047)),1000px)] flex-col gap-4 lg:flex-row">
        {/* Recipe results */}
        <div
          className={`flex flex-col rounded-2xl light px-6 sm:px-8 py-7 sm:py-9 text-[16px] sm:text-xl gap-y-2 ${selected ? "lg:w-[35%]" : "w-full"}`}
        >
          <p className="font-light text-[14px] sm:text-lg opacity-60">
            {results.length} {results.length === 1 ? "result" : "results"}
          </p>
          <ul className="flex flex-col divide-y divide-(--dark-color)/20">
            {results.map((recipe) => (
              <li
                key={recipe.id}
                onClick={() => handleSelect(recipe)}
                className="py-2 cursor-pointer hover:opacity-70"
              >
                {recipe.name}
              </li>
            ))}
          </ul>
        </div>

        {/* Recipe details */}
        {selected && (
          <div className="flex min-w-0 h-full flex-col rounded-2xl lg:w-[65%] px-6 sm:px-8 py-7 sm:py-9 light text-[16px] sm:text-xl gap-y-5">
            {!editing ? (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm opacity-60">Recipe</p>
                    <h2 className="text-2xl sm:text-3xl">{selected.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={openEditor}
                    className="dark border-styles px-5 py-2"
                  >
                    Edit
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm opacity-60">Source</p>
                    <p>{selected.source ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Source URL</p>
                    {selected.source_url ? (
                      <a
                        className="underline break-all"
                        href={selected.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {selected.source_url}
                      </a>
                    ) : (
                      <p>—</p>
                    )}
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Section</p>
                    <p>{selectedSection?.name ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Page</p>
                    <p>{selected.page_number ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Cuisine</p>
                    <p>
                      {cuisines.find((item) => item.id === selected.cuisine_id)
                        ?.name ?? "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Difficulty</p>
                    <p>
                      {difficulties.find(
                        (item) => item.id === selected.difficulty_id,
                      )?.name ?? "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Total cooking time</p>
                    <p>
                      {selected.total_cooking_time
                        ? `${selected.total_cooking_time} min`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm opacity-60">Ingredients</p>
                    <p>
                      {editIngredients.map((item) => item.name).join(", ") ||
                        "—"}
                    </p>
                  </div>
                </div>
                {editSuccess && <p className="text-green-700">{editSuccess}</p>}
              </>
            ) : (
              <div className="flex flex-col gap-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl">Edit Recipe</h2>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="opacity-60"
                  >
                    Cancel
                  </button>
                </div>
                <RecipeFormFields
                  recipeName={editName}
                  onRecipeNameChange={setEditName}
                  recipeSource={editSource}
                  onRecipeSourceChange={setEditSource}
                  sourceOptions={sourceOptions}
                  recipeSourceUrl={editSourceUrl}
                  onRecipeSourceUrlChange={setEditSourceUrl}
                  sectionInput={editSection?.name ?? ""}
                  onSectionInputChange={(value) => {
                    setEditSection(
                      sections.find((section) => section.name === value) ??
                        null,
                    );
                  }}
                  sections={sections}
                  onSectionSelect={setEditSection}
                  cuisineInput={editCuisine?.name ?? ""}
                  onCuisineInputChange={(value) => {
                    setEditCuisine(
                      cuisines.find((cuisine) => cuisine.name === value) ??
                        null,
                    );
                  }}
                  cuisines={cuisines}
                  onCuisineSelect={setEditCuisine}
                  selectedDifficulty={editDifficulty}
                  onDifficultySelect={setEditDifficulty}
                  difficulties={difficulties}
                  totalTime={editTime}
                  onTotalTimeChange={setEditTime}
                  ingredientQuery={editIngredientQuery}
                  onIngredientQueryChange={setEditIngredientQuery}
                  ingredientOptions={editIngredientOptions}
                  onIngredientSelect={addEditIngredient}
                  selectedIngredients={editIngredients.map(
                    (ingredient) => ingredient.name,
                  )}
                  onIngredientRemove={(ingredientName) =>
                    setEditIngredients((previous) =>
                      previous.filter((item) => item.name !== ingredientName),
                    )
                  }
                />
                {editError && <p className="text-red-500">{editError}</p>}
                <button
                  type="button"
                  onClick={saveEdit}
                  className="dark border-styles px-8 py-2 self-start"
                >
                  Save Recipe
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <LoginPopup
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => setEditing(true)}
        title="Log in to edit"
      />
    </div>
  );
}
