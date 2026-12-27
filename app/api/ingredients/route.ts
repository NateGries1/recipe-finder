import { NextRequest, NextResponse } from "next/server";
import { getIngredientTags } from "@/utils/ai";

function stripHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function lookupRecipeSource(source: string): Promise<string | null> {
  if (!source) return null;

  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }

  try {
    let response: Response | null = null;

    for (let redirectCount = 0; redirectCount < 4; redirectCount++) {
      if (url.protocol !== "https:") return null;

      const hostname = url.hostname.toLowerCase();
      if (
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname.endsWith(".localhost") ||
        /^10\./.test(hostname) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
        /^192\.168\./.test(hostname) ||
        /^169\.254\./.test(hostname)
      ) {
        return null;
      }

      const candidate = await fetch(url.toString(), {
        redirect: "manual",
        headers: { "User-Agent": "RecipeFinder/1.0" },
        signal: AbortSignal.timeout(8000),
      });

      if (candidate.status >= 300 && candidate.status < 400) {
        const location = candidate.headers.get("location");
        if (!location) return null;
        url = new URL(location, url);
        continue;
      }

      response = candidate;
      break;
    }

    if (!response) return null;

    if (!response.ok) {
      console.warn("Source lookup failed:", response.status, url.toString());
      return null;
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("text/plain")
    ) {
      return null;
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 2_000_000) return null;

    const text = stripHtml(new TextDecoder("utf-8").decode(buffer));
    return text.slice(0, 20_000);
  } catch (error) {
    console.error("Source lookup error:", error);
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const {
      recipeName,
      recipeSource,
      sourceUrl,
      existingIngredients,
      existingSections,
      existingCuisines,
      existingDifficulties,
    } = body;

    if (
      typeof recipeName !== "string" ||
      !recipeName.trim() ||
      typeof recipeSource !== "string" ||
      typeof sourceUrl !== "string" ||
      !Array.isArray(existingIngredients) ||
      !existingIngredients.every((value) => typeof value === "string") ||
      !Array.isArray(existingSections) ||
      !existingSections.every((value) => typeof value === "string") ||
      !Array.isArray(existingCuisines) ||
      !existingCuisines.every((value) => typeof value === "string") ||
      !Array.isArray(existingDifficulties) ||
      !existingDifficulties.every((value) => typeof value === "string")
    ) {
      console.error("Ingredient tag request rejected:", {
        recipeName,
        recipeSource,
        sourceUrl,
        existingIngredients,
        existingSections,
        existingCuisines,
        existingDifficulties,
      });

      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }

    console.log("Generating ingredient tags for:", recipeName.trim());

    const sourceExcerpt = await lookupRecipeSource(sourceUrl.trim());

    if (sourceExcerpt) {
      console.log("Loaded recipe source text:", sourceExcerpt.slice(0, 500));
    } else if (/^https?:\/\//i.test(sourceUrl.trim())) {
      console.warn("Could not load recipe source URL:", sourceUrl.trim());
    }

    const result = await getIngredientTags(
      recipeName.trim(),
      recipeSource.trim(),
      sourceExcerpt,
      existingIngredients,
      existingSections,
      existingCuisines,
      existingDifficulties,
    );

    const normalizeChoice = (
      value: string | null,
      choices: string[],
    ): string | null => {
      if (!value) return null;

      const exact = choices.find(
        (choice) => choice.toLowerCase() === value.toLowerCase(),
      );
      if (exact) return exact;

      const key = (name: string) =>
        name
          .toLowerCase()
          .replace(/\b(dish|course|meal)\b/g, "")
          .replace(/[^a-z0-9]+/g, "")
          .trim();

      const valueKey = key(value);
      if (!valueKey) return null;

      return choices.find((choice) => key(choice) === valueKey) ?? null;
    };

    const normalizeIngredient = (value: string, choices: string[]): string => {
      const clean = value.trim().toLowerCase().replace(/[-_]/g, " ");

      const exact = choices.find(
        (choice) => choice.trim().toLowerCase() === clean,
      );
      if (exact) return exact;

      const key = (name: string) =>
        name
          .toLowerCase()
          .replace(
            /\b(all[- ]?purpose|plain|self[- ]?raising|self[- ]?rising)\b/g,
            "",
          )
          .replace(/[^a-z0-9]+/g, "")
          .trim();

      const valueKey = key(clean);
      if (valueKey) {
        const equivalent = choices.find((choice) => key(choice) === valueKey);
        if (equivalent) return equivalent;
      }

      return value.trim();
    };

    const normalizedResult = {
      ...result,
      section: normalizeChoice(result.section, existingSections),
      cuisine: normalizeChoice(result.cuisine, existingCuisines),
      difficulty: normalizeChoice(result.difficulty, existingDifficulties),
      autoAdd: Array.from(
        new Set(
          result.autoAdd.map((name) =>
            normalizeIngredient(name, existingIngredients),
          ),
        ),
      ),
      consider: Array.from(
        new Set(
          result.consider.map((name) =>
            normalizeIngredient(name, existingIngredients),
          ),
        ),
      ),
    };

    if (
      normalizedResult.section === null &&
      normalizedResult.cuisine === null &&
      normalizedResult.difficulty === null &&
      normalizedResult.totalCookingTime === null &&
      normalizedResult.autoAdd.length === 0 &&
      normalizedResult.consider.length === 0
    ) {
      console.warn(
        "AI returned no recipe metadata or ingredient tags for:",
        recipeName.trim(),
      );
    }

    return NextResponse.json(normalizedResult);
  } catch (error) {
    console.error("Ingredient tag API error:", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      error,
    });

    return NextResponse.json(
      {
        error: "Failed to generate ingredient tags",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
