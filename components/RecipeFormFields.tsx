"use client";

import SearchInput from "@/components/SearchInput";
import SelectButton from "@/components/SelectButton";
import { Cuisine, Difficulty, Ingredient, Section } from "@/types/database";

interface RecipeFormFieldsProps {
  recipeName: string;
  onRecipeNameChange: (value: string) => void;
  recipeSource: string;
  onRecipeSourceChange: (value: string) => void;
  sourceOptions: { id: number; name: string }[];
  recipeSourceUrl: string;
  onRecipeSourceUrlChange: (value: string) => void;
  sectionInput: string;
  onSectionInputChange: (value: string) => void;
  sections: Section[];
  onSectionSelect: (section: Section) => void;
  cuisineInput: string;
  onCuisineInputChange: (value: string) => void;
  cuisines: Cuisine[];
  onCuisineSelect: (cuisine: Cuisine) => void;
  selectedDifficulty: Difficulty | null;
  onDifficultySelect: (difficulty: Difficulty | null) => void;
  difficulties: Difficulty[];
  totalTime: number | "";
  onTotalTimeChange: (value: number | "") => void;
  ingredientQuery: string;
  onIngredientQueryChange: (value: string) => void;
  ingredientOptions: Ingredient[];
  onIngredientSelect: (ingredient: Ingredient) => void;
  selectedIngredients: string[];
  onIngredientRemove: (ingredient: string) => void;
}

export default function RecipeFormFields({
  recipeName,
  onRecipeNameChange,
  recipeSource,
  onRecipeSourceChange,
  sourceOptions,
  recipeSourceUrl,
  onRecipeSourceUrlChange,
  sectionInput,
  onSectionInputChange,
  sections,
  onSectionSelect,
  cuisineInput,
  onCuisineInputChange,
  cuisines,
  onCuisineSelect,
  selectedDifficulty,
  onDifficultySelect,
  difficulties,
  totalTime,
  onTotalTimeChange,
  ingredientQuery,
  onIngredientQueryChange,
  ingredientOptions,
  onIngredientSelect,
  selectedIngredients,
  onIngredientRemove,
}: RecipeFormFieldsProps) {
  return (
    <>
      <div>
        <p>Recipe Name</p>
        <input
          value={recipeName}
          onChange={(event) => onRecipeNameChange(event.target.value)}
          className="rounded-[10px] border border-(--dark-color) h-10 lg:h-12.5 px-3 w-full bg-transparent"
          placeholder="Enter recipe name"
          required
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <p>Source Name</p>
          <SearchInput
            query={recipeSource}
            onQueryChange={onRecipeSourceChange}
            options={sourceOptions}
            onSelect={(source) => onRecipeSourceChange(source.name)}
            placeholder="Cookbook, website, or person"
            addCurrentLabel="+ New"
            handleEnter={onRecipeSourceChange}
            handleSelectCurrent={onRecipeSourceChange}
          />
        </div>

        <div className="flex-1">
          <p>Source URL</p>
          <input
            type="url"
            value={recipeSourceUrl}
            onChange={(event) => onRecipeSourceUrlChange(event.target.value)}
            className="rounded-[10px] border border-(--dark-color) h-10 lg:h-12.5 px-3 w-full bg-transparent"
            placeholder="https://..."
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <p>Section</p>
          <SearchInput
            query={sectionInput}
            onQueryChange={onSectionInputChange}
            options={sections}
            onSelect={onSectionSelect}
            placeholder="Choose section"
            addCurrentLabel="+ New"
            handleEnter={onSectionInputChange}
            handleSelectCurrent={onSectionInputChange}
            required
          />
        </div>

        <div className="flex-1">
          <p>Cuisine</p>
          <SearchInput
            query={cuisineInput}
            onQueryChange={onCuisineInputChange}
            options={cuisines}
            onSelect={onCuisineSelect}
            placeholder="Choose Cuisine"
            addCurrentLabel="+ New"
            handleEnter={onCuisineInputChange}
            handleSelectCurrent={onCuisineInputChange}
            required
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <p>Difficulty</p>
          <SelectButton
            options={difficulties}
            value={selectedDifficulty}
            onSelect={(difficulty) => onDifficultySelect(difficulty)}
            onClear={() => onDifficultySelect(null)}
            placeholder="Select difficulty"
          />
        </div>

        <div className="flex flex-col flex-1">
          <p>Total Cooking Time (min)</p>
          <input
            type="number"
            min={0}
            required
            value={totalTime}
            onChange={(event) =>
              onTotalTimeChange(
                event.target.value === "" ? "" : Number(event.target.value),
              )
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
          onQueryChange={onIngredientQueryChange}
          options={ingredientOptions}
          onSelect={onIngredientSelect}
          placeholder="Search ingredients"
          addCurrentLabel="+ New"
          handleEnter={(value) => {
            const name = value.trim();
            if (name && !selectedIngredients.includes(name)) {
              onIngredientSelect({ id: -1, name, created_at: "" });
            }
          }}
          handleSelectCurrent={() => undefined}
          closeOnSelect={false}
        />

        {selectedIngredients.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {selectedIngredients.map((ingredient) => (
              <button
                type="button"
                key={ingredient}
                onClick={() => onIngredientRemove(ingredient)}
                className="px-3 py-1 rounded-full border text-sm"
              >
                {ingredient} ✕
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
