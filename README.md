# eitWeb

A daily workout calendar with email sign-in. Plain HTML, CSS and browser modules. No build, package install or sign-up page.

## Preview

Use the development branch and the Vercel preview. Serve this directory over HTTP for local development. Only eitfira.github.io selects the live project. Other hosts use the isolated preview. Configure the two preview accounts manually and use their UIDs for the users documents with a name string and the preview allowlist.

The preview rules use India Standard Time for the boundary between today and earlier dates. Use devices set to India time. A calendar correction needs a pending request and an atomic approval. To deploy only the preview rules, use `firebase deploy --config firebase.preview.json --project eitweb-preview --only firestore:rules`.

Review before merging. Keep production rules and credentials separate. Before a later release, port the reviewed preview rules to the production allowlist and confirm the live hostname. A local display lock is for discretion on an unlocked device. Firebase Authentication and Firestore rules control database access.

Run the calendar checks with `node --test tests/progress.test.mjs`.
