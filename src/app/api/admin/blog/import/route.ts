import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth-helpers";
import {
  formatPdfTextToMarkdown,
  parseMarkdownFileToDraft,
} from "@/modules/blog-studio/markdown-utils";

const MAX_IMPORT_BYTES = 4 * 1024 * 1024; // 4 MB

export async function POST(request: Request) {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Please select a PDF or Markdown file." }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_IMPORT_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 4 MB." },
      { status: 400 },
    );
  }

  const lowerName = file.name.toLowerCase();
  const isPdf = lowerName.endsWith(".pdf") || file.type === "application/pdf";
  const isMd =
    lowerName.endsWith(".md") ||
    lowerName.endsWith(".markdown") ||
    lowerName.endsWith(".txt") ||
    file.type.startsWith("text/");

  if (!isPdf && !isMd) {
    return NextResponse.json(
      { error: "Unsupported file format. Please upload a .pdf or .md file." },
      { status: 400 },
    );
  }

  try {
    if (isMd) {
      const rawText = await file.text();
      if (!rawText.trim()) {
        return NextResponse.json({ error: "The Markdown file is empty." }, { status: 400 });
      }
      const draft = parseMarkdownFileToDraft(rawText, file.name);
      return NextResponse.json(draft, { status: 200 });
    }

    // Parse PDF using serverless-safe unpdf
    const arrayBuffer = await file.arrayBuffer();
    const { extractText } = await import("unpdf");
    const extracted = await extractText(new Uint8Array(arrayBuffer), { mergePages: true });
    const text = Array.isArray(extracted.text)
      ? extracted.text.join("\n\n")
      : String(extracted.text ?? "");

    if (!text.trim()) {
      return NextResponse.json(
        {
          error:
            "Could not extract text from this PDF. If it is a scanned image PDF, please copy/paste text or import a text-based PDF/MD file.",
        },
        { status: 422 },
      );
    }

    const draft = formatPdfTextToMarkdown(text, file.name);
    return NextResponse.json(draft, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to import file." },
      { status: 500 },
    );
  }
}
