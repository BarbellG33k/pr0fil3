import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const data = JSON.parse(await readFile(new URL("resume-content.json", root), "utf8"));
const source = await readFile(new URL("resume-export.js", root), "utf8");
const context = { window: {} };
vm.runInNewContext(source, context);

const { normalize, buildTXT, buildXML } = context.window.ResumeExport._test;
const workdayForbidden = /[\[\]{}<>/]/;

for (const variant of ["executive", "builder"]) {
  test(`${variant} ATS experience contains only real jobs and achievements`, () => {
    const resume = normalize(data, variant);
    const jobText = resume.jobs.flatMap(job => job.bullets).join("\n");

    assert.equal(resume.jobs.some(job => job.company === "Early Career"), false);
    assert.equal(jobText.includes("##"), false);
    assert.equal(jobText.toLowerCase().includes("role progression"), false);
    const promotion = variant === "executive"
      ? "Promoted three times in three years"
      : "Three promotions in three years";
    assert.ok(jobText.includes(promotion));
    assert.ok(resume.jobs.every(job => job.company && job.title && job.period));
    assert.ok(resume.jobs.every(job => job.bullets.length > 0));
    assert.equal(workdayForbidden.test(resume.headline), false);
    assert.equal(workdayForbidden.test(resume.summary), false);
    assert.ok(resume.jobs.every(job => !workdayForbidden.test(job.title)));
    assert.ok(resume.jobs.every(job => job.bullets.every(b => !workdayForbidden.test(b))));
    assert.ok(resume.skills.every(group =>
      !workdayForbidden.test(group.category) &&
      group.items.every(item => !workdayForbidden.test(item))
    ));

    if (variant === "executive") {
      for (const company of [
        "RAIR Technologies",
        "Zywave",
        "AQS, Inc.",
        "Markel American Insurance",
        "IHS, Inc."
      ]) {
        assert.ok(resume.jobs.some(job => job.company === company), company);
      }
      assert.ok(resume.jobs
        .filter(job => ["RAIR Technologies", "Zywave", "AQS, Inc."].includes(job.company))
        .every(job => job.careerStage === "early"));
      assert.ok(resume.jobs
        .filter(job => job.company === "Experity")
        .every(job => job.careerStage === "current"));
    }
  });

  test(`${variant} ATS text and XML preserve job descriptions`, () => {
    const resume = normalize(data, variant);
    const txt = buildTXT(resume);
    const xml = buildXML(resume);

    assert.match(txt, /EDUCATION\n=+\n\nBS, Computer Engineering, UNE, Caracas, Venezuela, 1994/);
    assert.ok(xml.includes("<EducationHistory>"));
    assert.equal((xml.match(/<EmployerOrg>/g) || []).length, resume.jobs.length);
    assert.equal((xml.match(/<Description>/g) || []).length, resume.jobs.length);
    assert.equal(txt.includes("Role Progression"), false);
    assert.equal(xml.includes("Role Progression"), false);
    assert.equal(
      txt.includes("EARLY CAREER"),
      variant === "executive"
    );
    assert.equal(txt.includes("EARLY CAREER EXPERIENCE"), false);
    assert.equal(txt.includes("RHP Consulting Partners"), false);
    assert.equal(txt.includes("Lakewood Technologies"), false);
    assert.equal(
      txt.includes("Foundational Software Engineering & Consulting Roles"),
      false
    );
    if (variant === "builder") {
      assert.match(
        xml,
        /<Name>Microsoft Certified Database Administrator \(MCDBA\), Microsoft Certified Solutions Developer \(MCSD\), Microsoft Certified Systems Engineer \(MCSE\) - legacy, retired program tracks<\/Name>\s*<IssuingAuthority>Microsoft, 2000-2005<\/IssuingAuthority>/
      );
      assert.match(
        xml,
        /<Name>AWS Certified Solutions Architect - Associate - legacy credential<\/Name>\s*<IssuingAuthority>Amazon, 2021<\/IssuingAuthority>/
      );
    }

    for (const job of resume.jobs) {
      assert.ok(txt.includes(job.company), job.company);
      assert.ok(txt.includes(job.bullets[0].split(/\s+/).slice(0, 6).join(" ")), job.company);
    }
  });
}

test("executive PDF preserves source text in reading order", () => {
  // Record the drawing calls without a browser or a network dependency.
  const lines = [];
  class RecordingPDF {
    internal = { write() {} };
    setProperties() {}
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setDrawColor() {}
    setLineWidth() {}
    line() {}
    addPage() {}
    save() {}
    splitTextToSize(text) { return [text]; }
    text(text) { if (text !== "-") lines.push(text); }
  }
  const browser = {
    window: { jspdf: { jsPDF: RecordingPDF } },
    document: { querySelector: () => null }
  };
  vm.runInNewContext(source, browser);
  browser.window.ResumeExport.downloadPDF(data);

  const { name, email, phone, location, linkedin } = data.meta;
  assert.deepEqual(lines.slice(0, 3), [
    name, "Vice President, Software Engineering", [email, phone, location, linkedin].join(" | ")
  ]);
  const headings = ["SUMMARY", "EXPERIENCE", "SKILLS", "EDUCATION", "CERTIFICATIONS", "AI PRACTICE"];
  assert.deepEqual(lines.filter(text => headings.includes(text)), headings);
  assert.deepEqual(lines.slice(4, lines.indexOf("EXPERIENCE")), data.summary.split("\n\n"));

  let start = lines.indexOf("EXPERIENCE") + 1;
  for (const job of data.experience) {
    const tags = "Technologies: " + job.tags.join(", ");
    const end = lines.indexOf(tags, start);
    assert.ok(end > start, tags);
    if (job.collapsed) {
      const periods = lines.slice(start, end).filter(line => /^[A-Z][a-z]{2} \d{4} - /.test(line));
      assert.equal(periods.length, job.bullets.length);
    } else {
      assert.deepEqual(lines.slice(start, end), [
        job.company, job.title, job.period,
        ...job.bullets.map(text => text.replace(/^## /, ""))
      ]);
    }
    start = end + 1;
  }
  assert.equal(lines[start], "SKILLS");
  assert.deepEqual(lines.slice(start + 1, lines.indexOf("EDUCATION")),
    data.skills.flatMap(group => [group.category, group.items.join(", ")]));
  assert.equal(lines[lines.indexOf("EDUCATION") + 1], "BS, Computer Engineering, UNE, Caracas, Venezuela, 1994");
  assert.deepEqual(lines.slice(lines.indexOf("AI PRACTICE") + 1),
    [data.aiPractitioner.intro, ...data.aiPractitioner.bullets]);
  assert.doesNotMatch(lines.join("\n"), /[→–—]|resistance-instituting|test-it is working/);
});
