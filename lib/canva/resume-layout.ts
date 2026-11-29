import "server-only";
import PptxGenJS from "pptxgenjs";
import type { ResumeCopy, ResumeEntry, ResumeStyle, ResumeVisual } from "./resume-contract";
import { CanvaError } from "./server";

type Point = { x: number; y: number; w: number; h: number };
type Block = { section: string; entry: ResumeEntry };
type Display = { heading: string[]; detail: string[]; bullets: string[][]; height: number };
type Column = { x: number; width: number; blocks: Block[] };

const width = 8.2677, height = 11.6929, margin = .53, bodyTop = 2.08, bodyHeight = 9.03;
const font = "Arial", white = "FFFFFF", ink = "18212D", muted = "485469";
const sidebarSections = new Set(["skills", "languages", "certifications", "links"]);

function wrap(value: string, maxWidth: number, size: number) {
  if (!value) return [];
  const limit = maxWidth * 72 / size;
  const weight = (word: string) => Array.from(word).reduce((sum, char) =>
    sum + (/[ilI.,’' :!|]/.test(char) ? .33 : /[MW@%#]/.test(char) ? .85 : /[A-ZÀ-Þ]/.test(char) ? .69 : .57), 0);
  const lines: string[] = [];
  let row = "", measure = 0;
  for (const word of value.split(/\s+/)) {
    const size = weight(word);
    if (row && measure + size + .33 > limit) {
      lines.push(row);
      row = "";
      measure = 0;
    }
    row += row ? " " + word : word;
    measure += size + .33;
  }
  if (row) lines.push(row);
  return lines;
}

function lineHeight(size: number) { return size * 1.27 / 72; }

function content(entry: ResumeEntry, w: number, size: number): Display {
  const heading = wrap(entry.heading, w, size + 2);
  const detail = wrap(entry.detail, w, size - .4);
  const bullets = entry.lines.map((line) => wrap(line, w - .27, size));
  const height = heading.length * lineHeight(size + 2) + detail.length * lineHeight(size - .4) +
    bullets.reduce((sum, lines) => sum + lines.length * lineHeight(size) + .025, 0) + .095;
  return { heading, detail, bullets, height };
}

function measure(blocks: Block[], w: number, size: number) {
  return blocks.reduce((sum, block, i) => sum + content(block.entry, w, size).height + (blocks[i - 1]?.section === block.section ? 0 : .38), 0);
}

function pageBlocks(blocks: Block[], w: number, size: number, pages: 1 | 2) {
  const measured = measure(blocks, w, size);
  if (pages === 1 || blocks.length < 2)
    return measured <= bodyHeight ? [blocks] : undefined;
  let best: { groups: Block[][]; balance: number } | undefined;
  for (let index = 1; index < blocks.length; index++) {
    const groups = [blocks.slice(0, index), blocks.slice(index)];
    const [first, last] = groups.map((part) => measure(part, w, size));
    const balance = Math.abs(first - last);
    if (first <= bodyHeight && last <= bodyHeight && (!best || balance < best.balance)) best = { groups, balance };
  }
  return best?.groups;
}

function colors(visual: ResumeVisual) {
  const [primary, light, accent] = visual.colors.map((hex) => hex.slice(1).toUpperCase());
  const brightness = (color: string) =>
    (parseInt(color.slice(0, 2), 16) * 299 + parseInt(color.slice(2, 4), 16) * 587 + parseInt(color.slice(4, 6), 16) * 114) / 1000;
  const dark = brightness(primary) < 153 ? primary : ink;
  const tint = brightness(light) > 195 ? light : "EEF2F4";
  return { primary, dark, tint, accent, onPrimary: brightness(primary) < 140 ? white : ink };
}

export async function makeResumeDeck(copy: ResumeCopy, style: ResumeStyle, visual: ResumeVisual) {
  const deck = new PptxGenJS();
  deck.defineLayout({ name: "CV_A4", width, height });
  deck.layout = "CV_A4";
  deck.title = "CV · " + copy.title;
  deck.author = "CappyCap";
  const palette = colors(visual);
  const inner = width - 2 * margin;
  const panelWidth = 2.52, columnGap = .42;
  const isDouble = style.columns === 2 && !style.ats;
  const mainWidth = isDouble ? inner - panelWidth - columnGap : inner;
  const all = copy.sections.flatMap((section) => section.entries.map((entry): Block => ({ section: section.title, entry })));
  const main = isDouble ? copy.sections.filter((section) => !sidebarSections.has(section.key)).flatMap((section) =>
    section.entries.map((entry) => ({ section: section.title, entry }))) : all;
  const mainSet = new Set(main.map((block) => block.entry));
  const aside = isDouble ? all.filter((block) => !mainSet.has(block.entry)) : [];
  if (isDouble && aside.length === 0 && main.length > 1) {
    const n = Math.max(1, Math.floor(main.length * .3));
    aside.push(...main.splice(-n));
  }
  if (!main.length && aside.length) main.push(aside.shift()!);
  if (style.pages === 2 && all.length < 2)
    throw new CanvaError(422, "Ajoute une deuxième entrée ou choisis un CV d’une page.");
  const preferred = visual.scale === "large" ? 12 : visual.scale === "compact" ? 10.5 : 11;
  let size = preferred, left: Block[][] | undefined, right: Block[][] | undefined;
  while (size >= 9.5) {
    left = pageBlocks(main, mainWidth, size, style.pages);
    right = pageBlocks(aside, panelWidth, size, style.pages);
    if (left && right) break;
    size -= .5;
  }
  if (!left || !right) throw new CanvaError(422, "Le CV ne tient pas dans cette mise en page. Choisis deux pages ou demande des formulations plus courtes.");
  if (style.pages === 2 && !left[1]?.length && !right[1]?.length && right[0]?.length) right = [[], right[0]];
  if (style.pages === 2 && !left[1]?.length && !right[1]?.length)
    throw new CanvaError(422, "Ajoute des éléments ou choisis un CV d’une page.");

  for (let i = 0; i < style.pages; i++) {
    const slide = deck.addSlide();
    slide.background = { color: white };
    function shape(name: "rect" | "ellipse" | "roundRect", bounds: Point, fill: string) {
      slide.addShape(deck.ShapeType[name], { ...bounds, line: { color: fill, transparency: 100 }, fill: { color: fill } });
    }
    function text(lines: string[], x: number, y: number, w: number, fontSize: number, color: string, bold = false) {
      if (!lines.length) return y;
      const h = lines.length * lineHeight(fontSize);
      slide.addText(lines.join("\n"), { x, y, w, h: h + .032, fontFace: font, fontSize, color, bold, margin: 0, valign: "top",
        breakLine: false, paraSpaceAfter: 0, lineSpacing: fontSize * 1.13 });
      return y + h;
    }
    const minimal = style.ats || visual.layout === "minimal";
    if (!minimal) {
      const fullBleed = visual.layout === "sidebar";
      shape("rect", { x: 0, y: 0, w: width, h: fullBleed ? 1.85 : .125 }, palette.primary);
      shape("rect", { x: 0, y: 1.85, w: width, h: .047 }, palette.accent);
      if (isDouble && (right[i]?.length || visual.layout === "sidebar"))
        shape("rect", { x: width - margin - panelWidth - .16, y: 1.94, w: panelWidth + .39, h: 9.34 }, palette.tint);
      if (visual.decoration === "bold" && !style.photo) {
        shape("ellipse", { x: width - 1.37, y: .2, w: .8, h: .8 }, palette.accent);
        shape("ellipse", { x: width - 1.68, y: .87, w: .4, h: .4 }, palette.tint);
        shape("rect", { x: width - 2.08, y: .34, w: .5, h: .055 }, palette.accent);
      }
    }
    const darkHeader = !minimal && visual.layout === "sidebar";
    const headerColor = darkHeader ? palette.onPrimary : palette.dark;
    const headerW = style.photo || visual.decoration === "bold" ? inner - 1.7 : inner;
    const headerSize = copy.title.length > 48 ? 20 : visual.scale === "large" ? 32 : 27;
    const heading = wrap(copy.title, headerW, headerSize);
    const afterName = text(heading, margin, .35, headerW, headerSize, headerColor, true);
    const afterHeadline = text(wrap(copy.headline, headerW, 12), margin, afterName + .056, headerW, 12, headerColor, true);
    text(wrap(copy.contact.join("  ·  "), headerW, 9.5), margin, afterHeadline + .044, headerW, 9.5, darkHeader ? palette.onPrimary : muted);
    if (style.photo && !style.ats) shape("ellipse", { x: width - 1.65, y: .27, w: 1.13, h: 1.13 }, palette.tint);
    if (minimal) shape("rect", { x: margin, y: 1.83, w: inner, h: .035 }, palette.dark);

    const columns: Column[] = [{ x: margin, width: mainWidth, blocks: left[i] ?? [] }];
    if (isDouble && right[i]?.length) columns.push({ x: width - margin - panelWidth, width: panelWidth, blocks: right[i] });
    for (const column of columns) {
      let y = bodyTop, currentSection = "";
      for (const block of column.blocks) {
        const { x, width: w } = column;
        if (block.section !== currentSection) {
          currentSection = block.section;
          if (!minimal && visual.decoration !== "none")
            shape("rect", { x, y: y + .055, w: .075, h: .16 }, palette.accent);
          const pad = !minimal && visual.decoration !== "none" ? .15 : 0;
          text([block.section], x + pad, y, w - pad, size + 2.5, palette.dark, true);
          y += .38;
        }
        const entry = content(block.entry, w, size);
        if (!minimal && visual.layout === "timeline" && visual.decoration !== "none")
          shape("ellipse", { x: x - .17, y: y + .06, w: .075, h: .075 }, palette.accent);
        y = text(entry.heading, x, y, w, size + 2, ink, true);
        y = text(entry.detail, x, y, w, size - .4, muted);
        for (const line of entry.bullets) {
          text(["•"], x + .055, y, .14, size, minimal ? ink : palette.dark);
          y = text(line, x + .22, y, w - .22, size, ink) + .025;
        }
        y += .095;
      }
    }
    if (style.pages === 2 && !style.ats) text([`${i + 1} / ${style.pages}`], width - 1, height - .34, .52, 8, muted);
  }
  const bytes = await deck.write({ outputType: "uint8array" });
  if (!(bytes instanceof Uint8Array)) throw new CanvaError(502, "La maquette A4 n’a pas pu être créée.");
  return new Uint8Array(bytes);
}
