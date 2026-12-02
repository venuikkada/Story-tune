# App translations

The app is in English. To add a language (Hindi, Telugu, Spanish, Arabic…):

1. Run `node scripts/extract-strings.mjs hi` – this creates `src/locales/hi.json`
   with every English sentence used in the app.
2. Replace each value with the translation (keep the `{name}` style placeholders).
3. In `src/lib/i18n.tsx`, set `ready: true` for that language.

Missing sentences simply show in English, so you can translate a little at a time.
Arabic is automatically shown right-to-left.
