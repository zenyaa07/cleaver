# Requirements Document

## Introduction

The Ghost Crew app (apps/agents) splits nine sample sprint tasks between three agents (Pixel, Sage, Bolt) and compares a naive split with a fair round robin split. This feature makes the "Estimated hours per task" table editable so a visitor can enter their own tasks, agents and hours, and adds a cost result row that shows how many agent-hours the fair split saves on the visitor's own numbers.

The sample data stays the default on page load, so the page looks the same as today until the visitor edits something. All splitting, totals and fairness checks come from /kit. One pure function, totalCost, is added to kit/fair.js. The apps/chores and bench folders are not touched, and nothing is committed.

## Glossary

- **Ghost_Crew_App**: The app in apps/agents (index.html, app.js, data.js, state.js, render.js, events.js, ghosts.js, styles.css).
- **Kit**: The shared fairness module in kit/fair.js. It is the only place that computes splits, totals and fairness checks.
- **Hours_Table**: The editable table under the heading "Estimated hours per task". Rows are tasks and columns are agents.
- **Sample**: The original data in data.js: nine tasks, three agents (Pixel, Sage, Bolt) and their hours.
- **Crew_Data**: The current editable table contents: task names, agent names and the hours of each agent for each task.
- **Edited_State**: The condition where Crew_Data differs from the Sample in any task name, agent name, agent count, task count or hour value.
- **Task_Limits**: The task count range of 2 to 12 tasks, held as constants in data.js.
- **Agent_Limits**: The agent count range of 2 to 4 agents, held as constants in data.js.
- **Hour_Limits**: The hour range of 0 to 99 inclusive with a step of 0.5, held as constants in data.js.
- **Validator**: The pure module (state.js or a new crew.js, with no DOM access) that checks Crew_Data and returns field-level messages.
- **Renderer**: render.js, the only module that builds DOM.
- **Event_Wiring**: events.js, the only module that attaches listeners.
- **Deal**: The animated run started by the "Deal the picks" button that plays the fair split picks.
- **Headline**: The element with id "headline" that shows the result text.
- **Start_Headline**: The text "Deal the picks to see the result".
- **Cost_Row**: The result row shown under the Headline after a Deal finishes. It holds the total agent-hours figures and the slowest-agent figures.
- **Live_Region**: The existing polite live region with id "live-region".
- **Field_Message**: An inline message attached to one input that explains why its value is invalid.
- **Agent_Hours**: The hours an agent needs for a task, taken from Crew_Data.
- **totalCost**: The new Kit function totalCost(items, costsPerAgent, bundles) that returns { perAgent: number[], total: number }.
- **MCP_Server**: The server in mcp/server.js that exposes Kit functions as tools.

## Requirements

### Requirement 1: Sample as the default

**User Story:** As a visitor, I want the page to open with the familiar sample, so that I can see how it works before I enter my own tasks.

#### Acceptance Criteria

1. WHEN the page loads, THE Ghost_Crew_App SHALL fill the Hours_Table with the nine Sample tasks, the three Sample agents and the Sample hours.
2. WHEN the page loads, THE Ghost_Crew_App SHALL show the Start_Headline and leave the Cost_Row empty.
3. WHILE Crew_Data equals the Sample, THE Ghost_Crew_App SHALL show the existing guidance line text and the existing "Simulated" labels.
4. THE data.js module SHALL hold the Sample, Task_Limits, Agent_Limits and Hour_Limits as constants and contain no editable state.

### Requirement 2: Rename tasks and agents

**User Story:** As a visitor, I want to rename tasks and agents, so that the table uses my own words.

#### Acceptance Criteria

1. THE Renderer SHALL show each task name in the Hours_Table as a text input inside the task cell.
2. THE Renderer SHALL show each agent name as a text input inside its column header.
3. WHEN the visitor changes a task name, THE Ghost_Crew_App SHALL store the new name in Crew_Data.
4. WHEN the visitor changes an agent name, THE Ghost_Crew_App SHALL store the new name in Crew_Data.
5. WHEN a task or agent name is changed, THE Ghost_Crew_App SHALL use the new name in the naive split column, the fair split column, the unassigned pool, the EF1 badges, the Headline and the Live_Region text.

### Requirement 3: Edit hour values

**User Story:** As a visitor, I want to change the hours each agent needs per task, so that the split reflects my own estimates.

#### Acceptance Criteria

1. THE Renderer SHALL show each hour value as a number input with a minimum of 0, a maximum of 99 and a step of 0.5.
2. WHEN the visitor changes an hour value, THE Ghost_Crew_App SHALL store the new value in Crew_Data.
3. THE Validator SHALL accept an hour value only when it is a finite number from 0 to 99 inclusive and a multiple of 0.5.

### Requirement 4: Add and remove tasks

**User Story:** As a visitor, I want to add and remove tasks, so that the table matches my real work.

#### Acceptance Criteria

1. THE Renderer SHALL show a "+ Add task" button under the Hours_Table.
2. WHEN the visitor activates "+ Add task" and the task count is below 12, THE Ghost_Crew_App SHALL append one row with a unique default task name and a default hour value for every agent.
3. THE Renderer SHALL show an "×" button in every task row with the accessible name "Remove <task>", where <task> is the current name of that row.
4. WHEN the visitor activates a remove button and the task count is above 2, THE Ghost_Crew_App SHALL delete that row from Crew_Data.
5. WHILE the task count is 12, THE Renderer SHALL disable "+ Add task" and show a short reason next to it.
6. WHILE the task count is 2, THE Renderer SHALL disable every remove button and show a short reason next to the Hours_Table.
7. THE Validator SHALL accept a task count only from 2 to 12.

### Requirement 5: Choose the number of agents

**User Story:** As a visitor, I want to choose 2, 3 or 4 agents, so that the crew size matches my team.

#### Acceptance Criteria

1. THE Renderer SHALL show a segmented control above the Hours_Table with the options 2, 3 and 4 agents, styled like the chores "Who's home" buttons.
2. WHEN the visitor selects an agent count, THE Ghost_Crew_App SHALL change Crew_Data to that number of agents.
3. WHEN the agent count increases, THE Ghost_Crew_App SHALL add agents with a unique default name and a default hour value for every task.
4. WHEN the agent count decreases, THE Ghost_Crew_App SHALL remove agents from the end of the list.
5. WHEN a 4th agent is added, THE Renderer SHALL show a ghost for that agent using the existing ghost styles in ghosts.js.
6. THE Validator SHALL accept an agent count only from 2 to 4.
7. WHILE an agent count option is the current count, THE Renderer SHALL mark it as selected for assistive technology.

### Requirement 6: Reset to sample

**User Story:** As a visitor, I want to restore the original data, so that I can start over.

#### Acceptance Criteria

1. THE Renderer SHALL show a "Reset to sample" button near the Hours_Table.
2. WHEN the visitor activates "Reset to sample", THE Ghost_Crew_App SHALL restore Crew_Data to the Sample.
3. WHEN "Reset to sample" completes, THE Ghost_Crew_App SHALL follow the same clearing behaviour as any other edit (Requirement 7).

### Requirement 7: Edits clear the result

**User Story:** As a visitor, I want any edit to clear the old result, so that I never read numbers that belong to different data.

#### Acceptance Criteria

1. WHEN the visitor changes Crew_Data in any way, THE Ghost_Crew_App SHALL stop a running Deal.
2. WHEN the visitor changes Crew_Data in any way, THE Ghost_Crew_App SHALL clear both columns back to their start state.
3. WHEN the visitor changes Crew_Data in any way, THE Ghost_Crew_App SHALL set the Headline to the Start_Headline and clear the Cost_Row, the EF1 badges and the pick counter.
4. WHEN the visitor activates "Deal the picks" after an edit, THE Ghost_Crew_App SHALL run the Deal on the edited Crew_Data.
5. WHEN a Deal finishes on edited Crew_Data, THE Ghost_Crew_App SHALL compute the naive split, the fair split, the EF1 badges, the Headline and the "is-min" highlight from the edited Crew_Data.

### Requirement 8: Input validation

**User Story:** As a visitor, I want clear messages when my input is invalid, so that I can fix it and continue.

#### Acceptance Criteria

1. IF a task name or agent name is empty after trimming spaces, THEN THE Validator SHALL report a Field_Message for that field.
2. IF two task names are equal after trimming spaces and ignoring letter case, THEN THE Validator SHALL report a Field_Message on each duplicate task field.
3. IF an hour value is empty, not a number, below 0, above 99 or not a multiple of 0.5, THEN THE Validator SHALL report a Field_Message for that hour field.
4. WHEN the Validator reports a Field_Message, THE Renderer SHALL show it inline next to the invalid field and link it to the field with aria-describedby.
5. WHEN the Validator reports a Field_Message, THE Renderer SHALL mark the field with aria-invalid set to true.
6. WHILE any field is invalid, THE Renderer SHALL disable the "Deal the picks" button and show a short reason next to it.
7. WHEN every field becomes valid, THE Renderer SHALL remove the Field_Messages and enable the "Deal the picks" button.
8. IF the visitor enters any input, THEN THE Ghost_Crew_App SHALL keep running and show only the plain-language Field_Message text, with no raw error text.
9. WHILE any field is invalid, THE Ghost_Crew_App SHALL skip all Kit calls on Crew_Data.

### Requirement 9: Text that follows the data

**User Story:** As a visitor, I want the page wording to match whether the numbers are mine or the sample's, so that the labels are truthful.

#### Acceptance Criteria

1. WHILE the Ghost_Crew_App is in Edited_State, THE Renderer SHALL set the guidance line to "Your tasks, split fairly between your agents."
2. WHILE the Ghost_Crew_App is in Edited_State, THE Renderer SHALL change the "Simulated" labels to "Your estimates".
3. WHEN Crew_Data returns to the Sample, including through "Reset to sample", THE Renderer SHALL restore the original guidance line and the original "Simulated" labels.
4. WHILE the Ghost_Crew_App is in Edited_State, THE Renderer SHALL update the table caption and the column captions so that none of them claim the data is the sample.

### Requirement 10: Cost result row

**User Story:** As a visitor, I want to see how many agent-hours the fair split saves on my own numbers, so that I can judge the result.

#### Acceptance Criteria

1. WHEN a Deal finishes, THE Renderer SHALL show one Cost_Row directly under the Headline.
2. THE Cost_Row SHALL show "Total agent-hours" with the naive total and the fair total, each followed by "h".
3. WHERE the fair total is lower than the naive total, THE Cost_Row SHALL show the difference as "Z h less".
4. WHERE the fair total is equal to or higher than the naive total, THE Cost_Row SHALL show only the two totals and no "less" or "more" wording.
5. THE Cost_Row SHALL show "Slowest agent finishes" with the naive slowest finish and the fair slowest finish, each followed by "h".
6. THE Ghost_Crew_App SHALL take the totals from Kit totalCost and the slowest finishes from Kit compareSlowest, and SHALL NOT add, sort or compare hours itself.
7. THE Renderer SHALL round the Cost_Row numbers to one decimal place for display only.
8. THE Cost_Row text SHALL contain no claim beyond the totals, the difference and the slowest finishes, and no mention of money, cheaper bills or better code.
9. WHEN Crew_Data changes, THE Ghost_Crew_App SHALL clear the Cost_Row.
10. WHEN the sample is dealt without edits, THE Cost_Row SHALL show the totals and slowest finishes that totalCost and compareSlowest return for the Sample.

### Requirement 11: Kit totalCost function

**User Story:** As a developer, I want a pure totalCost function in the Kit, so that the cost totals come from one tested place.

#### Acceptance Criteria

1. THE Kit SHALL export a function totalCost(items, costsPerAgent, bundles) from kit/fair.js.
2. THE totalCost function SHALL return an object { perAgent, total }, where perAgent[i] is the sum of agent i's costs for the items in bundle i, and total is the sum of perAgent.
3. IF items is not an array, costsPerAgent or bundles is malformed, or a bundle holds an item not in items, THEN THE totalCost function SHALL throw a TypeError with a clear message, using the same validation rules as evaluateEF1.
4. WHEN every bundle is empty, THE totalCost function SHALL return a perAgent array of zeros and a total of 0.
5. FOR ALL valid inputs, the total SHALL be the same whatever order the agent bundles are listed in, with each cost row moved together with its bundle.
6. THE kit/fair.test.js file SHALL test totalCost with a known small case, empty bundles, total equal to the sum of perAgent, invalid inputs, and a fast-check property for the reordering invariance in criterion 5.
7. THE Kit change SHALL add totalCost and its tests only, and SHALL leave every existing Kit function and every existing Kit test unchanged.

### Requirement 12: MCP exposure of totalCost

**User Story:** As a developer, I want totalCost available in the MCP server only if that is a small change, so that the server stays focused.

#### Acceptance Criteria

1. WHERE totalCost can be exposed as one small addition next to the existing tools in mcp/server.js, THE MCP_Server SHALL expose it as a tool with a test in mcp/server.test.js.
2. WHERE totalCost cannot be exposed as one small tested addition, THE implementation SHALL leave the mcp folder unchanged and report that in the final report.

### Requirement 13: Kit-only calculations

**User Story:** As a maintainer, I want every split and fairness figure to come from the Kit, so that the rules stay in one place.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL compute splits, totals and fairness checks only through naiveSplit, roundRobin, roundRobinPicks, evaluateEF1, compareSlowest and totalCost.
2. THE Ghost_Crew_App SHALL limit its own hour arithmetic to the existing row-minimum "is-min" highlight and display rounding.
3. WHEN a Kit call throws, THE Ghost_Crew_App SHALL show the existing error message element and hide the columns.

### Requirement 14: Separation of concerns

**User Story:** As a maintainer, I want each file to do one job, so that the code stays easy to change.

#### Acceptance Criteria

1. THE data.js module SHALL hold only constants (the Sample and the limits).
2. THE state.js module, or a new pure module such as crew.js, SHALL hold the editable Crew_Data, the edit operations and the Validator, and SHALL use no DOM or browser API.
3. THE Renderer SHALL build all DOM and SHALL NOT attach listeners.
4. THE Event_Wiring SHALL attach all listeners and SHALL NOT hold state or build markup beyond calling the Renderer.
5. THE app.js file SHALL only wire the modules together and remain under the line limit in separation.test.js.
6. THE separation.test.js file SHALL keep passing and SHALL list every new pure module in its pure-module checks.

### Requirement 15: Tests

**User Story:** As a maintainer, I want automated tests for the new behaviour, so that changes stay safe.

#### Acceptance Criteria

1. THE test suite SHALL cover Validator results for empty names, duplicate task names, hour values out of range, task count limits (below 2 and above 12) and agent counts outside 2 to 4.
2. THE test suite SHALL check that resetting returns Crew_Data equal to the Sample.
3. THE test suite SHALL check that the Cost_Row values equal the values returned by totalCost and compareSlowest for the same Crew_Data.
4. THE test suite SHALL include a fast-check property that, FOR ALL valid edited tables with 2 to 12 tasks, 2 to 4 agents and hours from 0 to 99 in 0.5 steps, the fair split from the Kit satisfies EF1 for every agent pair.
5. WHEN the visitor runs "npx vitest run", THE test suite SHALL pass with no failing tests.

### Requirement 16: Accessibility

**User Story:** As a visitor using a keyboard or assistive technology, I want the editable table to be fully usable, so that I can enter my own data.

#### Acceptance Criteria

1. THE Renderer SHALL give every input and button a visible label or an accessible name.
2. THE Ghost_Crew_App SHALL allow every edit action, including add, remove, agent count, reset and deal, to be done with the keyboard alone.
3. THE Renderer SHALL give every interactive control a target at least 44px by 44px.
4. WHILE a control has keyboard focus, THE Renderer SHALL show a visible focus ring using the existing focus style.
5. WHEN a Deal finishes, THE Ghost_Crew_App SHALL announce the result and the Cost_Row text once in the Live_Region.
6. WHEN the visitor adds or removes a task, or changes the agent count, THE Ghost_Crew_App SHALL announce the new count once in the Live_Region.
7. WHILE the visitor's system requests reduced motion, THE Ghost_Crew_App SHALL skip movement animations for new and removed rows and for the Deal.
8. WHEN the viewport is 360px wide, THE Ghost_Crew_App SHALL show the page without page-level horizontal scrolling, and THE Hours_Table SHALL scroll sideways inside its own box.
9. WHEN the visitor removes a task row, THE Ghost_Crew_App SHALL move keyboard focus to a control that remains in the Hours_Table.

### Requirement 17: Style, wording and scope limits

**User Story:** As the product owner, I want the change to fit the existing look and scope, so that the app stays consistent.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL reuse the existing styles and tokens in apps/agents/styles.css for all new controls.
2. THE Ghost_Crew_App SHALL add no new dependencies.
3. THE Ghost_Crew_App SHALL NOT use the word "demo" in any UI text, code identifier or comment.
4. THE Ghost_Crew_App SHALL NOT mention a fallback in any UI text.
5. THE implementation SHALL leave the apps/chores folder and the bench folder unchanged.
6. THE implementation SHALL change the kit folder only by adding totalCost and its tests.
7. THE implementation SHALL NOT commit any change to git.
8. WHEN all work is done, THE final report SHALL list the files changed, the test count from "npx vitest run", the Cost_Row numbers for the unedited Sample, and anything not done.
