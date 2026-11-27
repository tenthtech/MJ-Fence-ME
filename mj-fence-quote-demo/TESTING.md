# Test results

The demo was tested on November 27, 2026 using Chromium 156.0.8078.79 and Playwright 1.62. The browser loaded the static project from a temporary loopback server. For submission tests, the server parsed actual multipart POST requests and returned controlled responses.

| Check | Result |
| --- | --- |
| Responsive layout | Passed at 1440, 768, 390 and 320 CSS pixels. Checked for horizontal overflow and reviewed desktop and mobile screenshots, including the populated mobile upload stage. |
| Project details | Passed. The sample button populated all ten project fields. Tested each required field empty, an invalid email, a malformed or short phone number, blank-looking name and town, and zero fence length. |
| Attachment controls | Passed. All three bundled images loaded as previews with filenames and sizes. Exercised removal, replacement through the file chooser, and a synthetic drag-and-drop event. A valid PDF was accepted for the planner and rejected for a yard photo. |
| Attachment validation | Passed. An unsupported extension, a JPEG with an invalid file signature, a file over 2 MB, and a set over 5 MB were rejected. A rejected replacement preserved the existing attachment. |
| Review and editing | Passed. Going back to edit project details preserved the uploads and reference. The review reflected the changes and rendered markup-like text literally. |
| Preview mode | Passed. The unconfigured static app labeled its local preview, disabled submission and made no POST request. |
| Submission acknowledgment | Passed. Submitting without acknowledgment focused the checkbox and made no POST request. |
| Multipart body | Passed against the controlled endpoint. The server verified the browser-generated boundary, one part per field, the project details, acknowledgment and reference, plus all three attachment names, MIME types and exact file bytes. A second fixture simulated processed Netlify markup and confirmed the app posted to `/` with unselected file fields omitted. |
| Failures and retry | Passed. HTTP 503 and a dropped connection kept the receipt hidden, displayed an error and left the request available for retry with the same entries, files and reference. Keyboard focus returned to the submit button. |
| In-flight submission | Passed. The button disabled and the uploading status appeared during a delayed response. Two extra submit events produced no extra request. The receipt appeared after HTTP 200. |
| Receipt and reset | Passed. The receipt displayed the same reference, project details and the names and count of the three files. The print button invoked printing, and a generated PDF contained the receipt details and attachment names. Reset cleared the project details, uploads and acknowledgment, and generated a fresh reference. |
| Keyboard and accessibility | Passed the tested keyboard flow for the skip link, validation focus, stage transitions and opening the file chooser. Axe-core 4.11.1 reported zero violations for the scanned WCAG 2.0 and 2.1 A/AA rules across the populated stages and receipt. |
| Browser console | No JavaScript exceptions or unexpected console errors. Chromium logged the intentionally simulated HTTP 503 and dropped connection. |

Mobile layout and controls were exercised in Chromium touch emulation. Physical mobile devices and other browser engines were outside this run.

## Photo planner checks

Chromium and Playwright exercised the full path from **Draw a layout** to a controlled multipart submission. Pixel checks verified the photo background and fence and gate strokes in the generated PNG. The server matched the `planner_export` bytes to the full-size image in review and matched both original yard photo parts to their source files.

All eight original quote regression groups and the three plain-grid planner regression groups also passed.

- Mouse, keyboard, and emulated touch placed fence runs and gates. Keyboard checks included cancelling a pending start point. The sample yard and preset layout loaded with the bundled original photo.
- Uploaded photos preserved the other yard slot. Invalid formats, corrupt image data, and oversized photos were rejected.
- Undo reversed a segment and restored a cleared sketch. The draft persisted when returning from review, and continuing again automatically refreshed the PNG. No POST occurred before confirming submission.
- A simulated PNG failure kept the attachments step open, preserved the original photos, restored focus to **Attach drawing**, and allowed a successful retry.
- Uploading or removing a manual planner file worked after making a sketch. Resetting the planner cleared its generated export while preserving the original yard uploads and any manual planner file. Restarting the demo cleared the quote.
- Expanded planner layouts were checked at 1440, 390 and 320 CSS pixels. Axe-core reported zero violations in the scanned A/AA rules.

## Netlify deployment checks

The tests used a local HTTP endpoint. Netlify form detection, receipt of a deployed submission, attachment retention, email notification delivery and test-submission deletion require verification in the destination Netlify project.

After deploying, follow the [README](README.md) to confirm form detection, submit a sample request on the deployed URL and match its reference in Netlify Forms. Verify that the dashboard contains `sample-fence-layout.png`, `sample-yard-1.jpg` and `sample-yard-2.jpg` on that submission. Verify test notification delivery to Tenth Tech’s configured inbox and remove the test submission when finished.

Repeat with an in-app photo drawing to confirm that Netlify stores the generated PNG in `planner_export` and the original photo in its separate yard photo field.
