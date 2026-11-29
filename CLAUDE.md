# 2drive — notes for Claude
- Owner talks Armenian/English; UI is bilingual (`src/i18n.ts`), Armenian default. Always write Armenian in Armenian script.
- Money rules are in `src/calc.ts`; change them only with the owner's OK and keep `npm test` green.
- DB lives in the MidasWay Supabase project (htpmnhqaoinoqazvnipy). Only touch `td_*` objects. Migrations in `supabase/migrations/`.
- Bump `version` in package.json on every release.
