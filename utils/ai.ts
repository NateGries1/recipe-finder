import { GoogleGenAI } from "@google/genai";
import { AIMessage } from "@/types/aiMessage";
import { retryAsync } from "./retry";
import { z } from "zod";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const RecipeMetadataSchema = z.object({
  section: z.string().nullable(),
  cuisine: z.string().nullable(),
  difficulty: z.string().nullable(),
  totalCookingTime: z.number().int().nonnegative().nullable(),
  autoAdd: z.array(z.string()).max(15),
  consider: z.array(z.string()).max(15),
});
type RecipeMetadata = z.infer<typeof RecipeMetadataSchema>;

function parseJsonResponse(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    if (start === -1) throw new Error("AI response does not contain JSON");

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let index = start; index < cleaned.length; index++) {
      const char = cleaned[index];

      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }

      if (char === '"') inString = true;
      else if (char === "{") depth++;
      else if (char === "}") {
        depth--;
        if (depth === 0) return JSON.parse(cleaned.slice(start, index + 1));
      }
    }

    throw new Error("AI response contains incomplete JSON");
  }
}

export async function getIngredientTags(
  recipeName: string,
  recipeSource: string,
  sourceExcerpt: string | null,
  existingIngredients: string[],
  existingSections: string[],
  existingCuisines: string[],
  existingDifficulties: string[],
  MAX_RETRIES = 3,
): Promise<RecipeMetadata> {
  const searchQuery = [recipeName, recipeSource].filter(Boolean).join(" ");

  const prompt = JSON.stringify({
    recipeName,
    recipeSource,
    searchQuery,
    sourceExcerpt,
    existingIngredients,
    existingSections,
    existingCuisines,
    existingDifficulties,
  });

  const aiResponse = await retryAsync<string>({
    retries: MAX_RETRIES,
    fn: async () => {
      const instructions = `Return ONLY valid JSON. Do not wrap the response in markdown or include explanations.

You are helping categorize ingredients for a recipe database.

Given:
- A recipe name.
- An optional recipe source or source URL.
- Fetched recipe source text, if the source was a usable HTTPS URL.
- Existing ingredient names.
- Existing section names.
- Existing cuisine names.
- Existing difficulty names.

Infer the recipe metadata and categorize its ingredients.

Evidence priority:
1. Search for the exact searchQuery value when source text is unavailable or doesn't clearly contain the requested recipe.
2. Prefer search results that match both the exact recipe name and source. Use only details for the requested recipe.
3. If source text is present, extract the matching recipe's ingredient list and cooking time from that text. Do not invent values that are absent.
4. A source URL or source name alone does not prove an exact cooking time or ingredient list.
5. If web search does not find a clearly matching recipe, use only high-confidence general knowledge or return null/empty arrays.

Rules:
1. Copy section, cuisine, and difficulty character-for-character from the supplied existing lists. Never paraphrase or create a new name.
2. Copy ingredient names character-for-character from existingIngredients whenever they are the same ingredient. In particular, use the existing database name "all purpose flour" when the source says flour or all-purpose flour. Section, cuisine, and difficulty must be null or exact existing list values.
3. totalCookingTime must be the total preparation plus cooking time shown in the source. If the source gives only separate times or no time, return null.
4. Prefer ingredient names from the provided ingredient list whenever an equivalent exists.
5. Do not invent a new ingredient if an existing ingredient is an obvious match, unless they are not the same.
6. Categorize ingredients based on how likely they are to appear in a typical recipe with this name.
- "autoAdd": Ingredients that are highly likely to appear in most recipes with this name. These do not need to be defining ingredients, only common.
- "consider": Ingredients that are commonly used but have lower confidence, vary by recipe, or are optional.
7. If a relevant ingredient is missing from the provided list of existing ingredients, still place it into one of the two categories.
8. Do not include duplicate ingredients.
9. Do not include ingredient quantities.
10. Do not include cooking equipment.
11. Do not include preparation methods.
12. Use singular or plural ingredient names based on what's popular for most recipes.
13. All relevant ingredients should be in either the "autoAdd" or "consider" categories, not both and not none.
14. Keep ingredient names concise and consistent.

Return exactly this JSON schema:

{
  "section": "appetizer",
  "cuisine": "italian",
  "difficulty": "easy",
  "totalCookingTime": 30,
  "autoAdd": [
    "ingredient"
  ],
  "consider": [
    "ingredient"
  ]
}`;
      return await askAI(prompt, instructions);
    },
    validate: (text) => {
      try {
        const parsed = parseJsonResponse(text);
        return RecipeMetadataSchema.safeParse(parsed).success;
      } catch {
        return false;
      }
    },
    onRetry: (error: unknown, attempt: number) => {
      console.warn(
        `getIngredientTags retry #${attempt + 1} of ${MAX_RETRIES} failed:`,
        error instanceof Error ? error.message : error,
        error,
      );
    },
  });

  if (aiResponse) {
    try {
      const ingredients = RecipeMetadataSchema.parse(
        parseJsonResponse(aiResponse),
      );
      console.log("Generated ingredient tags:", ingredients);
      return ingredients;
    } catch (error) {
      console.error("Failed to parse validated AI ingredient tags:", error);
      throw error;
    }
  } else {
    console.error(
      `AI ingredient tagging failed after ${MAX_RETRIES} attempts for recipe: ${recipeName}`,
    );
    return {
      section: null,
      cuisine: null,
      difficulty: null,
      totalCookingTime: null,
      autoAdd: [],
      consider: [],
    };
  }
}

export const askAI = async (
  prompt: string,
  instructions?: string,
  history: AIMessage[] = [],
): Promise<string> => {
  try {
    console.log("Asking AI:", prompt);
    console.log("with history:", history);
    const chat = await ai.chats.create({
      model: "gemini-2.5-flash-lite",
      config: {
        systemInstruction: instructions,
        tools: [{ googleSearch: {} }],
      },
      history: history,
    });
    console.log("Created chat");

    // Send the user message
    const response = await chat.sendMessage({ message: prompt });
    console.log("Text:", response.text);

    if (!response.text) {
      throw new Error("Gemini returned an empty response");
    }

    return response.text;
  } catch (error) {
    console.error("Gemini AI request failed:", {
      prompt,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      error,
    });
    throw error;
  }
};
