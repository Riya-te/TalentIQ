/**
 * RFC 4180 CSV serializer with spreadsheet formula-injection neutralization.
 * Prefixes values starting with =, +, -, @, \t, or \r with a single quote so
 * Excel/Google Sheets never execute exported text as formulas.
 */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(value) {
    if (value === null || value === undefined) return "";
    let str = value instanceof Date ? value.toISOString() : String(value);
    if (FORMULA_PREFIX.test(str)) {
        str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function toCsv(headers, rows) {
    const headerLine = headers.map((h) => escapeCsvCell(h.label)).join(",");
    const dataLines = rows.map((row) =>
        headers.map((h) => escapeCsvCell(typeof h.value === "function" ? h.value(row) : row[h.key])).join(",")
    );
    return [headerLine, ...dataLines].join("\r\n");
}

module.exports = { escapeCsvCell, toCsv };
