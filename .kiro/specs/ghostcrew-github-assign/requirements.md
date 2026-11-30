# Requirements Document

## Introduction

After the fair split of imported GitHub issues in the Agents app (apps/agents), the developer still has to tell each AI agent which issues are theirs. This feature adds "Send to GitHub": it writes the kit's result back to GitHub as one label per issue, for example "agent:pixel", so each agent or an orchestrator can pick up its own issues from GitHub. The kit decides the split. This feature only writes the kit's result back as labels and never computes or changes an assignment.

Scope: only apps/agents changes, plus this spec folder. The folders kit/, mcp/, bench/ and apps/chores are not touched.

## Glossary

- **Agents_App**: The web app in apps/agents that imports tasks, runs the fair split and shows the result.
- **Kit**: The shared fairness module in /kit. The Kit alone decides which agent gets which task.
- **Kit_Result**: The assignment produced by the Kit's round robin for the current crew data.
- **Crew_Data**: The Agents_App record of tasks, agents, hours, strengths and per-row origins.
- **Origin**: The per-row entry in Crew_Data that records where a row came from. Kinds are imported (GitHub issue or Kiro task), sample and manual.
- **GitHub_Import**: A table built from open GitHub issues by issuesToCrewData in import-crew.js.
- **Imported_Issue**: A row whose Origin came from a GitHub_Import and carries an issue number.
- **Manual_Row**: A row the visitor added by hand. A Manual_Row has no issue number.
- **Repo_Ref**: The GitHub repository owner and name stored in Crew_Data by a GitHub_Import.
- **Fair_Split_Result**: The state after the deal has ended or Skip to end has been used, with the Kit_Result available.
- **Agent_Label**: The text "agent:" followed by the agent name lowercased with spaces replaced by hyphens, for example "agent:pixel".
- **Stale_Agent_Label**: A label on an issue that starts with "agent:" and differs from the Agent_Label of the agent the Kit assigned to that issue.
- **Label_Collision**: Two or more agents in Crew_Data whose Agent_Labels are identical, for example "Pixel" and "pixel", or "Mo Li" and "mo-li".
- **Assign_Module**: The new pure module assign.js, with no DOM and no fetch.
- **Action**: An object `{ number, label, removeLabels }` produced by the Assign_Module for one Imported_Issue.
- **Writer**: The new module github-write.js that performs the GitHub HTTP calls through an injected fetch function.
- **Send_Section**: The "Send to GitHub" section under the result, next to "Copy link", holding the token input, the explanation line and the Send button.
- **Token_Input**: The single password input labelled "GitHub token" inside the Send_Section.
- **Send_Button**: The button labelled "Send to GitHub" inside the Send_Section.
- **Status_Line**: The single live-region line that shows progress and result of a send.
- **Token**: The GitHub fine-grained access token typed into the Token_Input.
- **Failure_Reason**: One of the fixed reasons 401, 403_404, rate_limit or network that the Writer returns when a request fails.
- **Message_Table**: The table in data.js that maps each Failure_Reason to its fixed message text.
- **Coach**: The Agents_App coach that shows a line for each step.
- **Share_Link**: The URL that encodes Crew_Data so that the visitor can share it.

## Requirements

### Requirement 1: Keep issue number, labels and repo in imported crew data

**User Story:** As a developer, I want the import to keep each issue's number, labels and the repo it came from, so that Send to GitHub can address each issue without parsing the task name.

#### Acceptance Criteria

1. WHEN issuesToCrewData builds Crew_Data from issues, THE Agents_App SHALL store for each row an Origin of kind imported that holds the area, the issue number and the issue labels.
2. WHEN issuesToCrewData builds Crew_Data from a GitHub_Import, THE Agents_App SHALL store the Repo_Ref owner and name in Crew_Data.
3. WHEN reestimateHours runs on Crew_Data, THE Agents_App SHALL keep the issue number, labels and Repo_Ref unchanged.
4. WHEN an issue carries a label whose name starts with "agent:", THE Issue_Loader SHALL keep that label in full, without cutting it to LABEL_LENGTH_MAX and without counting it against LABEL_MAX, so that every Stale_Agent_Label on the issue is known.
5. WHEN a row is built from a Kiro tasks.md import or added by hand, THE Agents_App SHALL give that row an Origin without an issue number.
6. THE Agents_App SHALL read the issue number from the Origin and never from the task name.

### Requirement 2: Pure assignment actions

**User Story:** As a developer, I want a pure module that turns the kit's result into label actions, so that what is sent always matches what the kit decided.

#### Acceptance Criteria

1. WHEN the Assign_Module receives Crew_Data and a Kit_Result, THE Assign_Module SHALL return one Action for each Imported_Issue.
2. THE Assign_Module SHALL set the label of each Action to the Agent_Label of the agent that the Kit_Result assigned to that issue.
3. WHEN an agent name contains capital letters or spaces, THE Assign_Module SHALL lowercase the name and replace each space with a hyphen to form the Agent_Label.
4. WHEN a row is a Manual_Row or has no issue number, THE Assign_Module SHALL return no Action for that row.
5. WHEN an Imported_Issue has a Stale_Agent_Label, THE Assign_Module SHALL list that label in the removeLabels of the Action for that issue.
6. WHEN an Imported_Issue already has the same Agent_Label that the Action would add, THE Assign_Module SHALL leave that label out of removeLabels.
7. THE Assign_Module SHALL read the assignment from the Kit_Result and SHALL NOT compute or change any assignment.
8. THE Assign_Module SHALL run without DOM access and without network access.
9. WHEN the Assign_Module receives the same Crew_Data and Kit_Result twice, THE Assign_Module SHALL return equal Action lists.

### Requirement 3: Label collision check

**User Story:** As a developer, I want to be told when two agents would get the same label, so that I do not label issues of different agents with one name.

#### Acceptance Criteria

1. THE Assign_Module SHALL provide a pure collision check that returns whether Crew_Data contains a Label_Collision.
2. WHEN two agents have identical Agent_Labels, THE collision check SHALL report a Label_Collision.
3. WHEN all agents have different Agent_Labels, THE collision check SHALL report no Label_Collision.
4. THE collision check SHALL only detect duplicates and SHALL NOT change an assignment, an agent name or an Action.
5. WHILE a Label_Collision exists, THE Send_Button SHALL be disabled.
6. WHILE a Label_Collision exists, THE Status_Line SHALL show one short explanation text taken from a single new constant in data.js.
7. WHEN the Label_Collision is resolved, THE Agents_App SHALL clear the explanation from the Status_Line and enable the Send_Button, provided the other conditions of Requirement 4 hold.

### Requirement 4: Visibility and enabling of the Send section

**User Story:** As a developer, I want the Send to GitHub section to appear only when sending makes sense, so that I am not offered an action that cannot work.

#### Acceptance Criteria

1. WHILE Crew_Data comes from a GitHub_Import and the Fair_Split_Result exists, THE Agents_App SHALL show the Send_Section under the result next to "Copy link".
2. WHILE Crew_Data is the sample, THE Agents_App SHALL hide the Send_Section.
3. WHILE Crew_Data comes from a Kiro tasks.md import, THE Agents_App SHALL hide the Send_Section.
4. WHILE Crew_Data contains at least one Manual_Row, THE Agents_App SHALL hide the Send_Section.
5. WHILE the deal has not ended and Skip to end has not been used, THE Agents_App SHALL keep the Send_Button disabled.
6. WHEN an edit clears the Fair_Split_Result, THE Agents_App SHALL disable the Send_Button.
7. WHILE a send is running, THE Agents_App SHALL keep the Send_Button disabled.
8. THE Agents_App SHALL enable the Send_Button only WHILE the Send_Section is eligible under criteria 1 to 7, no Label_Collision exists and the Token_Input is not empty.

### Requirement 5: Send section content

**User Story:** As a developer, I want a clear and minimal form for the token, so that I know what the token is used for.

#### Acceptance Criteria

1. THE Send_Section SHALL contain one Token_Input labelled "GitHub token" with type="password" and autocomplete="off".
2. THE Send_Section SHALL contain the Send_Button labelled "Send to GitHub".
3. THE Send_Section SHALL show the line "Needs a fine-grained token with Issues: read and write on this repo. Used once, never stored." under the Token_Input.
4. THE Send_Section SHALL contain no other new visible text apart from the Status_Line messages and the agent label tags defined in this document.
5. THE Agents_App SHALL define every new text constant and the Message_Table in data.js.
6. THE Agents_App SHALL NOT use innerHTML with task names, agent names or label names when building the Send_Section, the Status_Line or the agent label tags.

### Requirement 6: Sending labels to GitHub

**User Story:** As a developer, I want one click to label every imported issue with its agent, so that each agent can pick up its own issues from GitHub.

#### Acceptance Criteria

1. WHEN the visitor clicks the enabled Send_Button, THE Writer SHALL process the Actions in order, one request at a time, starting at the first Imported_Issue.
2. WHEN the Writer processes an Action, THE Writer SHALL send POST to `https://api.github.com/repos/{owner}/{repo}/issues/{number}/labels` with the JSON body `{"labels":["<label>"]}`, using the owner and name from the Repo_Ref.
3. THE Writer SHALL send the headers `Authorization: Bearer <token>`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28` with every request.
4. WHEN an Action lists labels in removeLabels, THE Writer SHALL send DELETE to `https://api.github.com/repos/{owner}/{repo}/issues/{number}/labels/{name}` for each listed label before the POST for that issue, with the same headers and with the label name URL-encoded.
5. WHEN a DELETE request answers 404 because the label is already gone, THE Writer SHALL continue with the next request.
6. THE Writer SHALL send requests only to the host api.github.com over https.
7. THE Writer SHALL receive its fetch function by injection and SHALL return data without throwing.
8. WHEN the visitor clicks the Send_Button again after a partial failure, THE Agents_App SHALL start over from the first Imported_Issue and SHALL keep no resume state.
9. WHEN the send is repeated for issues that already carry the correct Agent_Label, THE Writer SHALL leave each issue with exactly one "agent:" label.

### Requirement 7: Progress and result messages

**User Story:** As a developer, I want to see progress and a clear result, so that I know whether all issues were labelled.

#### Acceptance Criteria

1. WHILE a send is running, THE Status_Line SHALL show "Sending <n> of <total>..." where n is the position of the issue being processed and total is the number of Actions.
2. WHEN every Action has succeeded, THE Status_Line SHALL show "Sent. <total> issues labelled."
3. IF a request answers 401, THEN THE Status_Line SHALL show "That token was not accepted."
4. IF a request answers 404, or answers 403 without an x-ratelimit-remaining response header of 0, on a POST, THEN THE Status_Line SHALL show "That token cannot edit issues on this repo."
5. IF a request answers 429, or answers 403 with an x-ratelimit-remaining response header of 0, THEN THE Status_Line SHALL show "GitHub rate limit reached. Try again later."
6. IF a request fails for any other reason, including a network error, THEN THE Status_Line SHALL show "Could not reach GitHub."
7. IF a request fails, THEN THE Writer SHALL stop without sending further requests and THE Status_Line SHALL show how many issues were labelled before the stop.
8. THE Status_Line SHALL be a live region so that assistive technology announces each change.
9. THE Agents_App SHALL show only the fixed message from the Message_Table and SHALL NOT show raw GitHub error text.

### Requirement 8: Token safety

**User Story:** As a developer, I want my token handled with care, so that it cannot leak.

#### Acceptance Criteria

1. THE Agents_App SHALL hold the Token only in the Token_Input and in a local variable for the duration of the send.
2. THE Agents_App SHALL NOT place the Token in state, the Share_Link, localStorage, sessionStorage, cookies, console output, error messages or any DOM node other than the Token_Input.
3. THE Writer SHALL NOT include the Token in any returned value or message.
4. THE Writer SHALL send the Token only to https://api.github.com.
5. WHEN a send succeeds, THE Agents_App SHALL clear the Token_Input.
6. IF a send fails, THEN THE Agents_App SHALL keep the Token_Input content so that the visitor can retry.
7. WHILE the Token_Input is empty, THE Agents_App SHALL keep the Send_Button disabled, send no request and show no message.
8. WHEN an input event changes the content of the Token_Input, THE Agents_App SHALL re-evaluate the enabled state of the Send_Button.
9. IF the Token_Input is empty when a click on the Send_Button is handled, THEN THE Agents_App SHALL send no request and show no message.

### Requirement 9: Agent label tag

**User Story:** As a developer, I want each agent card to show its label after sending, so that I can see what was written to GitHub.

#### Acceptance Criteria

1. WHEN a send succeeds, THE Agents_App SHALL show the Agent_Label as a small tag on each agent card in the fair split.
2. WHILE no send has succeeded for the current Fair_Split_Result, THE Agents_App SHALL show no Agent_Label tag.
3. WHEN an edit clears the Fair_Split_Result, THE Agents_App SHALL remove the Agent_Label tags.
4. THE Agents_App SHALL set the tag text with textContent and SHALL NOT use innerHTML.

### Requirement 10: Coach step 4 line

**User Story:** As a developer, I want the coach to point me to Send to GitHub, so that I know the next step after the split.

#### Acceptance Criteria

1. WHILE Crew_Data comes from a GitHub_Import, THE Coach SHALL show "Done. Send the split to GitHub so each agent picks up its issues." as the step 4 line.
2. WHILE Crew_Data comes from any other source, THE Coach SHALL show the current step 4 line unchanged.
3. THE Coach SHALL keep its existing prepared fallback text for every line.

### Requirement 11: Share link compatibility

**User Story:** As a developer, I want share links to keep working, so that old links still open and no secret is shared.

#### Acceptance Criteria

1. THE Share_Link SHALL NOT contain the Token.
2. WHERE the Share_Link carries issue numbers or Repo_Ref, THE Share_Link encoder SHALL write a new format version number.
3. WHEN the Agents_App opens a Share_Link written in an earlier format version, THE Agents_App SHALL decode it into valid Crew_Data.
4. WHEN a Share_Link carries no issue numbers, THE Agents_App SHALL treat the table as having no sendable issues and SHALL hide the Send_Section.

### Requirement 12: Separation of concerns and file structure

**User Story:** As a maintainer, I want each concern in its own file, so that the code follows the project rules.

#### Acceptance Criteria

1. THE Agents_App SHALL place pure Action building and the collision check in assign.js, HTTP calls in github-write.js, text constants and the Message_Table in data.js, DOM building in render-assign.js and event listeners in events-assign.js.
2. THE render-assign.js file SHALL be shorter than 250 lines.
3. THE Agents_App SHALL leave events.js at or below its current 364 lines.
4. THE app.js file SHALL only wire the new modules together.
5. THE separation.test.js file SHALL list assign.js, github-write.js, render-assign.js and events-assign.js and check their separation.
6. THE Agents_App SHALL obtain every split and fairness result from the Kit and SHALL NOT compute a split in any app file.
7. THE Agents_App SHALL use plain HTML, CSS and ES modules without frameworks.

### Requirement 13: Tests

**User Story:** As a maintainer, I want automated tests that never touch the real network, so that the feature is verified safely.

#### Acceptance Criteria

1. THE test suite SHALL include unit tests for the Assign_Module that cover the label format for names with spaces and capitals, skipped Manual_Rows, and a remove action for an existing different "agent:" label.
2. THE test suite SHALL include a fast-check property test showing that, for any valid imported Crew_Data and the Kit's round robin result, every Imported_Issue gets exactly one Action, the label of that Action names the agent the Kit assigned, and no Action exists for an issue that was not imported.
3. THE test suite SHALL include a fast-check property test showing that the collision check reports a Label_Collision exactly when two agent names map to the same Agent_Label.
4. THE test suite SHALL include Writer tests with a fake fetch that check URL, method, headers and body, request order, the mapping of 401, 403 with and without x-ratelimit-remaining of 0, 404, 429 and network errors to the fixed reasons, and that the Token never appears in any returned value or message.
5. THE test suite SHALL include events-assign tests that check the section hidden for the sample, a Kiro tasks.md import and Manual_Rows, the disabled state before the deal ends, the disabled state while the Token_Input is empty and its re-evaluation on input events, no request and no message on a click with an empty Token_Input, the progress text, the cleared input after success, the stop with the labelled count on failure, and the disabled Send_Button with the explanation on a Label_Collision.
6. THE test suite SHALL include a render test for the Agent_Label tag and the Coach step 4 line.
7. THE test suite SHALL include import tests showing that issuesToCrewData keeps the issue number, labels and Repo_Ref, and that github.js keeps a Stale_Agent_Label beyond LABEL_MAX or LABEL_LENGTH_MAX.
8. THE test suite SHALL NOT call the real network.
9. WHEN the work is complete, THE developer SHALL run `npx vitest run` and report the new total test count.
