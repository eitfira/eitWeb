# eitWeb

A small shared workout tracker. It uses plain HTML, CSS, and browser JavaScript modules, with Firebase Authentication and Cloud Firestore. There is no build step and no public sign-up form.

## Safe development workflow

- `main` remains the GitHub Pages production version.
- Make and review changes on `development`; its Vercel deployment is a preview.
- Vercel hosts use the isolated Firebase project `eitweb-preview`. Localhost does too.
- GitHub Pages uses the production Firebase project `eitweb`.
- Keep `firebase.preview.json` and `firestore.preview.rules` separate from production `firebase.json` and `firestore.rules`.
- Merge `development` into `main` only when the full change batch has been reviewed and tested.

The preview accounts are `rabah@g.com` and `fidha@g.com`. Preview Firestore rules use the same permissions as production, restricted to those two preview account UIDs.

To deploy preview Firestore configuration manually, use Firebase CLI with the preview project:
`firebase deploy --config firebase.preview.json --project eitweb-preview --only firestore,auth`.

Vercel is linked to this repository with `main` as its production branch; pushes to `development` create preview deployments.
