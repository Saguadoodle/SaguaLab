(() => {
  'use strict';

  const encoder = new TextEncoder();
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const officeRels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRels = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

  function xml(value) {
    return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, character => escapes[character]);
  }

  function columnName(number) {
    let name = '';
    while (number > 0) {
      const zeroBased = number - 1;
      name = String.fromCharCode(65 + zeroBased % 26) + name;
      number = Math.floor(zeroBased / 26);
    }
    return name;
  }

  function chartSheet({ headers, rows }) {
    const lines = [headers, ...rows];
    const width = headers.map((title, i) => {
      const longest = Math.max(String(title).length * 1.7, ...rows.map(row => typeof row[i] === 'string' ? row[i].length * 1.7 : 8));
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.min(48, Math.max(12, longest + 3)) + '" customWidth="1"/>';
    });
    const cells = lines.map((values, rowIndex) => {
      const row = rowIndex + 1;
      return '<row r="' + row + '">' + values.map((value, index) => {
        if (value === null || value === undefined) return '';
        const position = columnName(index + 1) + row;
        if (typeof value === 'number' && Number.isFinite(value)) return '<c r="' + position + '"><v>' + value + '</v></c>';
        const style = rowIndex === 0 ? ' s="1"' : '';
        return '<c r="' + position + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>';
      }).join('') + '</row>';
    });
    return declaration + '<worksheet xmlns="' + spreadsheet + '"><sheetViews><sheetView workbookViewId="0">' +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + width.join('') + '</cols><sheetData>' + cells.join('') + '</sheetData>' +
      (rows.length ? '<autoFilter ref="A1:' + columnName(headers.length) + lines.length + '"/>' : '') + '</worksheet>';
  }

  const stylesheet = declaration + '<styleSheet xmlns="' + spreadsheet + '"><fonts count="2">' +
    '<font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF333940"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
    let crc = byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    return crc;
  });

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zip(entries) {
    const body = [];
    const directory = [];
    let offset = 0;
    let directoryLength = 0;
    for (const [filename, contents] of entries) {
      const name = encoder.encode(filename);
      const data = encoder.encode(contents);
      const crc = crc32(data);
      const local = new Uint8Array(30);
      const lh = new DataView(local.buffer);
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true);
      body.push(local, name, data);
      const central = new Uint8Array(46);
      const ch = new DataView(central.buffer);
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      directory.push(central, name);
      directoryLength += central.length + name.length;
      offset += local.length + name.length + data.length;
    }
    const ending = new Uint8Array(22);
    const end = new DataView(ending.buffer);
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, directoryLength, true);
    end.setUint32(16, offset, true);
    return new Blob([...body, ...directory, ending], { type: mime });
  }

  function build(sheets) {
    const sheetList = sheets.map((sheet, i) => '<sheet name="' + xml(sheet.name.slice(0, 31)) + '" sheetId="' +
      (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('');
    const types = sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) +
      '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('');
    const relations = sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + officeRels +
      '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('');
    return zip([
      ['[Content_Types].xml', declaration + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + types + '</Types>'],
      ['_rels/.rels', declaration + '<Relationships xmlns="' + packageRels + '"><Relationship Id="rId1" Type="' +
        officeRels + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', declaration + '<workbook xmlns="' + spreadsheet + '" xmlns:r="' + officeRels + '"><sheets>' + sheetList + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', declaration + '<Relationships xmlns="' + packageRels + '">' + relations +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + officeRels + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', stylesheet],
      ...sheets.map((sheet, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', chartSheet(sheet)])
    ]);
  }

  function save(filename, sheets) {
    const url = URL.createObjectURL(build(sheets));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename + '.xlsx';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  globalThis.MachineLabExcel = Object.freeze({ build, save });
})();
