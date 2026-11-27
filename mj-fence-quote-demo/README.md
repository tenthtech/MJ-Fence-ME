# MJ Fence ME direct quote demo

This standalone Tenth Tech proof of concept shows how someone could send a privacy fence quote request, a planner export, and up to two yard photos in one submission. Use the provided fictional contact details and synthetic attachments. This demonstration must never be used for real customer data or private property photos.

## Run locally

From `mj-fence-quote-demo/`, serve the static files with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open `http://127.0.0.1:8000`. Use **Use sample project** and **Use sample attachments** to exercise the form, uploads, and review. Local preview keeps the request in the browser and disables submission. Refreshing the page clears the in-progress request.

For controlled integration testing, set the `quote-endpoint` meta tag in `public/index.html` to a same-origin path such as `/test-submit` and use a test server that accepts multipart POST requests at that path. Restore the empty value before deploying. The app enables its default POST to `/` when Netlify processes the form and strips the `data-netlify` attribute from the served HTML. See [TESTING.md](TESTING.md) for recorded test results.

## Deploy to Netlify

Use a Netlify project controlled by Tenth Tech.

- **Manual deploy.** Drop the `public/` folder onto Netlify Drop. `index.html` must be at the root of the uploaded folder. For later uploads use the manual deploy area of the same project. [Netlify Drop](https://app.netlify.com/drop)
- **Git deploy.** Import the repository in Netlify. Set the base directory to `mj-fence-quote-demo` when the project is nested inside the repository. Leave the base directory unset if the repository root is the project folder. Leave the build command empty and use `public` as the publish directory relative to the base. The project’s `netlify.toml` declares the publish directory.

In the project’s **Forms** tab, choose **Enable form detection** if detection is off. Redeploy to trigger detection. For manual hosting, upload the same `public/` folder again. After the deploy finishes, verify that `mj-fence-demo-quote` appears in the project’s **Forms** tab. [Netlify Forms setup](https://docs.netlify.com/manage/forms/setup/)

## Configure and verify a test submission

1. In **Project configuration → Notifications → Emails and webhooks → Form submission notifications**, add an email notification for `mj-fence-demo-quote` using a Tenth Tech-controlled test inbox. Complete any recipient verification prompted by Netlify. Keep prospect addresses out of the notification configuration unless Tenth Tech approves that change separately. [Netlify form notifications](https://docs.netlify.com/manage/forms/notifications/)
2. Open the deployed app. Use both sample buttons, check the review, acknowledge demo-only handling, and submit. Record the reference number from the receipt.
3. In **Forms → mj-fence-demo-quote**, open the submission matching that reference. Confirm the fictional contact and project values and all three file fields. Open or download `planner_export` (`sample-fence-layout.png`), `yard_photo_1` (`sample-yard-1.jpg`), and `yard_photo_2` (`sample-yard-2.jpg`) and check that each matches its preview. The receipt confirms a successful HTTP response. Verify form storage in the dashboard and notification delivery in the test inbox separately.
4. After testing, select the test entries in the form’s submissions list and delete them. Clear the corresponding test notifications and downloaded copies from Tenth Tech’s test systems as appropriate. [Netlify form submissions](https://docs.netlify.com/manage/forms/submissions/)

## Before production use

- Integrate with the client’s website source to carry layouts directly from the planner, or keep the existing export-and-upload step.
- Agree with the client on who receives quote requests, which details are required, and how long submissions and files should be kept.
- Review server-side validation, file content inspection, submission abuse controls, and estimator access before collecting real data. Browser validation and a honeypot alone provide limited protection.
- The demo’s `noindex, nofollow` metadata and `robots.txt` discourage indexing. They provide no access control. Restrict access separately when a private review is required.
