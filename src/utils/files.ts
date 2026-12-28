import ExcelJS from 'exceljs';

export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

/** RFC 4180 CSV parser (quotes, escaped quotes, commas and new lines inside quotes, UTF-8 BOM). */
export function parseCsv(input: Buffer | string): ParsedTable {
  const text = (typeof input === 'string' ? input : input.toString('utf8')).replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || record.length) {
    record.push(field);
    records.push(record);
  }
  const [headers = [], ...rows] = records.filter((r) => r.length > 1 || r[0] !== '');
  return { headers, rows };
}

export interface ParsedSheet {
  headers: string[];
  rows: ExcelJS.CellValue[][];
  /** Number format per column header, e.g. { Amount: '#,##0.00' }. */
  numFmt: Record<string, string | undefined>;
}

export async function parseXlsx(buffer: Buffer): Promise<ParsedSheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('Workbook has no sheets');
  const headers = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map(String);
  const rows: ExcelJS.CellValue[][] = [];
  ws.eachRow((row, n) => {
    if (n > 1) rows.push((row.values as ExcelJS.CellValue[]).slice(1));
  });
  const numFmt: Record<string, string | undefined> = {};
  headers.forEach((h, i) => {
    numFmt[h] = ws.getRow(2).getCell(i + 1).numFmt || ws.getColumn(i + 1).numFmt;
  });
  return { headers, rows, numFmt };
}
