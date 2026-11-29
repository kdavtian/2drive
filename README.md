# 2drive

Car installments manager (PWA). Buy cars, sell them on daily / weekly / monthly payments, track every payment, penalty and the remaining buyout. Each buyer gets a private link with their schedule.

## Money rules (locked 29 Nov 2026)
- Principal is fixed: the deal's monthly principal (e.g. 130,000 AMD). A month covers 30 days, a week 7, a day 1. Principal per day = monthly principal / 30.
- Anything above principal is the owner's income (weekly/daily cost the buyer more, so monthly is cheapest).
- Down payment and buyout payments are 100% principal.
- Remaining buyout = buyout price − all principal paid (down payment included).
- Penalties are set by hand per deal, can be waived, and are 100% income when paid.
- Each day/week/month payment pays for a date period. By default it starts at the first unpaid day (= payment date when the buyer is on time) and covers as many whole days/weeks/months as the money buys; the leftover sits on the next day/week/month as a partial and is used by the next payment of the same type. Dates can be changed by hand.
- "Paid up to" = first day not fully paid. Late = that day is before today.
- Deals in AMD or USD; payments in AMD or USD, converted at the IDBank rate (manual in step 1, automatic in step 2).

All rules live in `src/calc.ts` and are covered by `src/calc.test.ts` (the Corolla example).

## Stack
- React + Vite + TypeScript, `vite-plugin-pwa` (installable on iPhone / Android)
- Supabase (shared MidasWay project, all objects prefixed `td_`). Access: emails in `td_admins` only (RLS).
- Buyer link `/#/d/<token>` → `td_buyer_view(token)` RPC (no cost, seller, notes or income exposed).
- Hosting: Vercel (import this repo, framework = Vite, no env vars needed).

## Dev
```
npm install
npm run dev      # local
npm test         # money rules
npm run build
```

## Roadmap
1. ✅ Core: deals, payments (mixed), penalties, paid-up-to, remaining buyout, schedule, buyer link hy/en
2. ✅ Expenses per car (insurance, guyqahark, KASKO, maintenance with who-paid + my %, charge-to-buyer, settled), profit per car (so far + expected at end)
3. IDBank auto rate, XIRR annual %, business dashboard
4. Early buyout quote, Excel import/export, insurance/KASKO expiry reminders, PDF statement
5. Telegram bot reminders, receipt photos
