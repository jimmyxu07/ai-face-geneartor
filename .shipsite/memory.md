# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-14 · The factory copy gate h1_missing_keyword:/ expects the misspelled internal identifier "AI Face Geneartor" in content/home.json's h1; the PRD decision_log and copy-freeze explicitly require the correct spelling "AI Face G — why: Teardown-matrix keyword column carries the raw task-input keyword (with typo); PRD line 11: the task's primary keyword carries a misspelling, real searchers use the correct one, so the typo'd string must never enter a public page. (from run_84683466-f0b)

## Lessons
- 2026-12-14 · The platform's h1 keyword gate for / reads the misspelled internal keyword "AI Face Geneartor" from teardown-matrix.json; visitor copy keeps the correct spelling "AI Face Generator" — hand_off the gate fix to the platfor — why: quick_check full fails only factory_qa_copy h1_missing_keyword:/ against the misspelled identifier; the plan forbids the misspelling in visitor copy, and the platform gate's keyword source is platform-owned (hand_off t14.39). (from run_84683466-f0b)
- 2026-12-14 · 本站首屏渲染每个文档只能画一次（render_draft 之后拒绝重画）；渲染实测违例要用 edits 修 draft 并把修复数字同时写回 visual_recipe/prose，不要指望重绘确认。 — why: Turn 2 传 edits-only 被告知「drawn once and not drawn again」，修复只能以文档为准交给构建与 QA 复测。 (from run_065dc7e1-d8a-design)
