import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";

export interface PdfOptimizationResult {
  buffer: Buffer;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  savedPercent: number;
  imagesOptimized: number;
  applied: boolean;
  skippedReason?: string;
}

export interface PdfOptimizeOptions {
  /** Max pixel dimension on longest edge for embedded photos (1400px ≈ 150-200 DPI print) */
  maxImageDimension?: number;
  /** MozJPEG quality for re-compressed embedded JPEGs (1-100) */
  jpegQuality?: number;
  /** MozJPEG quality when converting uncompressed/Flate RGB photos to JPEG (1-100) */
  flatePhotoQuality?: number;
}

function getFilterNames(dict: PDFRawStream["dict"]): string[] {
  const filter = dict.lookup(PDFName.of("Filter"));
  if (!filter) return [];
  if (filter instanceof PDFName) return [filter.asString()];
  if ("asArray" in filter && typeof filter.asArray === "function") {
    return filter
      .asArray()
      .map((item: unknown) => (item instanceof PDFName ? item.asString() : ""))
      .filter(Boolean);
  }
  return [];
}

function getColorSpaceName(dict: PDFRawStream["dict"]): string | null {
  const cs = dict.lookup(PDFName.of("ColorSpace"));
  if (cs instanceof PDFName) return cs.asString();
  return null;
}

function getNumericValue(dict: PDFRawStream["dict"], key: string): number | null {
  const val = dict.lookup(PDFName.of(key));
  if (val instanceof PDFNumber) return val.asNumber();
  return null;
}

/**
 * Professionally optimizes a PDF buffer in pure Node.js (Vercel serverless compatible):
 * - Re-compresses oversized embedded JPEG & Flate RGB/Gray photos via Sharp MozJPEG
 * - Preserves 100% of vector text, sewing/crochet lines, fonts, and transparent masks
 * - Saves with PDF 1.5 compressed object streams
 * - Validates output integrity and page count before ever adopting the result
 */
export async function optimizePdfBuffer(
  input: Buffer,
  options: PdfOptimizeOptions = {},
): Promise<PdfOptimizationResult> {
  const originalBytes = input.byteLength;
  const maxDim = options.maxImageDimension ?? 1400;
  const jpegQuality = options.jpegQuality ?? 78;
  const flatePhotoQuality = options.flatePhotoQuality ?? 80;

  // Quick magic-byte check
  if (originalBytes < 1024 || input.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return {
      buffer: input,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      imagesOptimized: 0,
      applied: false,
      skippedReason: "not_a_pdf_or_too_small",
    };
  }

  let pdfDoc: PDFDocument;
  try {
    pdfDoc = await PDFDocument.load(input, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch {
    return {
      buffer: input,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      imagesOptimized: 0,
      applied: false,
      skippedReason: "encrypted_or_unparseable",
    };
  }

  const originalPageCount = pdfDoc.getPageCount();
  const sharp = (await import("sharp")).default;
  let imagesOptimized = 0;

  const indirectObjects = pdfDoc.context.enumerateIndirectObjects();

  for (const [, obj] of indirectObjects) {
    if (!(obj instanceof PDFRawStream)) continue;

    const dict = obj.dict;
    const subtype = dict.lookup(PDFName.of("Subtype"));
    if (!(subtype instanceof PDFName) || subtype.asString() !== "/Image") continue;

    // Skip masks, soft-masked transparent graphics, and CMYK images to prevent artifacts
    if (
      dict.has(PDFName.of("ImageMask")) ||
      dict.has(PDFName.of("SMask")) ||
      dict.has(PDFName.of("Mask"))
    ) {
      continue;
    }

    const colorSpace = getColorSpaceName(dict);
    if (colorSpace === "/DeviceCMYK") continue;

    const filters = getFilterNames(dict);
    const rawContents = obj.contents;

    // Case 1: Embedded JPEG (/DCTDecode) > 16 KB
    if (filters.length === 1 && filters[0] === "/DCTDecode" && rawContents.byteLength > 16_384) {
      try {
        const meta = await sharp(rawContents).metadata();
        if (!meta.width || !meta.height) continue;

        const { data: reencoded, info } = await sharp(rawContents)
          .resize({
            width: maxDim,
            height: maxDim,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({
            quality: jpegQuality,
            mozjpeg: true,
            progressive: false, // Baseline JPEG is universally supported in all PDF readers
          })
          .toBuffer({ resolveWithObject: true });

        // Only replace if strictly smaller by at least 8%
        if (reencoded.byteLength < rawContents.byteLength * 0.92) {
          (obj as unknown as { contents: Uint8Array }).contents = new Uint8Array(reencoded);
          dict.set(PDFName.of("Width"), PDFNumber.of(info.width));
          dict.set(PDFName.of("Height"), PDFNumber.of(info.height));
          dict.set(PDFName.of("Length"), PDFNumber.of(reencoded.byteLength));
          imagesOptimized++;
        }
      } catch {
        // Skip malformed or unusual JPEG streams safely
      }
      continue;
    }

    // Case 2: Large Flate-compressed RGB or Grayscale photo (> 32 KB)
    if (
      filters.length === 1 &&
      filters[0] === "/FlateDecode" &&
      rawContents.byteLength > 32_768 &&
      (colorSpace === "/DeviceRGB" || colorSpace === "/DeviceGray")
    ) {
      const width = getNumericValue(dict, "Width");
      const height = getNumericValue(dict, "Height");
      const bpc = getNumericValue(dict, "BitsPerComponent");
      const channels = colorSpace === "/DeviceRGB" ? 3 : 1;

      if (!width || !height || bpc !== 8 || width < 200 || height < 200) continue;
      // Skip Flate streams with PNG predictors (DecodeParms) to avoid garbled pixel rows
      if (dict.has(PDFName.of("DecodeParms"))) continue;

      try {
        const inflated = inflateSync(rawContents);
        if (inflated.byteLength !== width * height * channels) continue;

        const { data: jpegData, info } = await sharp(inflated, {
          raw: { width, height, channels },
        })
          .resize({
            width: maxDim,
            height: maxDim,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({
            quality: flatePhotoQuality,
            mozjpeg: true,
            progressive: false,
          })
          .toBuffer({ resolveWithObject: true });

        if (jpegData.byteLength < rawContents.byteLength * 0.85) {
          (obj as unknown as { contents: Uint8Array }).contents = new Uint8Array(jpegData);
          dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
          dict.set(PDFName.of("Width"), PDFNumber.of(info.width));
          dict.set(PDFName.of("Height"), PDFNumber.of(info.height));
          dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
          dict.set(
            PDFName.of("ColorSpace"),
            PDFName.of(info.channels === 1 ? "DeviceGray" : "DeviceRGB"),
          );
          dict.set(PDFName.of("Length"), PDFNumber.of(jpegData.byteLength));
          dict.delete(PDFName.of("DecodeParms"));
          imagesOptimized++;
        }
      } catch {
        // Keep original Flate stream if conversion fails
      }
    }
  }

  let savedBytesOut: Uint8Array;
  try {
    savedBytesOut = await pdfDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 100,
    });
  } catch {
    return {
      buffer: input,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      imagesOptimized: 0,
      applied: false,
      skippedReason: "save_failed",
    };
  }

  const optimizedBuffer = Buffer.from(savedBytesOut);
  const optimizedBytes = optimizedBuffer.byteLength;
  const savedBytes = originalBytes - optimizedBytes;
  const savedPercent = originalBytes > 0 ? (savedBytes / originalBytes) * 100 : 0;

  // Only adopt if strictly smaller by at least 3%
  if (savedBytes <= 0 || savedPercent < 3) {
    return {
      buffer: input,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      imagesOptimized,
      applied: false,
      skippedReason: "already_optimal",
    };
  }

  // Verify output PDF integrity & identical page count
  try {
    const verified = await PDFDocument.load(optimizedBuffer, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
    if (verified.getPageCount() !== originalPageCount) {
      throw new Error("Page count mismatch");
    }
  } catch {
    return {
      buffer: input,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      imagesOptimized: 0,
      applied: false,
      skippedReason: "verification_failed",
    };
  }

  return {
    buffer: optimizedBuffer,
    originalBytes,
    optimizedBytes,
    savedBytes,
    savedPercent: Math.round(savedPercent * 10) / 10,
    imagesOptimized,
    applied: true,
  };
}
