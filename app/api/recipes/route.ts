import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function integer(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in before adding a recipe." },
        { status: 401 },
      );
    }

    const body = await request.json();
    const name = text(body.name);
    const source = text(body.source);
    const sourceUrl = text(body.source_url);
    const sectionName = text(body.section);
    const cuisineName = text(body.cuisine);
    const difficultyName = text(body.difficulty);
    const totalTime = integer(body.total_cooking_time);
    const ingredientNames = Array.isArray(body.ingredients)
      ? Array.from(new Set(body.ingredients.map(text).filter(Boolean)))
      : [];

    if (!name)
      return NextResponse.json(
        { error: "Recipe name is required." },
        { status: 400 },
      );
    if (!sectionName)
      return NextResponse.json(
        { error: "Section is required." },
        { status: 400 },
      );
    if (!cuisineName)
      return NextResponse.json(
        { error: "Cuisine is required." },
        { status: 400 },
      );
    if (!difficultyName)
      return NextResponse.json(
        { error: "Difficulty is required." },
        { status: 400 },
      );
    if (totalTime === null)
      return NextResponse.json(
        {
          error: "Total cooking time is required and must be zero or greater.",
        },
        { status: 400 },
      );
    if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) {
      return NextResponse.json(
        { error: "Source URL must start with https://." },
        { status: 400 },
      );
    }

    const [{ data: sections }, { data: cuisines }, { data: difficulties }] =
      await Promise.all([
        supabase
          .from("sections")
          .select("*")
          .eq("name", sectionName)
          .maybeSingle(),
        supabase
          .from("cuisines")
          .select("*")
          .eq("name", cuisineName)
          .maybeSingle(),
        supabase
          .from("difficulty")
          .select("*")
          .eq("name", difficultyName)
          .maybeSingle(),
      ]);

    let section = sections;
    if (!section) {
      const created = await supabase
        .from("sections")
        .insert({ name: sectionName, num_pages: 0 })
        .select()
        .single();
      if (created.error)
        return NextResponse.json(
          { error: "Could not create the section." },
          { status: 500 },
        );
      section = created.data;
    }

    let cuisine = cuisines;
    if (!cuisine) {
      const created = await supabase
        .from("cuisines")
        .insert({ name: cuisineName })
        .select()
        .single();
      if (created.error)
        return NextResponse.json(
          { error: "Could not create the cuisine." },
          { status: 500 },
        );
      cuisine = created.data;
    }

    let difficulty = difficulties;
    if (!difficulty) {
      const created = await supabase
        .from("difficulty")
        .insert({ name: difficultyName })
        .select()
        .single();
      if (created.error)
        return NextResponse.json(
          { error: "Could not create the difficulty." },
          { status: 500 },
        );
      difficulty = created.data;
    }

    const pageNumber = section.num_pages + 1;

    const validIngredients: number[] = [];
    for (const ingredientName of ingredientNames) {
      const result = await supabase
        .from("ingredients")
        .upsert({ name: ingredientName }, { onConflict: "name" })
        .select("id")
        .single();
      if (result.error)
        return NextResponse.json(
          { error: `Could not save ingredient: ${ingredientName}` },
          { status: 500 },
        );
      validIngredients.push(result.data.id);
    }

    const recipeInsert = await supabase
      .from("recipes")
      .insert({
        name,
        source: source || null,
        source_url: sourceUrl || null,
        section_id: section.id,
        cuisine_id: cuisine.id,
        difficulty_id: difficulty.id,
        page_number: pageNumber,
        total_cooking_time: totalTime,
      })
      .select()
      .single();

    if (recipeInsert.error)
      return NextResponse.json(
        { error: "Could not add the recipe." },
        { status: 500 },
      );

    const sectionUpdate = await supabase
      .from("sections")
      .update({ num_pages: pageNumber })
      .eq("id", section.id);
    if (sectionUpdate.error) {
      await supabase.from("recipes").delete().eq("id", recipeInsert.data.id);
      return NextResponse.json(
        { error: "Could not update the section page count." },
        { status: 500 },
      );
    }

    if (validIngredients.length > 0) {
      const links = await supabase
        .from("recipe_ingredient")
        .insert(
          validIngredients.map((ingredientId) => ({
            recipe_id: recipeInsert.data.id,
            ingredient_id: ingredientId,
          })),
        );
      if (links.error) {
        await supabase.from("recipes").delete().eq("id", recipeInsert.data.id);
        await supabase
          .from("sections")
          .update({ num_pages: section.num_pages })
          .eq("id", section.id);
        return NextResponse.json(
          { error: "Could not link the recipe ingredients." },
          { status: 500 },
        );
      }
    }

    return NextResponse.json(
      { recipe: recipeInsert.data, pageNumber, section: section.name },
      { status: 201 },
    );
  } catch (error) {
    console.error("Recipe POST error:", error);
    return NextResponse.json(
      { error: "Invalid recipe request." },
      { status: 400 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user)
      return NextResponse.json(
        { error: "Please log in before editing a recipe." },
        { status: 401 },
      );

    const body = await request.json();
    const id = integer(body.id);
    const name = text(body.name);
    const source = text(body.source);
    const sourceUrl = text(body.source_url);
    const sectionName = text(body.section);
    const cuisineName = text(body.cuisine);
    const difficultyName = text(body.difficulty);
    const totalTime = integer(body.total_cooking_time);
    const ingredientNames = Array.isArray(body.ingredients)
      ? Array.from(new Set(body.ingredients.map(text).filter(Boolean)))
      : [];

    if (id === null)
      return NextResponse.json(
        { error: "A valid recipe id is required." },
        { status: 400 },
      );
    if (!name)
      return NextResponse.json(
        { error: "Recipe name is required." },
        { status: 400 },
      );
    if (!sectionName)
      return NextResponse.json(
        { error: "Section is required." },
        { status: 400 },
      );
    if (!cuisineName)
      return NextResponse.json(
        { error: "Cuisine is required." },
        { status: 400 },
      );
    if (!difficultyName)
      return NextResponse.json(
        { error: "Difficulty is required." },
        { status: 400 },
      );
    if (totalTime === null)
      return NextResponse.json(
        {
          error: "Total cooking time is required and must be zero or greater.",
        },
        { status: 400 },
      );
    if (sourceUrl && !/^https:\/\//i.test(sourceUrl))
      return NextResponse.json(
        { error: "Source URL must start with https://." },
        { status: 400 },
      );

    const existingRecipe = await supabase
      .from("recipes")
      .select("*")
      .eq("id", id)
      .single();
    if (existingRecipe.error)
      return NextResponse.json({ error: "Recipe not found." }, { status: 404 });

    const [{ data: section }, { data: cuisine }, { data: difficulty }] =
      await Promise.all([
        supabase
          .from("sections")
          .select("*")
          .eq("name", sectionName)
          .maybeSingle(),
        supabase
          .from("cuisines")
          .select("*")
          .eq("name", cuisineName)
          .maybeSingle(),
        supabase
          .from("difficulty")
          .select("*")
          .eq("name", difficultyName)
          .maybeSingle(),
      ]);

    if (!section)
      return NextResponse.json(
        { error: "Section could not be found." },
        { status: 400 },
      );
    if (!cuisine)
      return NextResponse.json(
        { error: "Cuisine could not be found." },
        { status: 400 },
      );
    if (!difficulty)
      return NextResponse.json(
        { error: "Difficulty could not be found." },
        { status: 400 },
      );

    const oldSectionId = existingRecipe.data.section_id;
    const pageNumber =
      oldSectionId === section.id
        ? existingRecipe.data.page_number
        : section.num_pages + 1;

    const update = await supabase
      .from("recipes")
      .update({
        name,
        source: source || null,
        source_url: sourceUrl || null,
        section_id: section.id,
        cuisine_id: cuisine.id,
        difficulty_id: difficulty.id,
        page_number: pageNumber,
        total_cooking_time: totalTime,
      })
      .eq("id", id)
      .select()
      .single();

    if (update.error)
      return NextResponse.json(
        { error: "Could not update the recipe." },
        { status: 500 },
      );

    await supabase.from("recipe_ingredient").delete().eq("recipe_id", id);
    for (const ingredientName of ingredientNames) {
      const ingredient = await supabase
        .from("ingredients")
        .upsert({ name: ingredientName }, { onConflict: "name" })
        .select("id")
        .single();
      if (ingredient.error)
        return NextResponse.json(
          { error: `Could not save ingredient: ${ingredientName}` },
          { status: 500 },
        );
      await supabase
        .from("recipe_ingredient")
        .insert({ recipe_id: id, ingredient_id: ingredient.data.id });
    }

    if (oldSectionId !== section.id) {
      if (oldSectionId) {
        const oldSection = await supabase
          .from("sections")
          .select("num_pages")
          .eq("id", oldSectionId)
          .single();
        if (!oldSection.error) {
          await supabase
            .from("sections")
            .update({ num_pages: Math.max(0, oldSection.data.num_pages - 1) })
            .eq("id", oldSectionId);
        }
      }
      await supabase
        .from("sections")
        .update({ num_pages: pageNumber })
        .eq("id", section.id);
    }

    return NextResponse.json({ recipe: update.data });
  } catch (error) {
    console.error("Recipe PATCH error:", error);
    return NextResponse.json(
      { error: "Invalid recipe update request." },
      { status: 400 },
    );
  }
}
