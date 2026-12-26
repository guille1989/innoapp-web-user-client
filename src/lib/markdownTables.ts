export type TableAlign = "left" | "right" | "center";
export type MessageBlock =
  | { type: "text"; text: string }
  | { type: "table"; header: string[]; align: TableAlign[]; rows: string[][] };

/**
 * Celdas que no se parten en dos líneas: montos, cantidades, porcentajes y
 * fechas cortas ("$ 128.450.000", "12 dic 2026"). Todas son cortas y llevan
 * algún dígito; los textos largos sí pueden ocupar varias líneas.
 */
export function isUnbreakableCell(cell: string): boolean {
  const text = cell.replace(/\*\*/g, "").trim();
  return text.length <= 24 && /\d/.test(text);
}

const MONTH = "(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)(?![\\p{L}])\\.?";
const NUMBER = "\\d+(?:[.,]\\d+)*";
const CURRENCY = "(?:COP|USD|US\\$|\\$|€)";
/** Trozos que no se parten por dentro, del más específico al más general. */
const ATOM = new RegExp(
  [
    // Fechas: "26 de diciembre de 2026", "16 dic 2026", "diciembre de 2026", "2026-12-13", "14/12/2026"; y horas.
    `\\d{1,2}\\s+(?:de\\s+)?${MONTH}(?:\\s+(?:del?\\s+)?\\d{4})?`,
    `${MONTH}\\s+(?:\\d{1,2},\\s*|del?\\s+)?\\d{4}`,
    "\\d{4}-\\d{2}-\\d{2}",
    "\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?",
    "\\d{1,2}:\\d{2}(?:\\s*[ap]\\.\\s?m\\.)?",
    // Montos, con el signo y la moneda antes o después.
    `(?:[-−+]\\s?)?${CURRENCY}\\s*[-−]?${NUMBER}(?:\\s+(?:millones|millón|mil)(?![\\p{L}]))?`,
    // Porcentajes y cantidades con su unidad ("400 ml", "15 facturas"); las palabras de enlace quedan sueltas.
    `[-−+]?${NUMBER}(?:\\s?%|\\s+(?!(?:de|del|y|e|o|a|en|con|por|al)(?![\\p{L}]))\\p{L}+\\.?)?`,
  ].join("|"),
  "giu",
);

/**
 * Divide el texto de una celda en trozos; los de `keep` (montos, cantidades,
 * porcentajes y fechas) van en una sola línea. Unidos dan el texto original.
 */
export function splitUnbreakable(text: string): Array<{ text: string; keep: boolean }> {
  const parts: Array<{ text: string; keep: boolean }> = [];
  let last = 0;
  for (const match of text.matchAll(ATOM)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), keep: false });
    parts.push({ text: match[0], keep: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), keep: false });
  return parts;
}

const NUMERIC_CELL = /^[$€]?\s*-?[\d.,]+\s*[%$€]?$/;

function splitRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|") && !row.endsWith("\\|")) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

const isRow = (line: string | undefined) => line !== undefined && line.trim().startsWith("|") && line.trim().length > 1;
const isSeparator = (line: string | undefined) => isRow(line) && splitRow(line!).every((cell) => /^:?-{1,}:?$/.test(cell));

function alignOf(cell: string): TableAlign | undefined {
  if (cell.startsWith(":") && cell.endsWith(":")) return "center";
  if (cell.endsWith(":")) return "right";
  if (cell.startsWith(":")) return "left";
  return undefined;
}

/**
 * Separa la respuesta del modelo en bloques de texto y tablas markdown
 * (`| a | b |` + fila `|---|---|`). Todo lo demás queda como texto.
 * Las columnas sin alineación explícita van a la derecha si todas sus celdas
 * son numéricas.
 */
export function parseMessageBlocks(text: string): MessageBlock[] {
  const lines = text.split("\n");
  const blocks: MessageBlock[] = [];
  let pending: string[] = [];
  const flush = () => {
    const joined = pending.join("\n").replace(/^\n+|\n+$/g, "");
    if (joined) blocks.push({ type: "text", text: joined });
    pending = [];
  };

  for (let i = 0; i < lines.length; i++) {
    if (!isRow(lines[i]) || !isSeparator(lines[i + 1])) {
      pending.push(lines[i]);
      continue;
    }
    flush();
    const header = splitRow(lines[i]);
    const explicit = splitRow(lines[i + 1]).map(alignOf);
    const rows: string[][] = [];
    i += 2;
    while (i < lines.length && isRow(lines[i])) {
      const cells = splitRow(lines[i]);
      rows.push(header.map((_, c) => cells[c] ?? ""));
      i++;
    }
    i--;
    const align = header.map((_, c): TableAlign => {
      if (explicit[c]) return explicit[c]!;
      const column = rows.map((row) => row[c]).filter(Boolean);
      return column.length > 0 && column.every((cell) => NUMERIC_CELL.test(cell)) ? "right" : "left";
    });
    blocks.push({ type: "table", header, align, rows });
  }
  flush();
  return blocks;
}
