# The Fox & Flask contributor instructions

Read HANDOVER.md and AUTH0-PLAN.md before implementing the identity change. Compare these documents with the live checkout. Respect existing repository instructions and preserve unrelated edits.

## Development

- Use Node 24 and npm. Keep package-lock.json synchronized. Run npm test and npm run build before delivery. Use Netlify Dev or an isolated preview for functions.
- Follow existing React and TypeScript patterns. Keep the iPhone home-screen experience, guest browsing, recipe scaling and offline manual entry usable.
- Keep photo processing in src/Scan.tsx, recipe normalization in src/import.ts and model calls server-side. Send a photo only after explicit confirmation. Treat model output as untrusted and require review before saving.
- Preserve serving conversions, ingredient matching, backup compatibility and revision conflicts. Test migrations on disposable fixtures. Never seed real household data or overwrite a live cabinet while testing.

## Security and delivery

- Authorize each protected request on the server. Derive the acting member from verified credentials. Never trust profile indexes, client-supplied ownership or a hidden UI button.
- Keep secrets, photos, personal backups and tokens out of source control, logs, service-worker caches and test fixtures. Only public configuration belongs in VITE_ variables.
- Edit public/sw.js and offline.mjs rather than generated dist files. Review the final diff for generated output and sensitive files.
- Add regression tests for changed behavior. Report exact test results and limitations. Keep production actions within the user's explicit scope. Check automatic deployment triggers before pushing.
