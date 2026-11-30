# Requirements Document

## Introduction

The Ghost Crew app (apps/agents) has an editable Hours_Table. This feature adds two things on top of it. First, a visitor can import the open issues of a public GitHub repository as tasks. Second, a visitor can copy a share link that carries the current table in the URL hash, and the page loads a valid shared table on start.

Every crew change from import or from a shared link goes through the existing onCrewChanged path and the existing validateCrewData check. All splitting and fairness still come from /kit. The folders kit/, mcp/, bench/ and apps/chores are not touched. No new dependencies are added and nothing is committed.

## Glossary

- **Ghost_Crew_App**: The app in apps/agents.
- **Kit**: The shared fairness module in /kit. It is the only place that computes splits and fairness checks.
- **Hours_Table**: The editable table under the heading "Estimated hours per task".
- **Crew_Data**: The current table contents, `{ tasks, agents, hours }`, as defined in crew.js.
- **Sample**: The original data in data.js.
- **TASK_MAX**: The constant in data.js for the maximum task count (12).
- **TASK_MIN**: The constant in data.js for the minimum task count (2).
- **DEFAULT_HOUR**: The constant in data.js for the default hours value (4).
- **validateCrewData**: The pure function in crew.js that checks Crew_Data and returns field messages and a valid flag.
- **onCrewChanged**: The function in events.js that every crew edit and Reset passes through. It stops a Deal, clears results, validates, re-renders the table and sets the guidance text.
- **Live_Region**: The existing polite live region with id "live-region".
- **Import_Form**: The form near the Hours_Table with a text input labelled "GitHub repo" (placeholder "owner/repo") and an "Import issues" button.
- **Repo_Slug**: The text in the "GitHub repo" input in the form owner/repo, after leading and trailing whitespace is removed. The owner part holds 1 to 39 characters from letters, digits and hyphens. The repo part holds 1 to 100 characters from letters, digits, hyphens, underscores and periods.
- **Import_Message**: The text element next to the Import_Form that shows import errors and the import result.
- **Issue_Item**: One element of the GitHub issues response, with a number, a title and optionally a pull_request field.
- **Issue_Loader**: The module github.js. It holds only the fetch call and the parsing of the response. It builds no DOM and does not change Crew_Data.
- **Issue_Result**: The value the Issue_Loader returns: either `{ ok: true, issues }` with each issue holding a number and a title, or `{ ok: false, reason }` where reason is one of invalid, not_found, rate_limit, network, too_few.
- **Issue_Crew_Converter**: The pure function in crew.js that turns issues and the current Crew_Data into a new Crew_Data.
- **Share_Codec**: The module share.js. It holds pure encode and decode functions and uses no DOM, window or location.
- **Share_Hash**: The text the Share_Codec produces from Crew_Data. It uses only URL-safe characters.
- **Hash_Max_Length**: The maximum accepted length of a Share_Hash, held as a constant in data.js.
- **Link_Writer**: The browser I/O module link.js. It updates the address bar with history.replaceState and writes to the clipboard. It builds no DOM.
- **Copy_Link_Button**: The "Copy link" button placed near the "Reset to sample" button.
- **Link_Field**: A read-only text field with a visible label, shown when the clipboard write fails. It holds the full share URL.
- **Renderer**: The render modules (render.js, render-table.js, render-result.js, render-focus.js, render-util.js). They are the only modules that build DOM.
- **Event_Wiring**: events.js, the only module that attaches listeners.
- **App_Entry**: app.js, which only wires modules and reads location.hash once at start.
- **Separation_Test**: apps/agents/separation.test.js.
- **Fake_Fetch**: A test double passed to the Issue_Loader in place of the global fetch. Tests never use the real network.

## Requirements

### Requirement 1: Import form

**User Story:** As a visitor, I want a small form to enter a GitHub repo, so that I can pull its open issues into the table.

#### Acceptance Criteria

1. THE Renderer SHALL show the Import_Form near the Hours_Table.
2. THE Renderer SHALL show a text input with the visible label "GitHub repo" and the placeholder "owner/repo".
3. THE Renderer SHALL show a button labelled "Import issues" in the Import_Form.
4. WHEN the visitor presses Enter in the "GitHub repo" input, THE Ghost_Crew_App SHALL submit the Import_Form.
5. THE Renderer SHALL give the input and the button a target size of at least 44px by 44px and a visible focus ring.
6. WHILE the viewport is 360px wide, THE Renderer SHALL keep the Import_Form fully visible without horizontal scrolling.

### Requirement 2: Validate the repo input

**User Story:** As a visitor, I want a clear message when my repo text is wrong, so that I can fix it before any request is sent.

#### Acceptance Criteria

1. WHEN the Import_Form is submitted, THE Issue_Loader SHALL check the Repo_Slug against the Repo_Slug rules before any request is made.
2. IF the Repo_Slug does not match the Repo_Slug rules, THEN THE Ghost_Crew_App SHALL show the Import_Message "Use owner/repo." and make no request.
3. IF the Repo_Slug is empty, THEN THE Ghost_Crew_App SHALL show the Import_Message "Use owner/repo." and make no request.

### Requirement 3: Fetch open issues

**User Story:** As a visitor, I want the app to read the open issues of a public repo, so that I do not need a GitHub account or token.

#### Acceptance Criteria

1. WHEN a valid Repo_Slug is submitted, THE Issue_Loader SHALL request https://api.github.com/repos/{owner}/{repo}/issues?state=open&per_page=30 with no authentication header.
2. THE Issue_Loader SHALL drop every Issue_Item that has a pull_request field.
3. THE Issue_Loader SHALL keep the first TASK_MAX remaining Issue_Items in the order the response returned them.
4. IF fewer than 2 Issue_Items remain after pull requests are dropped, THEN THE Issue_Loader SHALL return an Issue_Result with reason too_few.
5. IF the response status is 404, THEN THE Issue_Loader SHALL return an Issue_Result with reason not_found.
6. IF the response status is 403 or 429, THEN THE Issue_Loader SHALL return an Issue_Result with reason rate_limit.
7. IF the request throws, or the response has any other non-success status, or the body is not a JSON array, THEN THE Issue_Loader SHALL return an Issue_Result with reason network.
8. THE Issue_Loader SHALL return an Issue_Result and never throw to its caller.
9. THE Issue_Loader SHALL accept the fetch function as a parameter so that tests can pass a Fake_Fetch.

### Requirement 4: Turn issues into a crew

**User Story:** As a visitor, I want each issue to become a task with sensible default hours, so that I only adjust numbers.

#### Acceptance Criteria

1. WHEN the Issue_Crew_Converter receives issues, THE Issue_Crew_Converter SHALL name each task "#<number> <title>" cut to at most 40 characters.
2. THE Issue_Crew_Converter SHALL give every agent DEFAULT_HOUR for every imported task.
3. THE Issue_Crew_Converter SHALL keep the agent names and the agent count of the current Crew_Data.
4. THE Issue_Crew_Converter SHALL return a new Crew_Data and leave its argument unchanged.
5. WHEN the Issue_Crew_Converter receives issues from the Issue_Loader, THE Issue_Crew_Converter SHALL return a Crew_Data that passes validateCrewData.
6. THE Issue_Crew_Converter SHALL use no DOM and no browser API.

### Requirement 5: Apply the import

**User Story:** As a visitor, I want the import to behave like any other edit, so that results and guidance stay consistent.

#### Acceptance Criteria

1. WHEN the Issue_Loader returns ok, THE Event_Wiring SHALL pass the Issue_Crew_Converter result to onCrewChanged.
2. WHEN onCrewChanged receives an imported Crew_Data, THE Ghost_Crew_App SHALL stop a running Deal, clear the results, validate the table, and show the edited guidance text "Your tasks, split fairly between your agents."
3. WHEN the Issue_Loader returns ok, THE Ghost_Crew_App SHALL show the Import_Message "Imported N issues. Adjust the hours, then deal." where N is the number of imported tasks.
4. WHEN the Issue_Loader returns ok, THE Ghost_Crew_App SHALL announce the same text once in the Live_Region, after onCrewChanged has run.
5. IF the Issue_Loader returns not ok, THEN THE Ghost_Crew_App SHALL keep the current Crew_Data unchanged.

### Requirement 6: Import messages

**User Story:** As a visitor, I want short plain messages when an import fails, so that I know what to do next.

#### Acceptance Criteria

1. IF the Issue_Result reason is invalid, THEN THE Ghost_Crew_App SHALL show the Import_Message "Use owner/repo."
2. IF the Issue_Result reason is not_found, THEN THE Ghost_Crew_App SHALL show the Import_Message "Repo not found or private."
3. IF the Issue_Result reason is rate_limit, THEN THE Ghost_Crew_App SHALL show the Import_Message "GitHub limit reached. Try again in a few minutes."
4. IF the Issue_Result reason is network, THEN THE Ghost_Crew_App SHALL show the Import_Message "Could not reach GitHub."
5. IF the Issue_Result reason is too_few, THEN THE Ghost_Crew_App SHALL show the Import_Message "Need at least 2 open issues."
6. THE Ghost_Crew_App SHALL take every Import_Message from fixed strings in data.js and never show raw error text, status codes or response bodies.
7. WHEN an Import_Message is shown, THE Ghost_Crew_App SHALL announce the same text once in the Live_Region.
8. WHEN the visitor submits the Import_Form again, THE Ghost_Crew_App SHALL clear the previous Import_Message before the new request starts.

### Requirement 7: Loading state

**User Story:** As a visitor, I want feedback while the import runs, so that I do not submit twice.

#### Acceptance Criteria

1. WHILE an import request is running, THE Renderer SHALL disable the "Import issues" button and show the label "Importing..."
2. WHILE an import request is running, THE Event_Wiring SHALL ignore any further submit of the Import_Form.
3. WHEN an import request finishes with any Issue_Result, THE Renderer SHALL enable the button and restore the label "Import issues".
4. THE Ghost_Crew_App SHALL hold the loading flag in state.js and not in events.js or the Renderer.

### Requirement 8: Copy link

**User Story:** As a visitor, I want to copy a link that holds my table, so that I can share it with someone else.

#### Acceptance Criteria

1. THE Renderer SHALL show the Copy_Link_Button near the "Reset to sample" button, labelled "Copy link", with a target size of at least 44px by 44px and a visible focus ring.
2. WHEN the visitor activates the Copy_Link_Button, THE Share_Codec SHALL encode the task names, agent names and hours of the current Crew_Data into a Share_Hash.
3. WHEN the Share_Hash is created, THE Link_Writer SHALL set the address bar hash to the Share_Hash using history.replaceState.
4. WHEN the address bar is updated, THE Link_Writer SHALL write the full page URL to the clipboard.
5. WHEN the clipboard write succeeds, THE Ghost_Crew_App SHALL announce "Link copied." once in the Live_Region.
6. IF the clipboard write fails, THEN THE Renderer SHALL show the Link_Field holding the full URL and THE Event_Wiring SHALL select its text.
7. IF the clipboard write fails, THEN THE Ghost_Crew_App SHALL show no error text.
8. THE Renderer SHALL give the Link_Field a visible text label.

### Requirement 9: Copy link availability

**User Story:** As a visitor, I want the link button to follow the same rule as Deal, so that I cannot share a broken table.

#### Acceptance Criteria

1. WHILE validateCrewData reports the Crew_Data as not valid, THE Renderer SHALL disable the Copy_Link_Button.
2. WHILE the Copy_Link_Button is disabled, THE Renderer SHALL show the same reason text as for Deal, "Fix the highlighted fields to deal.", or an equivalent reason from data.js tied to the same validation result.
3. WHEN validateCrewData reports the Crew_Data as valid, THE Renderer SHALL enable the Copy_Link_Button.

### Requirement 10: Load a shared table

**User Story:** As a visitor who opens a shared link, I want to see the shared table, so that I start from my friend's numbers.

#### Acceptance Criteria

1. WHEN the page loads, THE App_Entry SHALL read location.hash once and pass the text to the Share_Codec.
2. WHEN the Share_Codec decodes the hash to a Crew_Data that passes validateCrewData, THE Ghost_Crew_App SHALL load that Crew_Data instead of the Sample.
3. WHEN a shared Crew_Data is loaded, THE Ghost_Crew_App SHALL show the edited guidance text.
4. IF the hash is missing, empty or not a valid Share_Hash, THEN THE Ghost_Crew_App SHALL load the Sample and show no message about the hash.
5. IF the decoded Crew_Data does not pass validateCrewData, THEN THE Ghost_Crew_App SHALL load the Sample and show no message about the hash.
6. THE App_Entry SHALL read location.hash only at start and not in response to later events.

### Requirement 11: Share codec

**User Story:** As a developer, I want a pure encode and decode pair, so that links are safe to build and read.

#### Acceptance Criteria

1. THE Share_Codec SHALL provide an encode function that turns a Crew_Data into a Share_Hash and a decode function that turns text into a Crew_Data or null.
2. FOR ALL valid Crew_Data, decoding the result of encoding SHALL produce a Crew_Data equal to the original (round-trip property).
3. IF the text to decode is not a string, is empty, is not a valid Share_Hash, or has been altered so that it no longer decodes to the expected shape, THEN THE Share_Codec SHALL return null.
4. IF the text to decode is longer than Hash_Max_Length, THEN THE Share_Codec SHALL return null without decoding it.
5. THE Share_Codec SHALL check that a decoded value has string task names, string agent names and number hours in rows that match the task count and agent count, and return null otherwise.
6. THE Share_Codec SHALL return null and never throw for any input.
7. THE Share_Codec SHALL support names with non-ASCII characters, spaces and URL-reserved characters.
8. THE Share_Codec SHALL use no DOM, window or location.
9. FOR ALL valid Crew_Data with TASK_MAX tasks, AGENT_MAX agents and names of 40 characters, THE Share_Codec SHALL produce a Share_Hash no longer than Hash_Max_Length.

### Requirement 12: Safe handling of outside text

**User Story:** As a visitor, I want imported and shared text to be shown as plain text, so that a bad link or issue title cannot run code.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL pass decoded hash data through validateCrewData before it uses the data.
2. THE Ghost_Crew_App SHALL show issue titles and decoded names only as text content or input values.
3. THE Ghost_Crew_App SHALL use no eval, no Function constructor and no innerHTML on any decoded or fetched text.
4. THE Issue_Loader SHALL use only the number and title of each Issue_Item and ignore all other fields.

### Requirement 13: Separation of concerns

**User Story:** As a maintainer, I want each concern in its own file, so that no file mixes state, rendering, events and data.

#### Acceptance Criteria

1. THE Issue_Loader in github.js SHALL contain only the request and response parsing and use no DOM.
2. THE Share_Codec in share.js SHALL be pure and use no DOM, window or location.
3. THE Issue_Crew_Converter SHALL live in crew.js.
4. THE Renderer SHALL build all new DOM, and Event_Wiring SHALL attach all new listeners.
5. THE App_Entry SHALL only wire modules and read location.hash once at start, and SHALL stay within the existing line limit of the Separation_Test.
6. THE Separation_Test SHALL list share.js as a pure module and github.js and link.js as I/O modules that use no DOM.
7. THE Ghost_Crew_App SHALL compute all splits and fairness checks only through Kit functions.
8. THE Ghost_Crew_App SHALL leave the folders kit/, mcp/, bench/ and apps/chores unchanged.
9. THE Ghost_Crew_App SHALL add no new dependency.

### Requirement 14: Accessibility and layout

**User Story:** As a visitor who uses a keyboard or a screen reader, I want the new controls to work for me, so that I can use import and share without a mouse.

#### Acceptance Criteria

1. THE Renderer SHALL connect each new input to a visible label.
2. THE Ghost_Crew_App SHALL make the "GitHub repo" input, the "Import issues" button and the Copy_Link_Button reachable and operable by keyboard alone.
3. THE Renderer SHALL show a visible focus ring on every new control.
4. THE Ghost_Crew_App SHALL write every new message to the existing Live_Region and announce each message once.
5. WHILE the visitor has reduced motion enabled, THE Renderer SHALL show no animation for the new controls and messages.
6. WHILE the viewport is 360px wide, THE Renderer SHALL show all new controls without horizontal scrolling and with target sizes of at least 44px.
7. THE Renderer SHALL reuse the existing styles and tokens for the new controls.

### Requirement 15: Wording

**User Story:** As a visitor, I want plain wording, so that the page stays easy to read.

#### Acceptance Criteria

1. THE Ghost_Crew_App SHALL use the banned word listed in the project brief in no source file, test, UI text or document for this feature.
2. THE Ghost_Crew_App SHALL show no UI text that mentions a fallback.

### Requirement 16: Tests

**User Story:** As a maintainer, I want tests for every new module, so that changes stay safe.

#### Acceptance Criteria

1. THE share.test.js file SHALL include a fast-check property that every valid Crew_Data encodes and decodes to an equal Crew_Data.
2. THE share.test.js file SHALL include tests that invalid hashes, tampered hashes and input longer than Hash_Max_Length return null.
3. THE github.test.js file SHALL use a Fake_Fetch to test success, pull requests skipped, a 404 response, a 403 rate limit response, a network error and fewer than 2 issues.
4. THE github.test.js file SHALL test that the request URL equals the specified URL with no authentication header and that at most TASK_MAX issues are returned in response order.
5. THE crew.test.js file SHALL test that the Issue_Crew_Converter keeps the agents, gives every agent DEFAULT_HOUR, trims names to 40 characters, and returns a Crew_Data that passes validateCrewData.
6. THE test suite SHALL never call the real network.
7. WHEN the command `npx vitest run` is run, THE test suite SHALL pass, including the updated Separation_Test.
