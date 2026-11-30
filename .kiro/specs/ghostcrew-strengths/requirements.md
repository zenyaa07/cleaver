# Requirements Document

## Introduction

Imported GitHub issues currently start at DEFAULT_HOUR (4 h) for every agent, so the fair split has no signal and the visitor must type up to 48 hour values. This feature gives each agent a strength and derives starting hours from the area of each imported task. The area comes from issue labels (GitHub source) or from the task title (Kiro tasks.md source). An import then gives a meaningful split with no typing.

The feature has two parts. Part A adds agent strengths, label-based estimation, a "Re-estimate hours" button and share-link support for strengths. Part B adds a second import source: a pasted Kiro tasks.md, chosen with a two-option segmented control.

Every crew change goes through the existing onCrewChanged path. All splitting and fairness still come from /kit, which decides the split from the estimated hours. The folders kit/, mcp/, bench/ and apps/chores are not touched. No new dependencies are added and nothing is committed.

This spec supersedes requirement 4.2 of ghostcrew-import-share (every imported hour is DEFAULT_HOUR). Manual rows, added tasks and added agents still use DEFAULT_HOUR.

## Glossary

- **Ghost_Crew_App**: The app in apps/agents.
- **Kit**: The shared fairness module in /kit. It is the only place that computes splits and fairness checks.
- **Crew_Data**: The current table contents as defined in crew.js. This feature adds two per-crew fields: a Strength for each agent, and for each task a Row_Origin.
- **Hours_Table**: The editable table under the heading "Estimated hours per task".
- **onCrewChanged**: The function in events.js that every crew edit and Reset passes through. It stops a Deal, clears results, validates, re-renders the table and sets the guidance text.
- **validateCrewData**: The pure function in crew.js that checks Crew_Data.
- **Live_Region**: The existing polite live region with id "live-region".
- **Area**: One of five work areas with these keys and display names: frontend "Front end", backend "Back end", infra "Infra", docs "Docs", testing "Testing". General is not an Area.
- **Strength**: The value held for one agent: one of the five Area keys or general ("General"). The visitor picks it with the Strength_Select.
- **Default_Strengths**: Pixel Front end, Sage Back end, Bolt Infra, Echo Docs, matching the existing ghost roles. An agent whose name is not one of these four has the Strength General.
- **Strength_Select**: A small select in each agent column header, visible text "Strength", with the options Front end, Back end, Infra, Docs, Testing, General.
- **Keyword_Table**: The fixed ordered list in data.js that maps each Area to its keywords: frontend: ui, frontend, css, design, a11y; backend: api, backend, server, database, db; infra: ci, build, deploy, infra, docker, perf; docs: doc, docs, documentation; testing: test, tests, flaky, e2e. Table order is frontend, backend, infra, docs, testing.
- **Hour_Constants**: The constants in data.js: HOURS_MATCH = 2, HOURS_GENERAL = 3, HOURS_OTHER = 5, HOURS_NO_AREA = 3.
- **Estimator**: The module estimate.js. It is pure and has no DOM and no browser API.
- **Row_Origin**: For each task, either manual, or imported with an Area or imported with no Area.
- **Imported_Row**: A task whose Row_Origin is imported.
- **Area_Tag**: The small text under an imported task name that shows the Area display name.
- **Source_Control**: The two-option segmented control with the options "GitHub issues" and "Kiro tasks.md".
- **Issue_Loader**: The module github.js. It holds only the fetch call and response parsing.
- **Issue**: `{ number, title, labels }` where labels is an array of strings.
- **Kiro_Parser**: The module kirotasks.js. It is pure and has no DOM and no browser API.
- **Kiro_Task**: One task read by the Kiro_Parser: a name (the task number plus the title, cut to 40 characters) and the title text used for Area matching.
- **Kiro_Form**: The form with the labelled textarea "Paste a Kiro tasks.md", the checkbox "Only unfinished tasks" and the button "Import tasks".
- **GitHub_Form**: The existing Import_Form with the "GitHub repo" input and the "Import issues" button.
- **KIRO_INPUT_MAX**: The constant in data.js for the maximum pasted length (50,000 characters).
- **TASK_MAX**: The constant in data.js for the maximum task count (12).
- **Import_Message**: The existing text element next to the import forms that shows import errors and results.
- **Source_Note**: The one line above the Hours_Table that explains where starting hours come from.
- **Reestimate_Button**: The button labelled "Re-estimate hours".
- **Share_Codec**: The module share.js. It is pure and has no DOM, window or location.
- **Share_Version**: The version number inside the encoded payload. This feature raises it from 1 to 2.
- **Renderer**: The render modules. They are the only modules that build DOM.
- **Event_Wiring**: events.js, the only module that attaches listeners.
- **App_Entry**: app.js, which only wires modules.
- **Separation_Test**: apps/agents/separation.test.js.
- **Fake_Fetch**: A test double passed to the Issue_Loader in place of fetch. Tests never use the real network.

## Requirements

### Requirement 1: Agent strength select

**User Story:** As a visitor, I want to set a strength for each agent, so that hours reflect what each agent is good at.

#### Acceptance Criteria

1. THE Renderer SHALL show one Strength_Select in the column header of every agent.
2. THE Strength_Select SHALL offer exactly the options Front end, Back end, Infra, Docs, Testing and General, in that order.
3. THE Renderer SHALL set the accessible name of each Strength_Select to "Strength for" followed by the agent name, and update that name when the agent is renamed.
4. THE Renderer SHALL show the visible text "Strength" for each Strength_Select.
5. THE Renderer SHALL show the Default_Strengths on the Sample.
6. WHEN the visitor changes a Strength_Select, THE Event_Wiring SHALL pass the new Crew_Data to onCrewChanged.
7. WHEN onCrewChanged receives a Crew_Data with a changed Strength, THE Ghost_Crew_App SHALL stop a running Deal and clear the results, as for any other edit.
8. THE Renderer SHALL not change any hour value when a Strength changes.

### Requirement 2: Strengths in the crew

**User Story:** As a visitor, I want strengths to follow the crew when I add, remove or reset agents, so that the table stays consistent.

#### Acceptance Criteria

1. THE Crew_Data SHALL hold exactly one Strength for each agent, in agent order.
2. THE crew.js module SHALL provide a pure function that sets the Strength of one agent and returns a new Crew_Data without changing its argument.
3. WHEN an agent is added, THE crew.js module SHALL give the new agent the Default_Strengths value for its name, or General when its name has no default.
4. WHEN the agent count shrinks, THE crew.js module SHALL remove the Strengths of the removed agents.
5. WHEN the visitor renames an agent, THE crew.js module SHALL keep that agent's Strength.
6. WHEN the visitor activates "Reset to sample", THE Ghost_Crew_App SHALL restore the Default_Strengths, the Sample hours and the manual Row_Origin for every task.
7. THE isEdited function SHALL report the crew as edited WHILE any Strength differs from the Default_Strengths of the Sample.
8. THE Crew_Data returned by every crew.js function SHALL keep the Row_Origin list the same length as the task list, including after a task is added or removed.
9. WHEN a task is added, THE crew.js module SHALL give the new task the manual Row_Origin.

### Requirement 3: Keyword table and constants

**User Story:** As a maintainer, I want all keywords and hour values in one data file, so that tuning needs no logic changes.

#### Acceptance Criteria

1. THE data.js module SHALL hold the Keyword_Table, the Area display names, the Strength options, the Default_Strengths and the Hour_Constants as constants.
2. THE data.js module SHALL hold the limits and text for this feature as constants: the maximum labels per issue (10), the maximum label length (30), KIRO_INPUT_MAX, the Kiro task name length (40) and every new visible string.
3. THE Estimator and the Kiro_Parser SHALL read these values from data.js and define no keyword, hour value or limit of their own.

### Requirement 4: Area from text

**User Story:** As a visitor, I want each issue or task to be sorted into an area, so that the right agent gets the lower estimate.

#### Acceptance Criteria

1. WHEN the Estimator receives a list of strings, THE Estimator SHALL split each string into words on non-alphanumeric characters, so that "front-end" gives the words "front" and "end" and "good first issue" gives the words "good", "first" and "issue".
2. WHEN the Estimator has split the strings into words, THE Estimator SHALL return the first Area in Keyword_Table order that has at least one keyword equal to at least one word, compared case-insensitively as whole words with word boundaries.
3. IF no keyword equals any word, THEN THE Estimator SHALL return no Area, so that "build" does not match the keyword "ui" and "decision" does not match the keyword "ci".
4. WHEN the Estimator receives an empty list, THE Estimator SHALL return no Area.
5. THE Estimator SHALL return the same Area for the same strings in any order.
6. THE Estimator SHALL return an Area or no Area and never throw for any input.

### Requirement 5: Hours from area and strength

**User Story:** As a visitor, I want starting hours that favour the agent whose strength matches the task, so that the split has real signal.

#### Acceptance Criteria

1. WHEN a task has an Area and the Strength of an agent equals that Area, THE Estimator SHALL give that agent HOURS_MATCH for the task.
2. WHEN a task has an Area and the Strength of an agent is General, THE Estimator SHALL give that agent HOURS_GENERAL for the task.
3. WHEN a task has an Area and the Strength of an agent is another Area, THE Estimator SHALL give that agent HOURS_OTHER for the task.
4. WHEN a task has no Area, THE Estimator SHALL give every agent HOURS_NO_AREA for the task.
5. THE Estimator SHALL provide a function that returns the full hours matrix (one row per agent, one value per task) from the list of task Areas and the list of agent Strengths.
6. THE Estimator SHALL return a matrix in which every value is within HOUR_MIN to HOUR_MAX in steps of HOUR_STEP.

### Requirement 6: Issue labels

**User Story:** As a visitor, I want imported issues to keep their label names, so that labels can drive the estimate.

#### Acceptance Criteria

1. THE Issue_Loader SHALL return each issue as `{ number, title, labels }` where labels is an array of strings.
2. THE Issue_Loader SHALL read each label name from the name of the label object in the response.
3. THE Issue_Loader SHALL trim each label name and cut it to 30 characters.
4. THE Issue_Loader SHALL keep at most the first 10 labels of each issue, in response order.
5. IF a label has no string name or a name that is empty after trimming, THEN THE Issue_Loader SHALL drop that label.
6. IF an issue has no labels field or a labels field that is not an array, THEN THE Issue_Loader SHALL return an empty labels array for that issue.
7. THE Issue_Loader SHALL keep every existing behaviour from ghostcrew-import-share: pull requests dropped, at most TASK_MAX issues, the same failure reasons, and no throw to the caller.
8. THE Issue_Loader SHALL use no DOM and no global fetch.

### Requirement 7: Kiro task parser

**User Story:** As a visitor, I want to paste a Kiro tasks.md and get tasks from it, so that I can split a real task list.

#### Acceptance Criteria

1. WHEN a line holds a markdown list marker "-", then a checkbox "[ ]" or "[x]" (any case of x), then an optional "*", then a task number, then a title, THE Kiro_Parser SHALL read that line as a Kiro_Task.
2. THE Kiro_Parser SHALL accept any leading indent on a task line, so that nested tasks such as "3.1" are read.
3. THE Kiro_Parser SHALL accept a task number of one or more digit groups joined by periods, with an optional trailing period, such as "2." or "3.1".
4. THE Kiro_Parser SHALL name each Kiro_Task with the task number as written, a single space and the title, trimmed and cut to 40 characters without ending on half a surrogate pair.
5. THE Kiro_Parser SHALL skip lines that are not task lines, including "Requirements:" lines, notes, headings and blank lines.
6. WHERE the "Only unfinished tasks" option is on, THE Kiro_Parser SHALL skip tasks whose checkbox is checked.
7. THE Kiro_Parser SHALL return at most the first 12 (TASK_MAX) tasks that remain after skipping, in text order.
8. THE Kiro_Parser SHALL accept Windows line endings and Unix line endings.
9. THE Kiro_Parser SHALL return a result and never throw for any string input.
10. THE Kiro_Parser SHALL use no DOM and no browser API, and SHALL not use eval or the Function constructor.

### Requirement 8: Kiro input limits and messages

**User Story:** As a visitor, I want short messages when my pasted text cannot be used, so that I know what to change.

#### Acceptance Criteria

1. IF the pasted text is longer than KIRO_INPUT_MAX characters, THEN THE Ghost_Crew_App SHALL show the Import_Message "That file is too long." and not parse the text.
2. IF fewer than 2 Kiro_Tasks remain, THEN THE Ghost_Crew_App SHALL show the Import_Message "Need at least 2 tasks." and keep the Crew_Data unchanged.
3. IF the pasted text is empty, THEN THE Ghost_Crew_App SHALL treat the result as fewer than 2 tasks.
4. WHEN an Import_Message from the Kiro_Form is shown, THE Ghost_Crew_App SHALL announce the same text once in the Live_Region.
5. WHEN the visitor activates "Import tasks", THE Ghost_Crew_App SHALL clear the previous Import_Message before parsing.
6. THE Ghost_Crew_App SHALL take every Kiro_Form message from fixed strings in data.js.

### Requirement 9: Source choice and Kiro form

**User Story:** As a visitor, I want to choose between GitHub and a pasted Kiro file, so that I can import from the source I have.

#### Acceptance Criteria

1. THE Renderer SHALL show the Source_Control next to the import forms, with the options "GitHub issues" and "Kiro tasks.md", styled like the agent count buttons.
2. THE Renderer SHALL mark the chosen option with aria-pressed="true" and the other option with aria-pressed="false".
3. WHEN the page loads, THE Ghost_Crew_App SHALL have "GitHub issues" chosen.
4. WHEN the visitor chooses "GitHub issues", THE Renderer SHALL show the GitHub_Form and hide the Kiro_Form.
5. WHEN the visitor chooses "Kiro tasks.md", THE Renderer SHALL show the Kiro_Form and hide the GitHub_Form.
6. THE Renderer SHALL show the Kiro_Form with a visibly labelled textarea "Paste a Kiro tasks.md", a labelled checkbox "Only unfinished tasks" and a button "Import tasks".
7. THE Kiro_Form SHALL have the checkbox on by default.
8. THE state.js module SHALL hold the chosen source and the checkbox value, and neither events.js nor the Renderer SHALL hold them.
9. WHEN the visitor changes the source, THE Ghost_Crew_App SHALL keep the Crew_Data and the typed text of both forms unchanged.

### Requirement 10: Build the crew from an import

**User Story:** As a visitor, I want imported rows to arrive with estimated hours, so that I only adjust numbers.

#### Acceptance Criteria

1. WHEN the crew.js module converts Issues, THE crew.js module SHALL name each task "#<number> <title>" cut to at most 40 characters, as before.
2. WHEN the crew.js module converts Kiro_Tasks, THE crew.js module SHALL name each task with the Kiro_Task name.
3. THE crew.js module SHALL set the Area of each imported task from the Estimator: from the labels of an Issue, or from the title of a Kiro_Task.
4. THE crew.js module SHALL set the hours of every agent for every imported task from the Estimator, using the Strengths of the current Crew_Data.
5. THE crew.js module SHALL give every imported task the imported Row_Origin with its Area or no Area.
6. THE crew.js module SHALL keep the agent names, agent count and Strengths of the current Crew_Data.
7. THE crew.js module SHALL return a new Crew_Data and leave its arguments unchanged.
8. WHEN the crew.js module receives issues from the Issue_Loader, THE crew.js module SHALL return a Crew_Data that passes validateCrewData.

### Requirement 11: Apply the import

**User Story:** As a visitor, I want both imports to behave like any other edit, so that results and guidance stay consistent.

#### Acceptance Criteria

1. WHEN the Issue_Loader returns ok, THE Event_Wiring SHALL pass the converted Crew_Data to onCrewChanged.
2. WHEN the Kiro_Parser returns at least 2 tasks, THE Event_Wiring SHALL pass the converted Crew_Data to onCrewChanged.
3. WHEN an import succeeds from the Kiro_Form, THE Ghost_Crew_App SHALL show the Import_Message "Imported N tasks. Adjust the hours, then deal." where N is the number of imported tasks.
4. WHEN an import succeeds from the Kiro_Form, THE Ghost_Crew_App SHALL announce the same text once in the Live_Region, after onCrewChanged has run.
5. WHEN an import succeeds from the GitHub_Form, THE Ghost_Crew_App SHALL keep the existing message "Imported N issues. Adjust the hours, then deal." and announce it once.
6. IF an import fails, THEN THE Ghost_Crew_App SHALL keep the Crew_Data unchanged.

### Requirement 12: Area tag

**User Story:** As a visitor, I want to see which area each imported task was given, so that I can understand the starting hours.

#### Acceptance Criteria

1. WHEN a task is an Imported_Row with an Area, THE Renderer SHALL show the Area display name as an Area_Tag under the task name, for example "Back end".
2. WHEN a task is an Imported_Row with no Area, THE Renderer SHALL show no Area_Tag.
3. WHEN a task is a manual row, THE Renderer SHALL show no Area_Tag.
4. THE Renderer SHALL build the Area_Tag with text content and show no other new text in the task cell.
5. THE Renderer SHALL keep each Area_Tag next to the task name that it describes, in the same cell.

### Requirement 13: Source note

**User Story:** As a visitor, I want one line that explains where starting hours come from, so that the numbers are not a mystery.

#### Acceptance Criteria

1. WHILE the Crew_Data holds at least one Imported_Row, THE Renderer SHALL show the Source_Note above the Hours_Table with the text "Starting hours come from task keywords and agent strengths. Edit any hour."
2. WHILE the Crew_Data holds no Imported_Row, THE Renderer SHALL show no Source_Note.
3. THE Renderer SHALL show the same Source_Note text for both import sources.
4. THE Source_Note SHALL make no claim about accuracy, models, money or speed.

### Requirement 14: Re-estimate hours

**User Story:** As a visitor, I want to re-apply the estimate after changing strengths, so that hours follow my new choices.

#### Acceptance Criteria

1. WHILE the Crew_Data holds at least one Imported_Row, THE Renderer SHALL show the Reestimate_Button with the text "Re-estimate hours".
2. WHILE the Crew_Data holds no Imported_Row, THE Renderer SHALL not show the Reestimate_Button.
3. WHEN the visitor activates the Reestimate_Button, THE crew.js module SHALL recompute the hours of every Imported_Row for every agent from the stored Area of that row and the current Strengths.
4. WHEN the visitor activates the Reestimate_Button, THE crew.js module SHALL overwrite those hours, including any value the visitor typed and any in-progress invalid value in an Imported_Row.
5. WHEN the visitor activates the Reestimate_Button, THE crew.js module SHALL leave the hours of manual rows unchanged.
6. WHEN the visitor activates the Reestimate_Button, THE Event_Wiring SHALL pass the new Crew_Data to onCrewChanged.
7. THE Reestimate_Button SHALL keep the names, the Strengths and the Row_Origin of every task unchanged.
8. FOR ALL Crew_Data, applying the Reestimate_Button twice in a row SHALL produce the same Crew_Data as applying it once (idempotence).

### Requirement 15: Strengths in the share link

**User Story:** As a visitor, I want strengths to travel in the share link, so that a friend sees the same crew.

#### Acceptance Criteria

1. THE Share_Codec SHALL encode with Share_Version 2 and include the Strength of every agent in the payload.
2. WHEN the Share_Codec decodes a Share_Version 2 payload whose strengths list has one valid Strength per agent, THE Share_Codec SHALL return a Crew_Data that includes those Strengths.
3. WHEN the Share_Codec decodes a Share_Version 1 payload, THE Share_Codec SHALL return a Crew_Data in which every agent has the Strength General.
4. IF a Share_Version 2 payload has a strengths list of the wrong length or a value that is not a valid Strength, THEN THE Share_Codec SHALL return null.
5. IF a payload has a Share_Version other than 1 or 2, THEN THE Share_Codec SHALL return null.
6. FOR ALL valid Crew_Data, decoding the result of encoding SHALL produce a Crew_Data with equal tasks, agents, hours and Strengths (round-trip property).
7. FOR ALL valid Crew_Data with TASK_MAX tasks, AGENT_MAX agents and names of 40 characters, THE Share_Codec SHALL produce a Share_Hash no longer than HASH_MAX_LENGTH.
8. THE Share_Codec SHALL keep returning null and never throw for any input.
9. WHEN a Crew_Data is loaded from a Share_Hash, THE Ghost_Crew_App SHALL treat every task as a manual row, so that the share link carries no Row_Origin.

### Requirement 16: Safe handling of outside text

**User Story:** As a visitor, I want pasted and imported text shown as plain text, so that a bad file or label cannot run code.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL show label names, task titles, task names and pasted text only as text content or input values.
2. THE Ghost_Crew_App SHALL use no eval, no Function constructor and no innerHTML on any pasted, fetched or decoded text.
3. THE Area_Tag SHALL show only an Area display name taken from data.js and never raw label or title text.

### Requirement 17: Separation of concerns

**User Story:** As a maintainer, I want each concern in its own file, so that no file mixes state, rendering, events and data.

#### Acceptance Criteria

1. THE Estimator in estimate.js SHALL be pure and SHALL import only from data.js.
2. THE Kiro_Parser in kirotasks.js SHALL be pure and SHALL import only from data.js.
3. THE data.js module SHALL hold constants only, with no functions.
4. THE crew.js module SHALL hold all crew changes for this feature, including setting a Strength, converting imports and re-estimating.
5. THE github.js module SHALL hold only fetch and response parsing.
6. THE Renderer SHALL build all new DOM, and the render-table.js file SHALL stay at or below about 250 lines, with larger additions placed in a new render module.
7. THE Event_Wiring SHALL attach all new listeners.
8. THE state.js module SHALL hold the chosen source and the checkbox value.
9. THE App_Entry SHALL only wire modules and SHALL stay within the existing line limit of the Separation_Test.
10. THE Separation_Test SHALL list estimate.js and kirotasks.js as pure modules, SHALL list any new render module in its render list, and SHALL include the new modules in its eval and innerHTML check.
11. THE Ghost_Crew_App SHALL compute all splits and fairness checks only through Kit functions and SHALL compute none in the Estimator.
12. THE Ghost_Crew_App SHALL leave the folders kit/, mcp/, bench/ and apps/chores unchanged.
13. THE Ghost_Crew_App SHALL add no new dependency.

### Requirement 18: Accessibility and layout

**User Story:** As a visitor who uses a keyboard or a screen reader, I want the new controls to work for me, so that I can use them without a mouse.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL make every new control reachable and operable by keyboard alone: the Strength_Select, the Source_Control, the textarea, the checkbox, the "Import tasks" button and the Reestimate_Button.
2. THE Renderer SHALL give each new control a target size of at least 44px by 44px and a visible focus ring.
3. THE Renderer SHALL connect each new control to a visible label, or to an accessible name for the Strength_Select as set in Requirement 1.
4. THE Ghost_Crew_App SHALL write every new message to the existing Live_Region and announce each message once.
5. WHILE the visitor has reduced motion enabled, THE Renderer SHALL show no animation for the new controls and messages.
6. WHILE the viewport is 360px wide, THE Renderer SHALL show all new controls without horizontal scrolling.
7. THE Renderer SHALL reuse the existing styles and tokens for the new controls and SHALL follow the project design rules for any new styling.

### Requirement 19: Wording

**User Story:** As a visitor, I want plain wording, so that the page stays easy to read.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL show no new UI text other than the strings named in these requirements.
2. THE Ghost_Crew_App SHALL use the banned word listed in the project brief in no source file, test, UI text or document for this feature.
3. THE Ghost_Crew_App SHALL show no UI text that mentions a fallback.

### Requirement 20: Tests

**User Story:** As a maintainer, I want tests for every new module and behaviour, so that changes stay safe.

#### Acceptance Criteria

1. THE estimate.test.js file SHALL include a unit test for every Area (frontend, backend, infra, docs, testing) and for the no-match case, with case-insensitive whole-word examples and a table-order tie example.
2. THE estimate.test.js file SHALL include a test that "build" does not match the keyword "ui", a test that "decision" does not match the keyword "ci", and a positive test that the hyphenated label "ui-bug" is split into the words "ui" and "bug" and gives the frontend Area.
2. THE estimate.test.js file SHALL include a fast-check property that every estimated hours table passes validateCrewData and that the Kit round robin result on that table passes the Kit EF1 check.
3. THE estimate.test.js file SHALL include a fast-check property that an agent whose Strength equals the Area of a task never gets more hours on that task than any other agent.
4. THE kirotasks.test.js file SHALL include unit tests with a real snippet from .kiro/specs/ghostcrew-custom/tasks.md, and tests for checked, unchecked, optional ("*") and nested tasks, skipped "Requirements:" lines, the 40-character trim, the cap of 12 tasks, fewer than 2 tasks and input longer than KIRO_INPUT_MAX.
5. THE kirotasks.test.js file SHALL include a fast-check property that parsing any string never throws and returns at most 12 tasks.
6. THE github.test.js file SHALL use a Fake_Fetch to test that labels are parsed, trimmed to 30 characters, capped at 10 per issue, and that missing or malformed labels give an empty list.
7. THE share.test.js file SHALL include a round-trip property with Strengths and a test that a Share_Version 1 link still decodes with every agent General.
8. THE crew.test.js file SHALL test the strength setter, the import converters, the Row_Origin handling for add and remove, Reset, and the idempotence of re-estimating.
9. THE render test SHALL check the Area_Tag for an Area, for no Area and for a manual row, and the Source_Note and Strength_Select.
10. THE events test SHALL check that the Reestimate_Button overwrites imported rows, leaves manual rows unchanged and goes through onCrewChanged, and that the Kiro import and the Source_Control work.
11. THE test suite SHALL never call the real network.
12. WHEN the command `npx vitest run` is run, THE test suite SHALL pass, including the updated Separation_Test.
