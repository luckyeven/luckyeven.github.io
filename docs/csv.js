// UTF-8 text, comma separator, double-quoted fields and doubled quote escapes.
// Keep fields as strings. Callers validate header names, row widths and units.
export function parseCSV(text, maxRows = Infinity) {
  if (typeof text !== 'string') throw new TypeError('CSV 需要文本输入。');
  const rows = [];
  let i = text.startsWith('\uFEFF') ? 1 : 0;
  const error = msg => new Error('CSV 第 ' + (rows.length + 1) + ' 条记录' + msg);
  while (i < text.length) {
    const start = i, row = [];
    for (;;) {
      let value;
      if (text[i] === '"') {
        ++i;
        value = '';
        for (;;) {
          const end = text.indexOf('"', i);
          if (end < 0) throw error('存在未闭合的引号。');
          value += text.slice(i, end);
          i = end + 1;
          if (text[i] !== '"') break;
          value += '"';
          ++i;
        }
        if (i < text.length && !',\r\n'.includes(text[i])) throw error('闭引号后存在多余字符。');
      } else {
        const pos = i;
        while (i < text.length && !',\r\n'.includes(text[i])) {
          if (text[i] === '"') throw error('引号必须放在字段开头。');
          ++i;
        }
        value = text.slice(pos, i);
      }
      row.push(value);
      if (text[i] !== ',') break;
      ++i;
    }
    // Skip whitespace-only lines, never skip missing values such as ,,, or "".
    if (row.length > 1 || text[start] === '"' || row[0].trim()) {
      if (rows.length >= maxRows) throw error('超过允许的记录数。');
      rows.push(row);
    }
    if (text[i] === '\r') ++i;
    if (text[i] === '\n') ++i;
  }
  return rows;
}
