---
name: bng-explore
description: >-
  Answer an exploratory question about the BNG Metric service, a BMD ticket,
  the QGIS template or the metric, before any code is written. Use for any
  "how does", "why does", "what happens if", "could we", "should we", "is it
  true that" or "help me understand" question: how something behaves, why it
  happens, what else an edit or a change affects, what a ticket or a comment
  means for the user, whether the service follows the metric guide or matches
  the Excel metric, or which approach to take. Gives a short answer, the side
  effects, and the options with a recommendation. Not for writing a story
  (bng-story), a paper (plain-technical-paper) or a plain guide lookup
  (metric-guidance).
userInvocable: true
---

# Exploratory questions about the BNG service

The person asking works on this service every day and knows BNG well. They ask
because they must make a decision, or explain something to another person. The
useful answer is one they can act on and repeat.

The failure to avoid is an answer that is correct and too long. Such an answer
explains the domain and the mechanism, accepts the question's own framing, and
leaves the reader to think of the simplest fix. This happened on BMD-1136: the
ticket proposed to re-run the rules and tell the user, and the simpler fix (stop
the edit that caused the problem) came from the reader.

## Evidence first

Check before stating. An answer from memory of the code is a guess.

- **Tickets:** the Jira REST API with the `JIRA_*` environment variables.
- **Code:** `origin/main` of the sibling repository, after a fetch. Local
  checkouts are often on feature branches.
- **Rules:** `reference/metric-user-guide/`. When a stated rule and the guide
  disagree, the guide wins.
- **The Excel metric:** `template/reference/`, when the question compares the
  service with it.

## The answer

Answer in chat, in plain prose and short lists. Write a table or a document only
when asked. Use the parts that the question needs, in this order.

**Every question**

1. **Answer.** The first sentence answers the question. A yes-or-no question
   gets yes or no first.
2. **What it rests on.** The one or two facts that make the answer true, as
   what the user does and what the service does. Name functions and files only
   when the question is about the code.

**When the question involves an edit, an action or a proposed change**

3. **Trigger.** The exact actions that cause the effect, and the similar
   actions that do not.
4. **Side effects.** What else changes beyond the thing acted on. Say whether
   the user sees the change, and whether the user can undo it.

**When there is a problem to fix or a choice to make**

5. **Options.** One line each: what the option fixes and what it gives up.
   Consider every kind, including the kinds the ticket or the question does not
   mention:
   - remove or lock the trigger
   - narrow the trigger to the safe cases
   - handle the effect without the user
   - tell the user about the effect
   - leave it as it is
6. **Recommendation.** One line, with the condition that would change it.

**Last**

7. **Not checked.** One line for anything stated without evidence. Leave the
   part out when there is nothing.

## Length

- A question of fact gets one to three sentences. A problem with options gets
  about 200 words.
- Leave out the domain background, how the code works, how the answer was
  found, and a restatement of the question.
- Use one example at most, and only when the answer is unclear without it. Use
  in-scope values: V.Low, Low and Medium distinctiveness (for watercourses:
  canals, ditches and culverts).
- Then stop. One closing line can name the detail that is available on request.

## Precision

- Say exactly what the service does. 'Refuses the upload', 'marks the row
  Incomplete' and 'removes the head start' are three different outcomes.
  'Does not' and 'cannot' are different claims.
- Separate what was read in the code or the guide from what was inferred.
- When a proposal from the reader has a flaw, say so and give the reason.
