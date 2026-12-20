"use client";

import { useEffect, useImperativeHandle, forwardRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import LinkExtension from "@tiptap/extension-link";
import ImageExtension from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Columns3,
  ExternalLink,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Rows3,
  ShoppingBag,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";

export interface TiptapRichEditorHandle {
  insertHtml: (html: string) => void;
  insertImage: (src: string, alt: string) => void;
  insertLink: (text: string, href: string, sponsored?: boolean) => void;
  setContent: (html: string) => void;
}

interface TiptapRichEditorProps {
  value: string;
  onChange: (html: string) => void;
  onOpenLinkDialog: () => void;
  onOpenAffiliateDialog: () => void;
  onOpenProductPicker: () => void;
  onOpenImageDialog: () => void;
}

export const TiptapRichEditor = forwardRef<TiptapRichEditorHandle, TiptapRichEditorProps>(
  function TiptapRichEditor(
    {
      value,
      onChange,
      onOpenLinkDialog,
      onOpenAffiliateDialog,
      onOpenProductPicker,
      onOpenImageDialog,
    },
    ref,
  ) {
    const editor = useEditor({
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          link: false,
          underline: false,
        }),
        Underline,
        TextAlign.configure({
          types: ["heading", "paragraph"],
        }),
        LinkExtension.configure({
          openOnClick: false,
          HTMLAttributes: {
            class: "text-[#D44D7A] underline font-medium",
          },
        }),
        ImageExtension.configure({
          HTMLAttributes: {
            class: "rounded-lg border border-[#E5E7EB] max-w-full h-auto my-4",
          },
        }),
        Table.configure({
          resizable: true,
        }),
        TableRow,
        TableHeader,
        TableCell,
        Placeholder.configure({
          placeholder:
            "Start writing your article visually — use the toolbar above for headings, tables, alignment, affiliate links, store products, and SEO images...",
        }),
      ],
      content: value,
      editorProps: {
        attributes: {
          class:
            "blog-studio-prose min-h-[420px] px-4 py-5 sm:px-7 sm:py-6 focus:outline-none text-[#111827]",
        },
      },
      onUpdate: ({ editor: ed }) => {
        onChange(ed.getHTML());
      },
    });

    // Only sync externally when the caller passes an explicit reset/import signal via setContent()
    useEffect(() => {
      if (!editor) return;
      if (value === "" && !editor.isEmpty) {
        editor.commands.setContent("", { emitUpdate: false });
      }
    }, [editor, value]);

    useImperativeHandle(
      ref,
      () => ({
        insertHtml: (html: string) => {
          editor?.chain().focus().insertContent(html).run();
        },
        insertImage: (src: string, alt: string) => {
          editor?.chain().focus().setImage({ src, alt, title: alt }).run();
        },
        insertLink: (text: string, href: string, sponsored = false) => {
          if (!editor) return;
          const rel = sponsored ? "sponsored noopener noreferrer" : "noopener noreferrer";
          const titleAttr = sponsored ? ` title="sponsored"` : "";
          const escapedText = text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          const escapedHref = href.replace(/"/g, "&quot;");
          editor
            .chain()
            .focus()
            .insertContent(
              `<a href="${escapedHref}" target="_blank" rel="${rel}"${titleAttr}>${escapedText}</a> `,
            )
            .run();
        },
        setContent: (html: string) => {
          editor?.commands.setContent(html, { emitUpdate: true });
        },
      }),
      [editor],
    );

    if (!editor) {
      return (
        <div className="min-h-[460px] bg-white p-6 text-sm text-[#6B7280]">
          Loading editor...
        </div>
      );
    }

    const inTable = editor.isActive("table");

    const btnClass = (active: boolean) =>
      `inline-flex h-8 w-8 items-center justify-center rounded-md text-xs transition-colors ${
        active
          ? "bg-[#111827] text-white"
          : "text-[#374151] hover:bg-[#EAEAEA] hover:text-[#111827]"
      }`;

    return (
      <div className="flex flex-col bg-white">
        {/* Scoped WYSIWYG Typography & Table Styles */}
        <style>{`
          .blog-studio-prose h1 { font-family: var(--font-fraunces), Georgia, serif; font-size: 2rem; font-weight: 600; line-height: 1.25; margin: 1.25rem 0 0.75rem; color: #111827; }
          .blog-studio-prose h2 { font-family: var(--font-fraunces), Georgia, serif; font-size: 1.5rem; font-weight: 600; line-height: 1.3; margin: 1.25rem 0 0.6rem; color: #111827; }
          .blog-studio-prose h3 { font-family: var(--font-fraunces), Georgia, serif; font-size: 1.2rem; font-weight: 600; line-height: 1.35; margin: 1rem 0 0.5rem; color: #111827; }
          .blog-studio-prose p { font-size: 0.975rem; line-height: 1.75; margin: 0.65rem 0; color: #1F2937; }
          .blog-studio-prose ul { list-style-type: disc; padding-left: 1.5rem; margin: 0.75rem 0; }
          .blog-studio-prose ol { list-style-type: decimal; padding-left: 1.5rem; margin: 0.75rem 0; }
          .blog-studio-prose li { margin: 0.25rem 0; }
          .blog-studio-prose blockquote { border-left: 3px solid #111827; padding-left: 1rem; margin: 1rem 0; color: #4B5563; font-style: italic; }
          .blog-studio-prose hr { border: 0; border-top: 1px solid #E5E7EB; margin: 1.5rem 0; }
          .blog-studio-prose table { border-collapse: collapse; width: 100%; margin: 1.25rem 0; table-layout: auto; overflow: hidden; border: 1px solid #D1D5DB; }
          .blog-studio-prose th, .blog-studio-prose td { border: 1px solid #D1D5DB; padding: 0.6rem 0.75rem; vertical-align: top; min-width: 80px; text-align: left; }
          .blog-studio-prose th { background-color: #F9FAFB; font-weight: 600; color: #111827; }
          .blog-studio-prose .selectedCell { background-color: #FEF3C7; }
          .blog-studio-prose p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: #9CA3AF; float: left; height: 0; pointer-events: none; }
        `}</style>

        {/* Primary Formatting Toolbar */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2">
          {/* Undo / Redo */}
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            title="Undo"
            className={`${btnClass(false)} disabled:opacity-40`}
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            title="Redo"
            className={`${btnClass(false)} disabled:opacity-40`}
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-[#D1D5DB]" />

          {/* Visual Headings & Paragraph */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setParagraph().run()}
            title="Normal Paragraph"
            className={btnClass(editor.isActive("paragraph"))}
          >
            <Pilcrow className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            title="Heading 1"
            className={btnClass(editor.isActive("heading", { level: 1 }))}
          >
            <Heading1 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Heading 2"
            className={btnClass(editor.isActive("heading", { level: 2 }))}
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            title="Heading 3"
            className={btnClass(editor.isActive("heading", { level: 3 }))}
          >
            <Heading3 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-[#D1D5DB]" />

          {/* Text Marks */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold"
            className={btnClass(editor.isActive("bold"))}
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic"
            className={btnClass(editor.isActive("italic"))}
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Underline"
            className={btnClass(editor.isActive("underline"))}
          >
            <UnderlineIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Strikethrough"
            className={btnClass(editor.isActive("strike"))}
          >
            <Strikethrough className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-[#D1D5DB]" />

          {/* Text Alignment */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign("left").run()}
            title="Align Left"
            className={btnClass(editor.isActive({ textAlign: "left" }))}
          >
            <AlignLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign("center").run()}
            title="Align Center"
            className={btnClass(editor.isActive({ textAlign: "center" }))}
          >
            <AlignCenter className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign("right").run()}
            title="Align Right"
            className={btnClass(editor.isActive({ textAlign: "right" }))}
          >
            <AlignRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign("justify").run()}
            title="Justify"
            className={btnClass(editor.isActive({ textAlign: "justify" }))}
          >
            <AlignJustify className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-[#D1D5DB]" />

          {/* Lists, Quote, Divider, Table */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet List"
            className={btnClass(editor.isActive("bulletList"))}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Numbered List"
            className={btnClass(editor.isActive("orderedList"))}
          >
            <ListOrdered className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            title="Blockquote"
            className={btnClass(editor.isActive("blockquote"))}
          >
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            title="Divider"
            className={btnClass(false)}
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            title="Insert Table"
            className={btnClass(inTable)}
          >
            <TableIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Rich Embeds Bar (Links, Affiliate, Store Product, SEO Image) */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E5E7EB] bg-white px-3 py-2">
          <button
            type="button"
            onClick={onOpenLinkDialog}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Link</span>
          </button>

          <button
            type="button"
            onClick={onOpenAffiliateDialog}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Affiliate</span>
          </button>

          <button
            type="button"
            onClick={onOpenProductPicker}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Store Product</span>
          </button>

          <button
            type="button"
            onClick={onOpenImageDialog}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Image + Alt</span>
          </button>

          {/* Contextual Table Controls when cursor is inside a table */}
          {inTable && (
            <div className="ml-auto flex flex-wrap items-center gap-1 border-l border-[#E5E7EB] pl-2">
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
              >
                <Rows3 className="h-3 w-3" />
                <span>+Row</span>
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteRow().run()}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
              >
                <span>-Row</span>
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
              >
                <Columns3 className="h-3 w-3" />
                <span>+Col</span>
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
              >
                <span>-Col</span>
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete Table</span>
              </button>
            </div>
          )}
        </div>

        {/* Visual WYSIWYG Canvas */}
        <div className="overflow-x-auto">
          <EditorContent editor={editor} />
        </div>
      </div>
    );
  },
);
