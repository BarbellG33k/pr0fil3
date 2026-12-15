/*
 * resume-export.js - shared ATS-optimized export generators for the resume pages.
 *
 * Exposes window.ResumeExport with:
 *   downloadPDF(data, opts)  - linear, single-column, parser-friendly PDF (jsPDF)
 *   downloadTXT(data, opts)  - plain-text resume with explicit section markers
 *   downloadXML(data, opts)  - HR-XML Resume (2.5 subset) document
 *
 * opts: { variant: 'executive' | 'builder' }
 *
 * PDF and browser print retain source punctuation and job subheadings.
 * TXT and XML omit editorial subheadings and normalize Workday-sensitive
 * characters. All formats expand early career into real employment records.
 */
window.ResumeExport = (function () {
  'use strict';

  // -- Normalization ----------------------------------------------------------

  function flattenTechnicalRange(technicalRange) {
    return [{
      category: 'Technical Range',
      items: technicalRange.flatMap(g => g.split(',').map(s => s.trim()))
    }];
  }

  function achievementBullets(bullets) {
    return bullets.filter(b => !b.startsWith('##'));
  }

  function expandEarlyCareer(jobs) {
    return jobs.flatMap(job => {
      if (job.company !== 'Early Career') {
        return [{ ...job, careerStage: 'current' }];
      }

      return job.bullets.map(line => {
        const match = line.match(/^(.+) \(([^()]+)\): (.+)$/);
        const identity = match && match[1].match(
          /^(.+?), ((?:Software|Senior|Manager|Integration|\.NET|Technical).+)$/
        );
        if (!match || !identity) {
          return {
            company: job.company,
            title: job.title,
            period: job.period,
            careerStage: 'early',
            bullets: [line]
          };
        }
        return {
          company: identity[1],
          title: identity[2],
          period: match[2],
          careerStage: 'early',
          bullets: [match[3]]
        };
      });
    });
  }

  function workdaySafeText(value) {
    return String(value)
      .replace(/\s*->\s*/g, ' to ')
      .replace(/\s*<-\s*/g, ' from ')
      .replace(/\s*\/\s*/g, ' and ')
      .replace(/[\[\]{}]/g, '')
      .replace(/</g, ' less than ')
      .replace(/>/g, ' greater than ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripTitleCommas(value) {
    return workdaySafeText(value).replace(/,\s*/g, ' ');
  }

  function sanitizeAtsResume(r) {
    const safe = workdaySafeText;
    return Object.assign({}, r, {
      headline: safe(r.headline),
      summary: safe(r.summary),
      earlyCareer: r.earlyCareer && { tags: r.earlyCareer.tags.map(safe) },
      jobs: r.jobs.map(job => Object.assign({}, job, {
        company: safe(job.company),
        title: stripTitleCommas(job.title),
        tags: (job.tags || []).map(safe),
        bullets: achievementBullets(job.bullets).map(safe)
      })),
      skills: r.skills.map(group => ({
        category: safe(group.category),
        items: group.items.map(safe)
      })),
      education: r.education.map(item => ({
        degree: safe(item.degree),
        institution: safe(item.institution),
        location: safe(item.location),
        year: safe(item.year)
      })),
      certGroups: r.certGroups.map(group => Object.assign({}, group, {
        label: safe(group.label),
        items: group.items.map(safe)
      })),
      extra: !r.extra ? null : {
        title: safe(r.extra.title),
        intro: r.extra.intro ? safe(r.extra.intro) : null,
        bullets: (r.extra.bullets || []).map(safe),
        blocks: (r.extra.blocks || []).map(([label, text]) => [safe(label), safe(text)]),
        note: r.extra.note ? safe(r.extra.note) : null
      }
    });
  }

  function normalize(data, variant) {
    return sanitizeAtsResume(prepare(data, variant));
  }

  function prepare(data, variant = 'executive') {
    const m = data.meta;
    const base = {
      name: m.name,
      contact: [m.email, m.phone, m.location, m.linkedin],
      linkedinUrl: m.linkedinUrl,
      education: data.education || [],
      credentialSources: data.credentialSources || []
    };

    if (variant === 'builder') {
      const b = data.builderResume;
      return Object.assign(base, {
        variant,
        fileBase: 'Guillermo_Salas_Resume_Builder',
        headline: b.headline || m.title,
        summary: b.summary,
        jobs: expandEarlyCareer(b.experience),
        skills: flattenTechnicalRange(b.skills.technicalRange),
        // Builder credentials already carry the issuer inside each item;
        // group labels ("Current", "Historical / Legacy") are safe as
        // subheadings - they cannot read as employers.
        certGroups: [
          { label: 'Current', items: b.skills.current, inlineIssuer: false },
          { label: 'Historical / Legacy', items: b.skills.historicalLegacy, inlineIssuer: false }
        ],
        extra: b.technicalPractice ? {
          title: 'Technical Practice',
          blocks: [
            ['Foundation', b.technicalPractice.foundation],
            ['Cloud Evolution', b.technicalPractice.cloudEvolution],
            ['Current Practice', b.technicalPractice.currentPractice]
          ],
          note: b.executiveScaleNote || null
        } : null
      });
    }

    return Object.assign(base, {
      variant: 'executive',
      fileBase: 'Guillermo_Salas_Resume',
      headline: m.title,
      summary: data.summary,
      jobs: expandEarlyCareer(data.experience),
      earlyCareer: data.experience.find(job => job.company === 'Early Career'),
      skills: data.skills,
      // Executive certs are grouped by issuer (Microsoft, Oracle, ...).
      // Issuer names must be inlined per line, never on their own line.
      certGroups: data.certifications.map(c => ({
        label: c.issuer, items: c.items, inlineIssuer: true
      })),
      extra: data.aiPractitioner ? {
        title: 'AI Practice',
        intro: data.aiPractitioner.intro || null,
        bullets: data.aiPractitioner.bullets || []
      } : null
    });
  }

  function educationLine(e) {
    return [e.degree, e.institution, e.location, e.year].join(', ');
  }

  function certLine(group, item) {
    return group.inlineIssuer ? item + ' - ' + group.label : item;
  }

  // -- Plain text helpers -----------------------------------------------------

  function sectionTXT(title) {
    return ['', title.toUpperCase(), '='.repeat(title.length), ''];
  }

  function formatPhone(phone) {
    const digits = String(phone).replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('1')) {
      return '(' + digits.slice(1, 4) + ') ' + digits.slice(4, 7) + '-' + digits.slice(7);
    }
    if (digits.length === 10) {
      return '(' + digits.slice(0, 3) + ') ' + digits.slice(3, 6) + '-' + digits.slice(6);
    }
    return phone;
  }

  function buildTXT(r) {
    const out = [];
    out.push(r.name);
    out.push(r.headline);
    const contact = r.contact.slice();
    if (contact[1]) contact[1] = formatPhone(contact[1]);
    out.push(contact.join(' | '));

    out.push(...sectionTXT('Summary'));
    out.push(r.summary);

    out.push(...sectionTXT('Experience'));
    let careerStage = 'current';
    r.jobs.forEach((j, i) => {
      if (j.careerStage === 'early' && careerStage !== 'early') {
        out.push(...sectionTXT('Early Career'));
        careerStage = 'early';
      } else if (i > 0) {
        out.push('');
      }
      out.push(j.company, j.title, j.period);
      j.bullets.forEach(b => {
        out.push('  - ' + b);
      });
      if (j.tags?.length) out.push('Technologies: ' + j.tags.join(', '));
    });
    if (r.earlyCareer?.tags.length) out.push('Technologies: ' + r.earlyCareer.tags.join(', '));

    out.push(...sectionTXT('Skills'));
    r.skills.forEach(sg => {
      out.push('  ' + sg.category + ': ' + sg.items.join(', '));
      out.push('');
    });
    if (out[out.length - 1] === '') out.pop();

    if (r.education.length) {
      out.push(...sectionTXT('Education'));
      r.education.forEach(e => {
        out.push(educationLine(e));
      });
    }

    out.push(...sectionTXT('Certifications'));
    r.certGroups.forEach((g, gi) => {
      if (gi > 0 && !g.inlineIssuer) out.push('');
      if (!g.inlineIssuer && r.certGroups.length > 1) out.push(g.label + ':');
      g.items.forEach(item => {
        out.push('  - ' + certLine(g, item));
      });
    });
    (r.credentialSources || []).forEach(x => out.push('  ' + x.label + ': ' + x.url));

    if (r.extra) {
      out.push(...sectionTXT(r.extra.title));
      if (r.extra.intro) {
        out.push(r.extra.intro);
        out.push('');
      }
      (r.extra.bullets || []).forEach(b => {
        out.push('  - ' + b);
      });
      (r.extra.blocks || []).forEach(([label, text], i) => {
        if (i > 0 || r.extra.intro) out.push('');
        out.push(label + ':');
        out.push('  ' + text);
      });
      if (r.extra.note) {
        out.push('');
        out.push('Executive Scale:');
        out.push('  ' + r.extra.note);
      }
    }

    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  // -- HR-XML -----------------------------------------------------------------

  function xe(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const MONTHS = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
  };

  // "Mar 2023 - Present" -> { startText, endText, startYM, endYM }
  function parsePeriod(period) {
    const parts = String(period).split(/\s+-\s+/);
    const mk = (raw) => {
      const t = (raw || '').trim();
      const m = t.match(/^([A-Za-z]{3})\.?[a-z]*\s+(\d{4})$/);
      return { text: t, ym: m ? m[2] + '-' + (MONTHS[m[1].toLowerCase().slice(0, 3)] || '') : null };
    };
    return { start: mk(parts[0]), end: mk(parts.slice(1).join(' - ')) };
  }

  function jobDescriptionXML(bullets) {
    return bullets.map(b => '- ' + b).join('\n');
  }

  function buildXML(r) {
    let x = '';
    x += '<?xml version="1.0" encoding="UTF-8"?>\n';
    x += '<Resume xml:lang="en" xmlns="http://ns.hr-xml.org/2007-04-15">\n';
    x += '  <StructuredXMLResume>\n';

    // Contact
    x += '    <ContactInfo>\n';
    x += '      <PersonName><FormattedName>' + xe(r.name) + '</FormattedName></PersonName>\n';
    x += '      <ContactMethod>\n';
    x += '        <Telephone><FormattedNumber>' + xe(r.contact[1]) + '</FormattedNumber></Telephone>\n';
    x += '        <InternetEmailAddress>' + xe(r.contact[0]) + '</InternetEmailAddress>\n';
    x += '        <PostalAddress><CountryCode>US</CountryCode><Municipality>' + xe(r.contact[2]) + '</Municipality></PostalAddress>\n';
    if (r.linkedinUrl) {
      x += '        <InternetWebAddress>' + xe(r.linkedinUrl) + '</InternetWebAddress>\n';
    }
    x += '      </ContactMethod>\n';
    x += '    </ContactInfo>\n';

    x += '    <Objective>' + xe(r.summary) + '</Objective>\n';
    x += '    <PositionTitle>' + xe(r.headline) + '</PositionTitle>\n';

    // Employment
    x += '    <EmploymentHistory>\n';
    r.jobs.forEach(j => {
      const p = parsePeriod(j.period);
      x += '      <EmployerOrg>\n';
      x += '        <EmployerOrgName>' + xe(j.company) + '</EmployerOrgName>\n';
      x += '        <PositionHistory positionType="directHire">\n';
      x += '          <PositionTitle>' + xe(j.title) + '</PositionTitle>\n';
      x += '          <StartDate><StringDate>' + xe(p.start.text) + '</StringDate>' +
        (p.start.ym ? '<YearMonth>' + p.start.ym + '</YearMonth>' : '') + '</StartDate>\n';
      if (p.end.text) {
        x += '          <EndDate><StringDate>' + xe(p.end.text) + '</StringDate>' +
          (p.end.ym ? '<YearMonth>' + p.end.ym + '</YearMonth>' : '') + '</EndDate>\n';
      }
      if (j.tags && j.tags.length) {
        x += '          <PositionClassification>' + xe(j.tags.join(', ')) + '</PositionClassification>\n';
      }
      x += '          <Description>' + xe(jobDescriptionXML(j.bullets)) + '</Description>\n';
      x += '        </PositionHistory>\n';
      x += '      </EmployerOrg>\n';
    });
    x += '    </EmploymentHistory>\n';

    // Education
    if (r.education.length) {
      x += '    <EducationHistory>\n';
      r.education.forEach(e => {
        x += '      <SchoolOrInstitution>\n';
        x += '        <School><SchoolName>' + xe(e.institution) + '</SchoolName></School>\n';
        x += '        <Degree degreeType="bachelors">\n';
        x += '          <DegreeName>' + xe(e.degree) + '</DegreeName>\n';
        x += '          <EndDate><StringDate>' + xe(e.year) + '</StringDate></EndDate>\n';
        x += '          <Comments>' + xe(e.location) + '</Comments>\n';
        x += '        </Degree>\n';
        x += '      </SchoolOrInstitution>\n';
      });
      x += '    </EducationHistory>\n';
    }

    // Certifications
    x += '    <LicensesAndCertifications>\n';
    r.certGroups.forEach(g => {
      g.items.forEach(item => {
        let name = item, authority = g.inlineIssuer ? g.label : g.label;
        if (!g.inlineIssuer) {
          // Builder items carry the issuer in parentheses, optionally followed
          // by a legacy-status qualifier that remains part of the credential name.
          const m = item.match(/^(.*)\s*\(([^()]+)\)(\s*-\s*legacy.*)?$/);
          if (m) {
            name = (m[1].trimEnd() + (m[3] || '')).replace(/[,\s]+$/, '');
            authority = m[2];
          }
        }
        x += '      <LicenseOrCertification>\n';
        x += '        <Name>' + xe(name) + '</Name>\n';
        x += '        <IssuingAuthority>' + xe(authority) + '</IssuingAuthority>\n';
        x += '      </LicenseOrCertification>\n';
      });
    });
    x += '    </LicensesAndCertifications>\n';

    // Skills
    x += '    <Qualifications>\n';
    r.skills.forEach(sg => {
      sg.items.forEach(item => {
        x += '      <Competency name="' + xe(item) + '" description="' + xe(sg.category) + '"/>\n';
      });
    });
    x += '    </Qualifications>\n';

    x += '  </StructuredXMLResume>\n';

    // Anything non-standard (AI practice record / technical practice narrative)
    // goes to UserArea rather than being dropped.
    if (r.extra) {
      x += '  <UserArea>\n';
      x += '    <AdditionalSection title="' + xe(r.extra.title) + '">\n';
      if (r.extra.intro) x += '      <Introduction>' + xe(r.extra.intro) + '</Introduction>\n';
      (r.extra.bullets || []).forEach(b => {
        x += '      <Item>' + xe(b) + '</Item>\n';
      });
      (r.extra.blocks || []).forEach(([label, text]) => {
        x += '      <Block label="' + xe(label) + '">' + xe(text) + '</Block>\n';
      });
      if (r.extra.note) x += '      <Block label="Executive Scale">' + xe(r.extra.note) + '</Block>\n';
      x += '    </AdditionalSection>\n';
      x += '  </UserArea>\n';
    }

    x += '</Resume>\n';
    return x;
  }

  // -- PDF (ATS-optimized, linear layout) -------------------------------------

  function buildPDF(r) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'letter', putOnlyUsedFonts: true });
    doc.setProperties({
      title: r.name + ' - Resume',
      author: r.name,
      subject: r.headline
    });

    const PW = 612, PH = 792;
    const ML = 48, MR = 48, MT = 38, MB = 38;
    const BODY_W = PW - ML - MR;
    const BULLET_INDENT = 12;

    // Grayscale only - maximum parser and print compatibility.
    const INK = '#111111', INKL = '#333333', RULE = '#999999';
    const h2r = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const tc = h => doc.setTextColor(...h2r(h));
    const dc = h => doc.setDrawColor(...h2r(h));

    let y = MT;
    const newPage = () => { doc.addPage(); y = MT; };
    const need = h => { if (y + h > PH - MB) newPage(); };
    const actualTextHex = text => {
      let hex = 'FEFF';
      for (let i = 0; i < text.length; i++) {
        hex += text.charCodeAt(i).toString(16).padStart(4, '0');
      }
      return hex.toUpperCase();
    };
    const withActualText = (text, draw) => {
      doc.internal.write('/Span <</ActualText <' + actualTextHex(text) + '>>> BDC');
      draw();
      doc.internal.write('EMC');
    };

    // Measure with the same font and width used for drawing. Keep headings
    // with the following content and never split an achievement or skill list.
    const blocks = [];
    function paragraph(text, options = {}) {
      const { size = 10, bold = false, bullet = false, before = 0, after = 2,
        keepNext = false, rule = false, color = INKL } = options;
      const style = bold ? 'bold' : 'normal';
      const indent = bullet ? BULLET_INDENT : 0;
      const lineH = size * 1.27;
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, BODY_W - indent);
      const height = before + lines.length * lineH + after;
      blocks.push({
        height, keepNext,
        draw() {
          y += before;
          doc.setFont('helvetica', style);
          doc.setFontSize(size);
          tc(color);
          withActualText((bullet ? '- ' : '') + text, () => {
            if (bullet) doc.text('-', ML, y + size);
            lines.forEach((line, i) => doc.text(line, ML + indent, y + size + i * lineH));
          });
          y += lines.length * lineH;
          if (rule) {
            dc(RULE);
            doc.setLineWidth(0.65);
            doc.line(ML, y + 2, PW - MR, y + 2);
          }
          y += after;
        }
      });
    }

    function heading(text) {
      paragraph(text.toUpperCase(), {
        size: 11, bold: true, color: INK, before: 9, after: 7, rule: true, keepNext: true
      });
    }

    function technologies(tags) {
      if (tags?.length) paragraph('Technologies: ' + tags.join(', '), { size: 9.5, before: 2 });
    }

    paragraph(r.name, { size: 20, bold: true, color: INK });
    paragraph(r.headline, { size: 12, bold: true });
    paragraph(r.contact.join(' | '), { size: 9 });

    heading('Summary');
    r.summary.split(/\n\n+/).forEach(p => paragraph(p, { after: 5 }));

    heading('Experience');
    r.jobs.forEach((job, index) => {
      const firstEarly = job.careerStage === 'early' && r.jobs[index - 1]?.careerStage !== 'early';
      const lastEarly = job.careerStage === 'early' && r.jobs[index + 1]?.careerStage !== 'early';
      if (firstEarly) paragraph(r.earlyCareer.company, { bold: true, before: 8, keepNext: true });
      paragraph(job.company, { size: 11, bold: true, color: INK, before: index && !firstEarly ? 9 : 0, keepNext: true });
      paragraph(job.title, { bold: true, keepNext: true });
      paragraph(job.period, { size: 9.5, after: 4, keepNext: true });
      // Early-career tags describe the group as a whole, not each separate employer.
      const tags = lastEarly ? r.earlyCareer.tags : job.tags;
      job.bullets.forEach((text, i) => {
        if (text.startsWith('##')) {
          paragraph(text.slice(2).trim(), { bold: true, before: 3, keepNext: true });
        } else {
          paragraph(text, { bullet: true, keepNext: !!tags?.length && i === job.bullets.length - 1 });
        }
      });
      technologies(tags);
    });

    heading('Skills');
    r.skills.forEach(group => {
      paragraph(group.category, { bold: true, before: 4, keepNext: true });
      paragraph(group.items.join(', '));
    });

    if (r.education.length) {
      heading('Education');
      r.education.forEach(e => paragraph(educationLine(e)));
    }

    heading('Certifications');
    r.certGroups.forEach(group => {
      if (!group.inlineIssuer) paragraph(group.label, { bold: true, keepNext: true });
      group.items.forEach(item => paragraph(certLine(group, item), { bullet: true }));
    });
    (r.credentialSources || []).forEach(x => paragraph(x.label + ': ' + x.url));

    if (r.extra) {
      heading(r.extra.title);
      if (r.extra.intro) paragraph(r.extra.intro, { after: 5 });
      r.extra.bullets?.forEach(text => paragraph(text, { bullet: true }));
      r.extra.blocks?.forEach(([label, text]) => {
        paragraph(label, { bold: true, keepNext: true });
        paragraph(text);
      });
      if (r.extra.note) paragraph(r.extra.note);
    }

    for (let i = 0; i < blocks.length;) {
      let end = i;
      let height = blocks[i].height;
      while (blocks[end].keepNext && end + 1 < blocks.length) height += blocks[++end].height;
      need(height);
      while (i <= end) blocks[i++].draw();
    }

    return doc;
  }

  // -- Download plumbing ------------------------------------------------------

  function saveBlob(content, mime, filename) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function withButton(btn, busyLabel, fn) {
    const label = btn ? btn.textContent : null;
    if (btn) { btn.disabled = true; btn.textContent = busyLabel; }
    try { fn(); } catch (err) {
      console.error('Resume export failed:', err);
      alert('Export failed. Use "Print" as a fallback.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  return {
    prepare,
    educationLine,
    downloadPDF(data, opts) {
      if (!data) return;
      const r = prepare(data, opts?.variant);
      const btn = document.querySelector('#toolbar .btn-primary');
      withButton(btn, 'Generating...', () => {
        buildPDF(r).save(r.fileBase + '.pdf');
      });
    },
    downloadTXT(data, opts) {
      if (!data) return;
      const r = normalize(data, opts?.variant);
      saveBlob(buildTXT(r), 'text/plain;charset=utf-8', r.fileBase + '.txt');
    },
    downloadXML(data, opts) {
      if (!data) return;
      const r = normalize(data, opts?.variant);
      saveBlob(buildXML(r), 'application/xml;charset=utf-8', r.fileBase + '.xml');
    },
    _test: { normalize, buildTXT, buildXML }
  };
})();
