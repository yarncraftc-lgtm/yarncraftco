import { marked } from "marked";

export function slugifyTitle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function estimateReadingStats(content: string): {
  words: number;
  minutes: number;
} {
  const plain = content
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\[[^\]]+\]\]/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/[#*_`>~|-]/g, " ")
    .trim();
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return { words, minutes };
}

/**
 * Ensures any legacy Markdown or imported PDF/MD text is cleanly converted to
 * visual HTML for the Tiptap WYSIWYG editor while preserving [[product:...]]
 * and [[affiliate:...]] shortcodes.
 */
export function ensureHtmlForEditor(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Already rich HTML produced by Tiptap
  if (/^<(p|h[1-6]|div|ul|ol|table|blockquote|figure|hr)\b/i.test(trimmed)) {
    return trimmed;
  }
  const rendered = marked.parse(trimmed, { gfm: true, breaks: false, async: false });
  return typeof rendered === "string" ? rendered : trimmed;
}

export type ContentBlock =
  | { type: "markdown"; value: string }
  | { type: "product"; slug: string }
  | {
      type: "affiliate";
      title: string;
      url: string;
      buttonLabel: string;
      note?: string;
    };

/**
 * Splits a blog article into pure Markdown segments and structured shortcodes:
 * - [[product:product-slug]]
 * - [[affiliate:Title|https://...|Shop Now|Optional note]]
 */
export function parseStudioContentBlocks(content: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const regex = /\[\[(product|affiliate):([^\]]+)\]\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const mdChunk = content.slice(lastIndex, match.index).trim();
      if (mdChunk) {
        blocks.push({ type: "markdown", value: mdChunk });
      }
    }

    const kind = match[1];
    const payload = match[2].trim();

    if (kind === "product" && payload) {
      blocks.push({ type: "product", slug: payload });
    } else if (kind === "affiliate" && payload) {
      const parts = payload.split("|").map((p) => p.trim());
      const title = parts[0] || "Recommended Supply";
      const rawUrl = parts[1] || "";
      const buttonLabel = parts[2] || "Check Price";
      const note = parts[3] || undefined;
      if (rawUrl) {
        const safeUrl =
          rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
            ? rawUrl
            : `https://${rawUrl}`;
        blocks.push({
          type: "affiliate",
          title,
          url: safeUrl,
          buttonLabel,
          note,
        });
      }
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < content.length) {
    const tail = content.slice(lastIndex).trim();
    if (tail) {
      blocks.push({ type: "markdown", value: tail });
    }
  }

  return blocks;
}

/**
 * Parses a Markdown file with optional YAML frontmatter into an editable blog draft.
 */
export function parseMarkdownFileToDraft(rawMarkdown: string, fileName: string) {
  let body = rawMarkdown.replace(/\r\n/g, "\n").trim();
  const meta: Record<string, string> = {};

  if (body.startsWith("---\n")) {
    const endIdx = body.indexOf("\n---", 4);
    if (endIdx !== -1) {
      const fmBlock = body.slice(4, endIdx);
      body = body.slice(endIdx + 4).trim();
      for (const line of fmBlock.split("\n")) {
        const sep = line.indexOf(":");
        if (sep === -1) continue;
        const key = line.slice(0, sep).trim().toLowerCase();
        const val = line
          .slice(sep + 1)
          .trim()
          .replace(/^["']|["']$/g, "");
        if (key && val) meta[key] = val;
      }
    }
  }

  let title = meta.title || "";
  if (!title) {
    const h1Match = body.match(/^#\s+(.+)$/m);
    if (h1Match) {
      title = h1Match[1].trim();
      body = body.replace(/^#\s+.+\n?/, "").trim();
    } else {
      title = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
    }
  }

  const plainFirstPara = body
    .split(/\n{2,}/)
    .map((p) => p.replace(/[#*_`>[\]()!]/g, "").trim())
    .find((p) => p.length > 25);

  const excerpt = meta.excerpt || meta.description || (plainFirstPara ?? "").slice(0, 220);

  return {
    title: title || "Imported Article",
    slug: slugifyTitle(meta.slug || title || "imported-article"),
    excerpt,
    content: body,
    seoTitle: meta.seotitle || meta.seo_title || title || undefined,
    seoDescription: meta.seodescription || meta.seo_description || excerpt.slice(0, 160) || undefined,
    sourceType: "markdown" as const,
    fileName,
  };
}

/**
 * Converts extracted PDF plain text into clean structured Markdown headings and paragraphs.
 */
export function formatPdfTextToMarkdown(rawText: string, fileName: string) {
  const cleanedLines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim());

  const paragraphs: string[] = [];
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length > 0) {
      paragraphs.push(buffer.join(" "));
      buffer = [];
    }
  };

  for (const line of cleanedLines) {
    if (!line) {
      flush();
      continue;
    }
    // Treat short standalone Title-Case or ALL-CAPS lines as section headings
    const looksLikeHeading =
      line.length >= 4 &&
      line.length <= 72 &&
      !/[.!?]$/.test(line) &&
      (line === line.toUpperCase() || /^(Step\s+\d+|Materials|Supplies|Abbreviations|Notes|Instructions|Introduction|Summary)/i.test(line));

    if (looksLikeHeading) {
      flush();
      paragraphs.push(`## ${line}`);
    } else if (/^([-•*]|\d+[.)])\s+/.test(line)) {
      flush();
      paragraphs.push(line.replace(/^[•*]\s+/, "- "));
    } else {
      buffer.push(line);
    }
  }
  flush();

  const fallbackTitle = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  let title = fallbackTitle || "Imported PDF Guide";

  if (paragraphs.length > 0 && paragraphs[0].length <= 95 && !paragraphs[0].startsWith("- ")) {
    title = paragraphs[0].replace(/^##\s+/, "").trim();
    paragraphs.shift();
  }

  const content = paragraphs.join("\n\n").trim() || rawText.trim();
  const excerpt =
    paragraphs
      .find((p) => !p.startsWith("## ") && p.length > 30)
      ?.replace(/[#*_`]/g, "")
      .slice(0, 220) ?? "";

  return {
    title,
    slug: slugifyTitle(title),
    excerpt,
    content,
    seoTitle: title.slice(0, 60),
    seoDescription: excerpt.slice(0, 160) || undefined,
    sourceType: "pdf" as const,
    fileName,
  };
}
