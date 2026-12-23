/**
 * Strict file upload validation and honest document text extraction.
 * Does NOT fabricate extracted content if a binary format is encrypted,
 * scanned-image-only, or unsupported.
 */
import zlib from "zlib";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_EXTENSIONS = new Set([".txt", ".md", ".csv", ".json", ".pdf", ".docx"]);

export type SupportedDocumentType = "txt" | "pdf" | "docx" | "catalogue" | "manual";

export interface ValidationResult {
  valid: boolean;
  ext: string;
  sourceType: "txt" | "pdf" | "docx";
  error?: string;
}

export function validateUploadFile(fileName: string, sizeBytes: number): ValidationResult {
  const cleanName = fileName.trim().toLowerCase();
  const dotIdx = cleanName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? cleanName.slice(dotIdx) : "";

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      ext,
      sourceType: "txt",
      error: `Unsupported file type "${ext || "unknown"}". Allowed: TXT, MD, CSV, JSON, PDF, DOCX.`,
    };
  }
  if (sizeBytes <= 0) {
    return { valid: false, ext, sourceType: "txt", error: "Uploaded file is empty." };
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      ext,
      sourceType: "txt",
      error: `File exceeds the ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB upload limit.`,
    };
  }

  const sourceType = ext === ".pdf" ? "pdf" : ext === ".docx" ? "docx" : "txt";
  return { valid: true, ext, sourceType };
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Extracts word/document.xml from a DOCX (ZIP archive) using Node built-ins (no external deps).
 */
function extractDocxTextFromZip(buffer: Buffer): string {
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break; // Local file header signature

    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd > buffer.length) break;

    const entryName = buffer.subarray(nameStart, nameEnd).toString("utf8");
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (compressedSize > 0 && dataEnd > buffer.length) break;

    if (entryName === "word/document.xml" && compressedSize > 0) {
      const slice = buffer.subarray(dataStart, dataEnd);
      const xmlBuf = compression === 8 ? zlib.inflateRawSync(slice) : slice;
      const xml = xmlBuf.toString("utf8");
      const text = decodeXmlEntities(
        xml
          .replace(/<\/w:p>/g, "\n")
          .replace(/<w:tab\/>/g, " ")
          .replace(/<[^>]+>/g, "")
      )
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      return text;
    }

    offset = compressedSize > 0 ? dataEnd : nameEnd + extraLen;
  }
  return "";
}

/**
 * Extracts readable literal text strings from simple/uncompressed PDF text streams.
 * Honestly fails if the PDF is encrypted, compressed beyond FlateDecode, or scanned images.
 */
function extractPdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  if (!raw.startsWith("%PDF-")) {
    throw new Error("Invalid PDF header. File does not appear to be a valid PDF.");
  }
  if (/\/Encrypt\b/.test(raw)) {
    throw new Error("This PDF is password-protected or encrypted and cannot be extracted automatically.");
  }

  const collected: string[] = [];

  // 1. Decompress FlateDecode streams when possible
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  const candidateStreams: string[] = [raw];

  while ((match = streamRegex.exec(raw)) !== null) {
    const chunkBuf = Buffer.from(match[1], "latin1");
    try {
      const inflated = zlib.inflateSync(chunkBuf).toString("latin1");
      candidateStreams.push(inflated);
    } catch {
      // Non-flate or binary stream (e.g., images/fonts); skip safely
    }
  }

  for (const stream of candidateStreams) {
    const btBlocks = stream.match(/BT[\s\S]*?ET/g);
    if (!btBlocks) continue;
    for (const block of btBlocks) {
      // Extract (...) Tj and [(...)] TJ literal strings
      const strMatches = block.match(/\((?:\\.|[^\\)])*\)/g);
      if (!strMatches) continue;
      const line = strMatches
        .map((s) =>
          s
            .slice(1, -1)
            .replace(/\\n/g, "\n")
            .replace(/\\r/g, " ")
            .replace(/\\t/g, " ")
            .replace(/\\\(/g, "(")
            .replace(/\\\)/g, ")")
            .replace(/\\\\/g, "\\")
        )
        .join(" ")
        .trim();
      if (line.length > 0 && /[a-zA-Z0-9\u0900-\u097F]/.test(line)) {
        collected.push(line);
      }
    }
  }

  return collected
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractDocumentText(
  buffer: Buffer,
  fileName: string
): { ok: true; text: string; sourceType: "txt" | "pdf" | "docx" } | { ok: false; error: string } {
  const validation = validateUploadFile(fileName, buffer.byteLength);
  if (!validation.valid) {
    return { ok: false, error: validation.error || "Invalid file." };
  }

  try {
    if (validation.sourceType === "txt") {
      const text = buffer.toString("utf8").replace(/\r\n/g, "\n").trim();
      if (!text) {
        return { ok: false, error: "The uploaded text file does not contain readable content." };
      }
      return { ok: true, text, sourceType: "txt" };
    }

    if (validation.sourceType === "docx") {
      const text = extractDocxTextFromZip(buffer);
      if (!text || text.length < 5) {
        return {
          ok: false,
          error:
            "Could not extract readable text from this DOCX file (it may be empty, corrupted, or use unsupported compression).",
        };
      }
      return { ok: true, text, sourceType: "docx" };
    }

    // PDF
    const text = extractPdfText(buffer);
    if (!text || text.length < 10) {
      return {
        ok: false,
        error:
          "Could not extract searchable text from this PDF. Scanned/image-only or complex font-encoded PDFs require OCR preprocessing before upload.",
      };
    }
    return { ok: true, text, sourceType: "pdf" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to parse uploaded document.",
    };
  }
}
