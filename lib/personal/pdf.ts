import { canvaDocumentUrl, linkCanvaCv, type CareerDocument, type Draft, type Version } from "./workspace";
import { normalizeText } from "../career/dates";

export async function readCvPdf(file: File) {
  if (file.size > 8 * 1024 * 1024 || !file.size) throw new Error("Choisis un PDF de 8 Mo maximum.");
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") throw new Error("Choisis un fichier PDF.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.subarray(0, 5)) !== "%PDF-") throw new Error("Le fichier ne contient pas un PDF valide.");
  const result = await extractPdfText(data, 20, 6500);
  const value = result.text.replace(/[^\S\n]+/g, " ").trim();
  if (value.length < 10) throw new Error("Ce PDF ne contient pas de texte lisible. Colle le texte de ton CV ou renseigne le profil à la main.");
  return value;
}

export async function extractPdfText(data: Uint8Array, maxPages: number, maxCharacters: number) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const loading = pdf.getDocument({ data, disableFontFace: true, useSystemFonts: false, useWasm: false });
  try {
    const document = await loading.promise;
    if (document.numPages > maxPages) throw new Error(`Le PDF dépasse la limite de ${maxPages} pages.`);
    const content: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const { items } = await page.getTextContent();
      content.push(items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join(""));
      if (content.join("\n").length >= maxCharacters) break;
    }
    return { text: content.join("\n").slice(0, maxCharacters), pages: document.numPages };
  } finally { await loading.destroy().catch(() => undefined); }
}

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("capycap-career-pdf", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("versions");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("IndexedDB est indisponible."));
  });
}

async function withPdf<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("versions", mode);
      const request = action(transaction.objectStore("versions"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(new Error("Accès au PDF enregistré impossible."));
    });
  } finally { db.close(); }
}

export const putPdf = (id: string, pdf: Blob) => withPdf("readwrite", (store) => store.put(pdf, id));
export const loadPdf = (id: string) => withPdf<Blob | undefined>("readonly", (store) => store.get(id));
export const deletePdf = (id: string) => withPdf("readwrite", (store) => store.delete(id));

export async function archiveCanvaCv(applicationId: string, pdf: Blob, filename: string, draft: Draft, editUrl?: string) {
  const version: Version = { id: "pdf:" + crypto.randomUUID(), created: new Date().toISOString(), draft, filename, canvaUrl: canvaDocumentUrl(editUrl) };
  await putPdf(version.id, pdf);
  if (linkCanvaCv(applicationId, version)) return;
  await deletePdf(version.id).catch(() => undefined);
  throw new Error("Le PDF est prêt, mais il n’a pas pu être enregistré dans tes documents.");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function pdfFilename(document: CareerDocument, employer?: string, person?: string) {
  const readable = normalizeText([document.kind === "cv" ? "CV" : "Lettre", person, employer, document.draft.title].filter(Boolean).join("_"))
    .replace(/[^a-z0-9]+/g, "_").slice(0, 105).replace(/_+$/, "");
  return readable + ".pdf";
}

export async function renderPdf(draft: Draft) {
  const { PDFDocument, StandardFonts, rgb, PDFString } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(draft.title);
  pdf.setProducer("CapyCap");
  pdf.setLanguage(draft.language);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const compact = draft.template === "compact";
  const width = 595.28, height = 841.89, margin = compact ? 42 : 54, measure = width - 2 * margin;
  const ink = rgb(.10, .10, .10), accent = compact ? rgb(.27, .19, .43) : rgb(.15, .23, .32);
  let page = pdf.addPage([width, height]), y = height - margin;
  const fit = (text: string) => [...text.replace(/[\u0000-\u001f]/g, " ")].map((character) => {
    try { font.encodeText(character); return character; }
    catch {
      const folded = character.normalize("NFKD").replace(/\p{Diacritic}/gu, "");
      try { font.encodeText(folded); return folded; } catch { return "?"; }
    }
  }).join("");
  const wrap = (value: string, size: number, weight = font) => {
    const lines: string[] = [];
    let line = "";
    for (const token of fit(value).split(/\s+/)) {
      if (weight.widthOfTextAtSize(token, size) > measure) {
        if (line) { lines.push(line); line = ""; }
        let chunk = "";
        for (const char of token) {
          if (weight.widthOfTextAtSize(chunk + char, size) > measure) { lines.push(chunk); chunk = ""; }
          chunk += char;
        }
        line = chunk;
      } else {
        const next = line ? line + " " + token : token;
        if (line && weight.widthOfTextAtSize(next, size) > measure) { lines.push(line); line = token; }
        else line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  function reserve(amount: number) {
    if (y - amount < margin) { page = pdf.addPage([width, height]); y = height - margin; }
  }
  function draw(value: string, size: number, step: number, weight = font, color = ink) {
    const lines = wrap(value, size, weight);
    for (const line of lines) {
      reserve(step);
      page.drawText(line, { x: margin, y, size, font: weight, color });
      const link = /https:\/\/[^\s<>]+/.exec(line);
      if (link) {
        const left = margin + weight.widthOfTextAtSize(line.slice(0, link.index), size);
        const right = left + weight.widthOfTextAtSize(link[0], size);
        const ref = pdf.context.register(pdf.context.obj({
          Type: "Annot", Subtype: "Link", Rect: [left, y - 2, right, y + size],
          Border: [0, 0, 0], A: { S: "URI", URI: PDFString.of(link[0].replace(/[),.;]+$/, "")) },
        }));
        page.node.addAnnot(ref);
      }
      y -= step;
    }
  }
  draw(draft.title, 24, 30, bold, accent);
  y -= 12;
  for (const section of draft.sections) {
    reserve(section.title ? 42 : 22);
    if (section.title) { draw(section.title, 12, 17, bold, accent); y -= 3; }
    for (const line of section.body.split("\n")) {
      if (line.trim()) draw(line, compact ? 10.25 : 11.25, compact ? 13.75 : 16.5);
      else y -= 7;
    }
    y -= 12;
  }
  const pages = pdf.getPages();
  if (pages.length > 1) pages.forEach((sheet, index) => sheet.drawText((index + 1) + " / " + pages.length,
    { x: width - margin - 27, y: 25, font, size: 9, color: accent }));
  const bytes = await pdf.save();
  // The underlying buffer may be shared in newer DOM typings.
  const buffer = Uint8Array.from(bytes).buffer;
  return new Blob([buffer], { type: "application/pdf" });
}
