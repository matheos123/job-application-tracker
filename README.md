Job Tracker is a single-user website built with Next.js and Firebase. It lets one person:
• keep a feed of job postings received from different AI digests,
• turn a posting into an application with one action,
• record when and where they applied, for which position, and what happened next,
• see simple statistics on progress and on which sources produce results.
The system has no authentication and no user accounts. It stores only data about jobs.
Out of scope for v1: user accounts and login, a mobile app, a Chrome extension, automatic ingestion from email, Slack or webhooks, scraping job sites, and email or push notifications



• Manage the posting feed (add one, bulk paste, skip, convert to application).
• Manage applications (create, edit, delete, change status, add notes).
• Search, filter and sort both lists.
• Dashboard with counts and per-source results.
list and save software companies for future job posting, with status like checked today, unchecked


Posting feed
• FR-P1 (Must) The user can add a posting with title, company, link and digest source. At least a title or a link is required.
• FR-P2 (Must) The user can bulk-paste multiple lines of text. Each non-empty line becomes one posting. If a line contains a URL, it is stored as the link, and the remaining text is split on common separators (dash, pipe, "at") into title and company on a best-effort basis.
• FR-P3 (Must) Each posting records the date it was added and has a state: new, applied or skipped.
• FR-P4 (Must) The feed lists postings in state new, newest first.
• FR-P5 (Must) The user can mark a posting as applied, which creates an application (see FR-A2), or skipped, which removes it from the feed.
• FR-P6 (Should) The user can open the posting link in a new tab from the feed.
• FR-P7 (Should) The user can view skipped postings and restore one to new.
• FR-P8 (Should) Duplicate detection: when adding a posting whose link already exists as a posting or application, the app warns the user before saving.
• FR-P9 (Could) The user can edit a posting before acting on it.

Applications
• FR-A1 (Must) The user can create an application with: company (required), position (required), date applied (defaults to today), applied-via source, job link, status (defaults to Applied) and notes.
• FR-A2 (Must) Converting a posting to an application pre-fills company, position, link and digest source, sets the date applied to today, and links the two records. The user can adjust the values before saving.
• FR-A3 (Must) The user can edit and delete any application. Deleting requires confirmation.
• FR-A4 (Must) Status is one of: Applied, Screening, Interview, Offer, Rejected, Ghosted, Withdrawn. The user can change it from the list without opening the edit form.
• FR-A5 (Must) Every status change is stored in a history with its date, so the app can show how long each application has been at each stage.
• FR-A6 (Must) The application list is sorted by date applied, newest first, and shows company, position, date, applied-via source, status and a link to the posting.
• FR-A7 (Must) The user can search by company, position, source or notes, and filter by status.
• FR-A8 (Should) The user can also filter by applied-via source and by date range.
• FR-A9 (Should) The list highlights applications still in Applied or Screening after a configurable number of days (default 7) with no update, so follow-ups are not forgotten.
• FR-A10 (Could) The user can record a contact (name, email) and a follow-up date per application.
• FR-A11 (Could) The user can record the salary or rate range and employment type (full-time, contract).
3.3 Dashboard
• FR-D1 (Must) The dashboard shows: total applications, active applications (Applied, Screening, Interview), interviews, offers, and rejected or ghosted.
• FR-D2 (Should) Applications per week for the last 8 weeks.
• FR-D3 (Should) For each digest source and applied-via source: number of applications and the share that reached Screening or beyond. The purpose is to show which sources are worth following.
• FR-D4 (Could) Average days from application to first response.
 applications
• id (document id)
• company (string, required)
• position (string, required)
• appliedAt (timestamp, required)
• appliedVia (string, for example "LinkedIn")
• jobUrl (string, https URL, optional)
• status (enum: applied, screening, interview, offer, rejected, ghosted, withdrawn)
• statusHistory (array of { status, at })
• notes (string, optional)
• postingId (string, optional, links to the originating posting)
• createdAt, updatedAt (timestamps)
      contactName, contactEmail, followUpAt, salaryRange, employmentType.
4.2 postings
• id (document id)
• title (string)
• company (string, optional)
• url (string, optional)
• digestSource (string, for example "Gemini daily")
• receivedAt (timestamp)
• state (enum: new, applied, skipped)
• applicationId (string, optional)
• createdAt (timestamp)
4.3 Data rules
• Links are stored only if they begin with https://.
• Free-text values are always rendered as text, never as HTML.
• Converting a posting to an application and updating the posting's state must succeed or fail together (use a Firestore batched write or transaction).
• Expected volume is under 2,000 postings and 500 applications per year, well inside free-tier limits.



RULES 
1. use component based coding
2. only work on one file at once
3. ask always before moving to next step
4. no comments in the code
