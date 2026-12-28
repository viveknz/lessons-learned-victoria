# Build log

Who did what, for the community post. Prompts are Vivek's own words, spelling included.

## Agents
- Quest 4 app and database permission fix: Claude Code
- Quest 5 plan, build, tests and deployment: Claude, working on the project folder through the desktop app, with Vivek setting the direction

## Round 1: plan
Prompts:
- "I am thinking of emergency ED in hospital or emergency management team operations who take emergency calls."
- "what emergencies do we have in victoria?"
- "we need to take open data so this has to be something real"
- "we could introduce map and show timeline of the emergencies"
- "ensure we have good open source data that can be used"

Result: `PLAN.md`. Sources were kept or dropped based on their licence.

## Round 2: improve the plan
Prompt:
- "we need a strong winning theme. a hero such as map which help. and satisfy all requirements. a real world scenario has option to win. we need to think like what most have not done."
- "check out the rules they are saying the built in agents need to build using the plan and iterate?"

Result: the `plans/` folder, using `RAG_TEMPLATE.md` for the assistant. The map became the first screen, and the region briefing was added.

## Round 3: test and fix
- The deployment check rejected three loose type conversions. Fixed them instead of skipping the check.
- Screenshots showed the Melbourne inset covering part of Hume, a label on a border and a to-do card that turned dark. Fixed.
- Dates showed an exact day where the reports only give a month. The app now shows the month.
- Asked the assistant ten questions, five it should answer and five it should refuse or limit. Nine were right. One, about problems that repeat across disasters, was vague.

## Round 4: live test
- Ran 18 checks against the deployed app. 17 passed.
- The one that failed: the assistant could not say what was still open in a saved briefing, because it read only one passage per note. It now reads several, and headings stay with their lists.
- That was only half of it. The live check failed again, because each passage of a briefing began with "Status: not stated" and the model took that as the answer. That line is now left out when there is no status.

## Round 5: side panel, icon and thumbnail
Prompt:
- "the todo list is still there. we need a collapsible side panel showing about section, glossary, citations and links, australia map with victoria high lighted. application icon and thumb nail for video"

Result: the to-do page left the menu (its address still works for the Quest 4 entry). Added a side panel that closes and remembers it, a glossary taken from the reports, a source list built from the notes, an Australia map, and an app icon.

## Round 6: look and layout
Prompts:
- "the menu name should not be about.. instead it should be a hamburger icon"
- "the page looks somewhat clumsy check for display corrections, colour themes, fontgs , menu positioning"

Result: new font, white pages with the map on sea blue, page menu moved to the right, fewer underlines, and details kept beside the map in narrower windows.

## Round 7: work view, icons and hover
Prompts:
- "any map feature to indicate the work that were planned, ongoing"
- "Add icons for bush fire , flood , storm etc.. to make it more attractive?"
- "Hovering the map sections has no info"

Result: a second map view shows the recommendations still open in each region. Icons mark each type of emergency. Hovering over a region shows what hit it and how much work was open. A click test found that the timeline's connecting line covered half of each button, and that was fixed.

## Round 8: the takeaway, and data to 2026
Prompts:
- "Any data upto 2026? Do we need a top line showing some sort of metric? Mention about angel hack appquest?"
- "There is still no metric that summarises whats going on. think from what the value of the applicaiton is and the take away should be . not just an app for app sake"
- "the black outline on selection is bad it should probably be orange?"
- "Lessons learned victoria is small, menu is now right shifted which is odd"

Result:
- Used the October 2026 progress report. The old notes said 7 of 10 fire recommendations were open. All 17 are now included, and 9 are open.
- Added February 2024, the 2024-25 Grampians fires and January 2026. All 16 asthma recommendations are included too.
- The page now opens with the answer: 102 of 113 promised actions are done or closed, 11 are open, and the last ones are slow.
- Added "Don't count on these yet" and the pattern of phones and power failing.
- A check removed the 2019-20 fires from that pattern, because the reports showed a program to strengthen phone networks, not a failure.

## Round 9: a stricter assistant
- Live questions showed the assistant naming emergencies with power failures that the notes did not support.
- Added a rule that a plan or risk is not proof something happened, and rewrote one note that read that way.
- Compared two models on the same nine questions. Llama 3.3 70B still named wrong events. GPT OSS 120B gave the right four, so the app now uses it.

## Round 10: a clearer question, and numbers that open
Prompts:
- "2009 is missing the bushfire highlight."
- "Should it say something like Victoria emergency status or something relevant and make sense .. hook?"
- "there is no link to the metric. should open the open items and relevant fixes."

Result:
- The page now asks "Is Victoria ready for the next disaster?" and answers it. "Emergency status" was avoided because it could be mistaken for live warnings.
- Black Saturday is shaded on the map, using a few facts from the national disaster hub and the CFA.
- Every block in the progress bar opens its fixes. All 113 actions are listed, and the counts match the official totals.

- "this should say what this map is about and provide hint to hover the map and click": the map now has a heading that changes with the view, and a hint.
- "instead of Is Victoria ready for the next disaster? should it be is Victoria ready for next emergency.. Victoria emergency preparedness analysis?": both used. The question is now the headline and the second phrase says what the page is.

## Round 11: the map leads
Prompt: "need to rethink the layout for this .. map is the hero"

Result: the map and timeline now fill the first screen. The question, the answer and the progress bar sit on the left, and details open on the right. The supporting lists moved below. On phones the map comes before the numbers.

## Round 12: colour with a meaning, and lists that fold
Prompts:
- "need some colours to sections and headings.. looks too plain"
- "this section "still open", "lessons to keep in mind" should be collapsible"

Result: a deep green header, coloured headings, and section bars that open and close. Amber is open, blue is a lesson, green is complete and grey is closed, on every page.

## Round 13: COVID-19, and ideas from other apps
Prompts:
- "analyse all other quest submission and any similar online apps to borrow some good features"
- "does these emergencies cover covid?"

Read about 35 Quest 5 posts, the UK government inquiry dashboards, UK Inquiry Tracker and Victoria's own implementation tracker.

Borrowed:
- Totals counted by the database, not the model
- Suggested related notes, using the vectors already stored
- Search and CSV download for the 113 actions, and a link to the official tracker

Left out: knowledge graph, streaming, dark mode and AI-written tags. They would not help answer the question on the first page.

COVID-19 was missing. It is now on the timeline, from the Inspector-General's review of the Triple Zero surge (CC BY 4.0). Its 8 recommendations are in one note without a status, because no public progress report was found.

## Round 14: the other pages, a code audit and the documents
Prompts:
- "Do full code audit, add comments, page links, the part of the code which prepared the data and automations."
- "Verify all pages notes , statusboard and ask - check for any enhancements.. we were too focused only on the main page."
- "Is RAG functionality well explained and covered?"
- "do we need to think about knowledge graph or knowledge domain?"

Result:
- Notes: the empty first screen now shows which problems come back in three or more emergencies. Power outages are in five. Rows show the emergency, and filters stay while you read.
- Status board: totals at the top, and a section for reviews with no public progress report.
- Ask: "How the assistant works", and "How this answer was found" under each answer.
- Knowledge graph: no graph database. Links between notes already say how they relate, and the topic table shows the useful part.
- The scripts that prepared the notes, actions and maps are now in the project. Each one stops if its numbers don't match the reports.
- The audit found that the plans still described the first version, and that a preview copy had an older assistant without the stricter rules. Both were fixed before deploying.

## Round 15: feedback from using the live app

Prompts:
- "Can this be put on the map instead ?" (the view switch and the filters)
- "i need clear button like for these navigation"
- "where is save as a note"

Result:
- The view switch and the filters are now on the map.
- The menu looks like buttons, and the page you are on is amber.
- Each page says which question it answers.
- The button in a region briefing now says "Save this briefing as a note".
- In a narrow window, the table of problems comes before the long list of notes.
