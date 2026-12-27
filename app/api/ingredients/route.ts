import { NextRequest, NextResponse } from "next/server";
import { getIngredientTags } from "@/utils/ai";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const { recipeName, existingIngredients } = body;

    if (
      typeof recipeName !== "string" ||
      !recipeName.trim() ||
      !Array.isArray(existingIngredients)
    ) {
      console.error("Ingredient tag request rejected:", {
        recipeName,
        existingIngredients,
      });

      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }

    console.log("Generating ingredient tags for:", recipeName.trim());

    const result = await getIngredientTags(
      recipeName.trim(),
      existingIngredients,
    );

    if (result.autoAdd.length === 0 && result.consider.length === 0) {
      console.error("AI returned no ingredient tags for:", recipeName.trim());

      return NextResponse.json(
        { error: "AI returned no ingredient tags" },
        { status: 502 },
      );
    }

    return NextResponse.json(result);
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
