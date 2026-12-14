# Portfolio paths and selected outcomes

`portfolio-content.js` accepts two optional top-level arrays in `portfolio-content.json`. This example uses a subset of the registry URLs.

```json
{
  "caseStudyGroups": [
    {
      "title": "Build Leaders",
      "cards": ["case-study-leadership-maturation-arc.html"]
    },
    {
      "title": "Build Organizations",
      "cards": ["case-study-operating-model-transformation.html"]
    },
    {
      "title": "Build Platforms",
      "cards": ["case-study-platform-initiative.html"]
    },
    {
      "title": "Build What Comes Next",
      "cards": ["case-study-agent-multiplied-delivery.html"],
      "umbrella": {
        "title": "AI Engineering Practice",
        "tagline": "How engineering teams define, direct, and validate AI-assisted work.",
        "members": [
          "case-study-ai-development-framework.html",
          "case-study-ai-native-pdlc.html",
          "case-study-definition-pipeline.html",
          "case-study-advr-cycle.html"
        ]
      }
    }
  ],
  "selectedOutcomes": [
    {
      "value": "Approximately 43%",
      "label": "Reduction in support-incident rework",
      "timeframe": "Year over year in an earlier application development leadership role",
      "context": "Guillermo Salas established an integrated intake, definition, alignment, and assignment process in that role."
    }
  ]
}
```

## Rendering rules

- Give each path a `title`. `cards` lists canonical URLs from `caseStudyCards`. An optional `umbrella` supplies a `title`, `tagline`, and `members` array of canonical URLs. An umbrella can assign a URL through `members` alone.
- The loader applies the existing `variants` filter first. Paths follow the JSON array order. Regular cards and umbrella links each follow registry order within the path. The first path that assigns a URL owns it. If that path lists a URL in both places, the umbrella owns it.
- Unknown URLs are ignored. Visible unassigned cards appear once under **More case studies**. Empty paths and umbrellas are omitted. Without a nonempty `caseStudyGroups` array, the existing flat grid renders.
- Umbrella links use the registry titles and taglines, with the same Cipher/Ember URL suffix handling as standard cards.
- Outcome items use nonempty display strings for `value`, `label`, and `timeframe`. Use the optional `context` string for attribution or qualification. Items missing a required value are skipped. The outcome in the example comes from the earlier application development leadership entry in `resume-content.json`.

## Page integration

1. Add the groups and selected outcomes to the shared JSON, then synchronize the `portfolio-data` mirrors in Herald, Cipher, Ember, Apex, and Nova so both fetch and embedded fallback render the same content.
2. Keep each variant's existing `data-pc="cards"` grid to host the paths. Assign every registry URL to a path or its umbrella to avoid showing **More case studies**.
3. Place an initially hidden hook in the desired top-level band position, as a sibling of the case-studies section. Use the page's lowercase variant in place of `herald` below. The loader reveals the band once it has valid outcomes.

   ```html
   <div data-pc="outcomes" data-pc-variant="herald" hidden></div>
   ```

4. Verify the integrated pages with `npm test` and `node scripts/validate-mirrors.mjs`.
