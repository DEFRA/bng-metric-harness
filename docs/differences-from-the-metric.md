## Differences from the metric

The service and Defra's Statutory Biodiversity Metric spreadsheet should give
the same answers for the same site. Where they don't, and we know why, the
difference is listed here, so anyone who sees one can look it up rather than
report it as a bug.

This page is for anyone comparing what the service shows with the metric
spreadsheet: testers, ecologists, product and support. That includes the
spreadsheet a customer downloads from their project, which is the metric as
Defra publishes it, with the site's data filled in.

The comparison that finds these differences is `npm run compare:metric` (see
[Comparing the service with the metric](compare-metric.md)). It reports every
difference it finds and leads with any that isn't explained. With
`-- --fail-on-unexplained`, which CI passes, an unexplained difference also
fails it.

### Kinds of difference

| Kind | What it means | Will it go away? |
| --- | --- | --- |
| [Deliberate fixes to the metric](#deliberate-fixes-to-the-metric) | The metric has a mistake and the service doesn't copy it. | Only if Defra fixes the metric. |
| [Not implemented yet](#not-implemented-yet) | The metric does something the service doesn't do yet. | Yes, when the service does it. |
| [Invalid data the service accepts](#invalid-data-the-service-accepts) | The data is invalid. The metric gives no meaningful answer, and the service doesn't refuse the data yet. | Yes, when the service refuses it. |
| [Features saved Incomplete](#features-saved-incomplete) | The service accepts the feature on purpose, saves it Incomplete and prices it at zero. The metric prices nothing. | No, it's by design. |

### Adding a difference

Add it under its kind as a `####` heading that says what someone will see, so
the link to it explains itself. Then use the same sections as the entries
already there:

- **What you'll see**: the difference as a user meets it, on which page and
  in which part of the spreadsheet.
- **Where it comes from**: the sheet and cell, or the rule.
- **What the metric does** and **what the service does**, in plain English.
- **Why**: the guidance or decision behind the service's behaviour, with the
  ticket.
- **When it happens**: every condition that has to be true.
- **Example**: a file in `example-files/` that shows it, with its figures.
- **Where it lives in the code**, so the entry can be checked against it.

Remove an entry when the difference goes away, for example because Defra
fixes the metric or the service implements what was missing.

---

### Deliberate fixes to the metric

The service calculates these as the guidance says, not as the metric
spreadsheet does. The spreadsheets in the harness's scenario corpus have the
same fix written into them (bng-library's `METRIC_CORRECTIONS`), so the
comparison doesn't report them as differences. The spreadsheet a customer
downloads does **not**: it is the metric exactly as Defra publishes it, so
that is where these differences show.

#### Low distinctiveness area habitats: Met on the page, Not met in the download

**What you'll see.** On the area habitats trading summary, the service says
the Low distinctiveness row is **Met**. The downloaded metric spreadsheet says
**Not met** for the same site. Hedgerows and watercourses aren't affected.

**Where it comes from.** One cell in the metric: **Trading Summary Area
Habitats `K91`**, labelled "Cumulative surplus of units". It works out how
many spare units from Medium distinctiveness habitats are left over to make up
for losses of Low distinctiveness habitats. It feeds `K123`, `K125` and the
Low verdict in `G8`.

**What the metric does.** The trading rules say that a lost Medium habitat
must be replaced by a Medium habitat of the same broad habitat type, or by a
higher-distinctiveness habitat of any type. Spare grassland can't make up for
lost woodland. `K91` (`K90+K88`) takes all the Medium gains, subtracts all the
Medium losses (after any High or Very High surplus has covered them) and
offers only what's left to the Low row. `K88` is the Medium surplus; `K90` is
the higher-distinctiveness surplus less the Medium deficit, which is negative
when the higher surplus doesn't cover it. In effect it uses the spare
grassland to cover the lost woodland, which is the swap the rules forbid.

The metric already marks the Medium row Not met because the woodland wasn't
replaced. It then also shrinks the spare units offered to the Low row because
of the same loss, so **the one loss counts against the site twice**.

**What the service does.** It counts the loss once. The Medium row fails
because the woodland wasn't replaced. The spare grassland units are offered
to the Low row in full, because the rules do let them make up for Low losses,
together with any High or Very High surplus left once the Medium losses have
been covered. As a formula, that's `IF(K90>0,K90,0)+K88`.

**Why.** We judged the metric's formula to be a mistake and fixed it on
purpose (BMD-993, AC7). The trading rules are in table 3 of the
[metric user guide's rules and principles](../reference/metric-user-guide/03-rules-and-principles.md).
The metric's own hedgerow trading summary does the same sum as the service
(`I31`), which suggests the area sheet is the odd one out.

**Which way it goes.** The metric is only ever stricter than the service
here, never more lenient. `K91` can only reduce the units offered to the Low
row. So the metric can say Not met where the service says Met, but never the
other way round.

**When it happens.** All of these must be true:

1. It's an area habitat site.
2. At least one Medium broad habitat type loses units overall.
3. The site loses some Low habitat units.
4. The Medium gains are big enough to cover the Low losses on their own, but
   not once the Medium losses have been taken off first. Any High or Very
   High surplus counts towards covering the Medium losses before they are
   taken off.

It's common. 17 of the 24 valid post-intervention BNG Service example files
(`example-files/service-template/valid/`) show it.

**Example.** In `example-files/service-template/valid/watercourse-enhancement-unit-loss.gpkg`,
Medium habitats gain 20.53 units and lose 56.27 in other broad habitat types,
and Low habitats lose 0.82. Both the service and the metric mark the Medium
row Not met. The metric's `K91` subtracts the 56.27 from the 20.53, leaves
nothing for the Low row and marks it Not met. The service keeps the 20.53
spare, uses it to cover the 0.82 and marks the Low row Met. The site fails
overall either way, because the Medium row fails.

**Where it lives in the code.**

| What | Where |
| --- | --- |
| The service's figure for the Low row (`low.cumulativeAvailability`) | bng-library `src/metric/area-trading-rules.mjs` (`calculateAreaHabitatTradingRules`) |
| The service's Met / Not met verdicts | bng-library `src/metric/area-trading-rules-statuses.mjs`, called by the backend's `src/utilities/project/area-trading-rule-statuses.js` |
| The fix written into the corpus spreadsheets | bng-library `src/workbook-writer/corrections.mjs`; the published and corrected formulas are listed in [the scenario corpus docs](generate-scenarios.md) |
| The downloaded spreadsheet, uncorrected | bng-metric-backend `src/services/metric-workbook/build-metric-workbook.js` (`corrections: []`) |
| A test that the service deliberately doesn't match the metric's worked example | bng-library `src/metric/area-trading-rules.worked-example.test.mjs` |

---

### Not implemented yet

The metric calculates these and the service doesn't yet. The comparison
reports them as "not implemented yet", with the metric's value, rather than
as failures. The lists are kept in the code, so they can't go out of date
here:

- bng-library `src/metric-compare/service-gaps.mjs` (`SERVICE_GAPS`): figures
  and statuses the service doesn't produce.
- bng-library `src/metric-compare/causes.mjs` (`CAUSES`, those marked
  `notImplemented`): why a feature's units can differ.

Give an entry its own section here when someone is likely to meet the
difference and ask about it.

---

### Invalid data the service accepts

These sites contain data the metric treats as invalid, which the service
doesn't refuse yet. The metric's figures for them mean nothing, so none of
them can fail the comparison. They are listed, with the check the service
lacks, in `VALIDATION_GAPS` and `SERVICE_TEMPLATE_VALIDATION_GAPS` in
`scripts/metric-comparison/unexplained.mjs`.

Give an entry its own section here when someone is likely to meet the
difference and ask about it.

---

### Features saved Incomplete

The service accepts these features on purpose, saves them Incomplete and
prices them at zero. The metric prices nothing for them. They are listed, with
the reason, in `INCOMPLETE_FEATURES` and `SERVICE_TEMPLATE_INCOMPLETE_FEATURES`
in `scripts/metric-comparison/unexplained.mjs`.

Give an entry its own section here when someone is likely to meet the
difference and ask about it.
