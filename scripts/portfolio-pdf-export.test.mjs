import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const source = JSON.parse(read('resume-content.json'));

function recordingPdfClass(capture) {
  return class RecordingPDF {
    constructor() {
      this.page = 1;
      this.lines = [];
      capture(this);
    }

    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setDrawColor() {}
    setLineWidth() {}
    setLineDashPattern() {}
    line() {}
    save() {}
    addPage() { this.page += 1; }
    getTextWidth(text) { return String(text).length * 5; }

    splitTextToSize(text, width) {
      const max = Math.max(10, Math.floor(width / 5));
      const lines = [];
      let line = '';
      for (const word of String(text).split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && next.length > max) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
      return lines;
    }

    text(text, x, y) {
      this.lines.push({ page: this.page, x, y, text: String(text) });
    }
  };
}

for (const [page, sourceSummary] of [
  ['portfolio-apex.html', source.summary],
  ['portfolio-nova.html', source.builderResume.summary],
]) {
  test(`${page} PDF preserves source resume copy and page bounds`, () => {
    const html = read(page);
    const pdfScript = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
      .map((match) => match[1])
      .find((script) => script.includes('function downloadPDF()'));
    assert.ok(pdfScript, 'inline PDF generator');

    const overridden = JSON.parse(JSON.stringify(source));
    overridden.summary = 'PORTFOLIO OVERRIDE MUST NOT EXPORT';
    overridden.builderResume.headline = 'PORTFOLIO TAGLINE MUST NOT EXPORT';
    overridden.builderResume.summary = 'PORTFOLIO BUILDER OVERRIDE MUST NOT EXPORT';

    let pdf;
    const window = {
      jspdf: { jsPDF: recordingPdfClass((instance) => { pdf = instance; }) },
      RESUME_DATA: overridden,
      RESUME_EXPORT_DATA: source,
    };
    const context = {
      window,
      document: {
        getElementById: () => null,
        querySelector: () => null,
        addEventListener: () => {},
      },
      alert: () => {},
      console,
    };
    vm.runInNewContext(`${pdfScript}\nwindow.__downloadPDF = downloadPDF;`, context);
    window.__downloadPDF();

    assert.ok(pdf, 'PDF generated');
    assert.deepEqual(pdf.lines.filter((line) => line.y < 0 || line.y > 801.89), []);
    const text = pdf.lines.map((line) => line.text).join('\n');
    const expectedStart = sourceSummary.split('\n\n')[0].split(/\s+/).slice(0, 8).join(' ');
    assert.ok(text.includes(expectedStart), 'source summary preserved');
    assert.equal(text.includes('PORTFOLIO OVERRIDE MUST NOT EXPORT'), false);
    assert.equal(text.includes('PORTFOLIO TAGLINE MUST NOT EXPORT'), false);
    assert.equal(text.includes('PORTFOLIO BUILDER OVERRIDE MUST NOT EXPORT'), false);
    assert.ok(text.includes('Experity'));
    assert.ok(text.includes('HSA Bank, a division of Webster Bank, N.A.'));
    assert.ok(pdf.page >= 2, 'multi-page layout exercised');
  });
}
