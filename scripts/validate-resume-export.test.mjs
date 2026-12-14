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
  test(`${variant} exports follow source edits instead of fixed copy`, () => {
    const edited = structuredClone(data);
    const marker = `SOURCE-EDIT-${variant}-7f3a91`;
    const jobs = variant === "executive" ? edited.experience : edited.builderResume.experience;
    if (variant === "executive") edited.summary = `Edited executive summary ${marker}`;
    else edited.builderResume.summary = `Edited builder summary ${marker}`;
    jobs[0].title = `Edited role ${marker}`;
    const bullet = jobs[0].bullets.findIndex(item => !item.startsWith("## "));
    assert.ok(bullet >= 0, "editable source bullet");
    jobs[0].bullets[bullet] = `${jobs[0].bullets[bullet]} ${marker}`;

    const resume = normalize(edited, variant);
    const txt = buildTXT(resume);
    const xml = buildXML(resume);
    assert.ok(resume.summary.includes(marker), "edited source summary reaches normalized data");
    assert.ok(resume.jobs[0].title.includes(marker), "edited source title reaches normalized data");
    assert.ok(resume.jobs[0].bullets.some(item => item.includes(marker)), "edited source bullet reaches normalized data");
    assert.ok(txt.includes(marker), "edited source reaches TXT");
    assert.ok(xml.includes(marker), "edited source reaches XML");
  });
}

function sectionBetween(text, start, end) {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${start} and ${end} sections`);
  return text.slice(from + start.length, to);
}

function compact(text) {
  return text.replace(/\s+/g, " ");
}

function xmlJobBlocks(xml) {
  return [...xml.matchAll(/<EmployerOrg>\s*<EmployerOrgName>([\s\S]*?)<\/EmployerOrgName>([\s\S]*?)<\/EmployerOrg>/g)]
    .map((match) => ({ company: match[1], body: match[2] }));
}

function xmlText(text) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

function expectedAtsText(text) {
  return text
    .replace(/\s*->\s*/g, " to ")
    .replace(/\s*<-\s*/g, " from ")
    .replace(/\s*\/\s*/g, " and ")
    .replace(/[\[\]{}]/g, "")
    .replace(/</g, " less than ")
    .replace(/>/g, " greater than ")
    .replace(/\s+/g, " ")
    .trim();
}

for (const variant of ["executive", "builder"]) {
  test(`${variant} ATS normalization preserves complete, safe resume data`, () => {
    const resume = normalize(data, variant);
    const sourceJobs = variant === "executive" ? data.experience : data.builderResume.experience;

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

    for (const [index, sourceJob] of sourceJobs.entries()) {
      const jobs = sourceJob.collapsed
        ? resume.jobs.filter(job => job.careerStage === "early")
        : [resume.jobs[index]];
      assert.ok(jobs.length > 0, `${variant} job ${index} has an export record`);
      for (const job of jobs) {
        assert.ok(job.company && job.title && job.period, `${variant} job ${index} identity`);
        assert.equal(job.careerStage, sourceJob.collapsed ? "early" : "current");
      }
      if (sourceJob.collapsed) {
        const exported = compact(jobs.flatMap(job => job.bullets).join(" "));
        for (const bullet of sourceJob.bullets) {
          const detail = expectedAtsText(bullet.replace(/^[^:]+: /, ""));
          assert.ok(exported.includes(compact(detail)), bullet);
        }
      } else {
        const job = jobs[0];
        assert.equal(job.company, sourceJob.company, `${variant} job ${index} company`);
        assert.equal(compact(job.title), compact(sourceJob.title.replace(/,\s*/g, " ")), `${variant} job ${index} title`);
        assert.equal(job.period, sourceJob.period, `${variant} job ${index} period`);
        const expectedBullets = sourceJob.bullets
          .filter(bullet => !bullet.startsWith("## "))
          .map(bullet => expectedAtsText(bullet));
        assert.deepEqual(job.bullets, expectedBullets, `${variant} job ${index} bullets`);
      }
    }
  });

  test(`${variant} ATS text and XML preserve job descriptions`, () => {
    const resume = normalize(data, variant);
    const txt = buildTXT(resume);
    const xml = buildXML(resume);

    assert.match(txt, /EDUCATION\n=+/);
    assert.ok(xml.includes("<EducationHistory>"));
    const xmlJobs = xmlJobBlocks(xml);
    assert.equal((xml.match(/<EmployerOrg>/g) || []).length, resume.jobs.length);
    assert.equal((xml.match(/<Description>/g) || []).length, resume.jobs.length);
    assert.deepEqual(xmlJobs.map(job => xmlText(job.company)), resume.jobs.map(job => job.company));
    assert.equal(txt.includes("##"), false);
    assert.equal(xml.includes("##"), false);
    assert.equal(
      txt.includes("EARLY CAREER"),
      resume.jobs.some(job => job.careerStage === "early")
    );
    assert.equal(txt.includes("EARLY CAREER EXPERIENCE"), false);

    for (const [index, job] of resume.jobs.entries()) {
      assert.ok(txt.includes(job.company), job.company);
      const description = xmlJobs[index].body.match(/<Description>([\s\S]*?)<\/Description>/)?.[1] || "";
      for (const bullet of job.bullets) {
        assert.ok(xmlText(description).includes(bullet), `${job.company}: ${bullet}`);
      }
    }
    const extraTitle = resume.extra?.title?.toUpperCase();
    const certSection = sectionBetween(txt, "CERTIFICATIONS", extraTitle);
    for (const group of resume.certGroups) {
      for (const item of group.items) assert.ok(compact(certSection).includes(compact(item)), item);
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

  const { name, title, email, phone, location, linkedin } = data.meta;
  assert.deepEqual(lines.slice(0, 3), [
    name, title, [email, phone, location, linkedin].join(" | ")
  ]);
  const headings = [
    "SUMMARY", "EXPERIENCE", "SKILLS",
    ...(data.education?.length ? ["EDUCATION"] : []),
    "CERTIFICATIONS",
    ...(data.aiPractitioner ? ["AI PRACTICE"] : []),
  ];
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
  const education = data.education[0];
  assert.equal(
    lines[lines.indexOf("EDUCATION") + 1],
    [education.degree, education.institution, education.location, education.year].join(", ")
  );
  if (data.aiPractitioner) {
    assert.deepEqual(lines.slice(lines.indexOf("AI PRACTICE") + 1),
      [data.aiPractitioner.intro, ...data.aiPractitioner.bullets]);
  }
});
