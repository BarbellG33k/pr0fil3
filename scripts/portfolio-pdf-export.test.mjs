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

for (const [page, sourceSummary, sourceJobs] of [
  ['portfolio-apex.html', source.summary, source.experience],
  ['portfolio-nova.html', source.builderResume.summary, source.builderResume.experience],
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
    const pageText = [...new Set(pdf.lines.map((line) => line.page))]
      .map((page) => pdf.lines
        .filter((line) => line.page === page)
        .map((line) => line.text)
        .join(' ')
        .replace(/\s+/g, ' '));
    const sourceSummaryMarker = 'SOURCE-SUMMARY-EDIT-7f3a91';
    const editedExport = structuredClone(source);
    if (page === 'portfolio-apex.html') {
      editedExport.summary = `Edited executive summary ${sourceSummaryMarker}`;
    } else {
      editedExport.builderResume.summary = `Edited builder summary ${sourceSummaryMarker}`;
    }
    const editedWindow = {
      jspdf: { jsPDF: recordingPdfClass((instance) => { pdf = instance; }) },
      RESUME_DATA: editedExport,
      RESUME_EXPORT_DATA: editedExport,
    };
    const originalPdf = pdf;
    const originalText = text;
    const originalPageText = pageText;
    const editedContext = { ...context, window: editedWindow };
    vm.runInNewContext(`${pdfScript}\nwindow.__downloadPDF = downloadPDF;`, editedContext);
    editedWindow.__downloadPDF();
    assert.ok(pdf.lines.some((line) => line.text.includes(sourceSummaryMarker)),
      'edited source summary reaches PDF export');
    assert.deepEqual(pdf.lines.filter((line) => line.y < 0 || line.y > 801.89), []);

    pdf = originalPdf;
    const expectedStart = sourceSummary.split('\n\n')[0].split(/\s+/).slice(0, 8).join(' ');
    assert.ok(originalText.includes(expectedStart), 'source summary preserved');
    assert.equal(originalText.includes('PORTFOLIO OVERRIDE MUST NOT EXPORT'), false);
    assert.equal(originalText.includes('PORTFOLIO TAGLINE MUST NOT EXPORT'), false);
    assert.equal(originalText.includes('PORTFOLIO BUILDER OVERRIDE MUST NOT EXPORT'), false);
    for (const job of sourceJobs) {
      assert.ok(originalText.includes(job.company), `${job.company} preserved from source`);
      assert.ok(originalPageText.some((copy) => copy.includes(job.company)), `${job.company} has page-local text`);
    }
    assert.ok(pdf.page >= 2, 'multi-page layout exercised');
  });
}
