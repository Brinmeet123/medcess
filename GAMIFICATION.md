# Medcess gamification specification

This is the master specification for Medcess progression and engagement. It extends the XP ledger, practice levels, weekly goal, and Daily Case that already exist. It does not add game modes, energy, lives, paid APIs, or a second scoring system. The 200-point clinical score stays the measure of performance.

Ranks are fictional educational titles. They are not medical credentials.

## Status

| Phase | Scope | State |
|---|---|---|
| 1 | XP rules, ledger, ranks, dashboard, case completion, historical backfill | Implemented in this change |
| 2 | Streak calendar and milestones, achievements, specialty mastery stars, missions, Daily Case stats | Implemented in this change |
| 3 | Leaderboards and profiles. Friends were removed. | Implemented in this change |
| 4 | Library spoiler pass, admin gamification tools, mobile bottom nav, broader polish | Implemented in this change |
| 5 | Chosen avatars, reward motion for major achievements, loading states | Implemented in this change |

Days and weeks use UTC, the same calendar as the Daily Case (`lib/calendar.ts`).

## What already existed

- `XpAward` stores one row per user and activity key. The unique key blocks a second payout, including concurrent requests.
- Full cases previously paid 40 XP plus up to 20 XP from the clinical score, once per case.
- A Daily Case previously paid 10 XP for finishing and 10 XP for solving.
- Levels were 1 at 0 XP, 2 at 120, 3 at 280, 4 at 480, then 200 XP per level with no rank names.
- The dashboard showed that level, a 3-activity weekly goal, and a list of every case.
- Guests can finish free cases. A verified result can be claimed onto an account once.
- `User.streak` increments on the first completion of a case. That counter is not a daily streak. The dashboard no longer presents it as one.

## XP rules

Configured only in `lib/xp.ts`.

| Activity | XP | Key | Rule |
|---|---:|---|---|
| First completion of a case | 50 | `case:{id}:first` | Once. A legacy `case:{id}` row already counts. If that row is under 50, `case:{id}:first-topup` pays the difference. |
| Correct final diagnosis | 50 | `case:{id}:diagnosis` | Once, including a later replay that gets the exact diagnosis. The 200-point rubric must record `finalDiagnosis: 30`. A reasonable alternative does not qualify. Older 100-point rubrics are not treated as correct. |
| Guided reasoning question | 5 each | Not awarded yet | Current cases have no discrete guided-reasoning questions. The helper exists. Inventing a count from the reasoning score would pay XP for something the case does not ask. |
| Medium case | 25 | `case:{id}:difficulty` | `Intermediate` in the case library. Once. |
| Hard case | 50 | `case:{id}:difficulty` | `Advanced` in the case library. Once. Beginner pays no difficulty bonus. |
| Daily Case solved | 50 | `daily:{date}:success` | Once per puzzle date. A miss or give-up pays nothing new. Older 10 + 10 rows are topped up to 50, not paid again in full. |
| Perfect clinical score | 50 | `case:{id}:perfect` | Once, when a saved result is 200/200. A later perfect replay can earn it if the first run did not. |
| First clinical case of a UTC day | 10 | `day:{date}:first-case` | Once per day. Replays do not add another 10. The Daily Case does not count as this bonus. |
| Mission | Variable | Phase 2 | The existing weekly goal remains: 3 activities, Monday 00:00 UTC. A first case completion or a solved Daily Case counts once. Bonus rows do not. |

Clinical score, feedback, and debrief copy are unchanged. XP does not replace them.

Replays stay available. They update the personal best. They cannot repeat a key that was already stored.

## Ranks

| Level | Rank | Total XP |
|---:|---|---:|
| 1 | Medical Explorer | 0 |
| 2 | Medical Student | 250 |
| 3 | Clinical Student | 500 |
| 4 | Clinical Intern | 1,000 |
| 5 | Junior Resident | 1,500 |
| 6 | Senior Resident | 2,500 |
| 7 | Chief Resident | 4,000 |
| 8 | Attending Physician | 6,000 |
| 9 | Medical Specialist | 10,000 |
| 10 | Master Diagnostician | 15,000 |
| 11 | Distinguished Diagnostician | 22,500 |
| 12 | Clinical Legend | 30,000 |
| 13 | Grand Master | 50,000 |
| 14 | Medical Virtuoso | 75,000 |
| 15 | Medcess Legend | 100,000 |

Add a row to `RANKS` to extend the ladder. XP is never removed for inactivity, so a level does not fall. At level 15 the bar stays full.

Each level has its own icon. The interface labels the title as a fictional educational rank.

Performance stars, separate from ranks:

| Clinical score | Stars |
|---|---|
| Below 60% | None |
| 60–79% | One |
| 80–89% | Two |
| 90–100% | Three |

## Phase 1 surfaces

- Header chip: level, rank, XP, progress.
- Dashboard: welcome, rank, XP bar, streak from real activity dates, performance stats, resume, recommended case, Daily Case, weekly goal, recent XP, specialty counts, account details.
- Case completion: diagnosis result, score, stars, XP breakdown, personal best, level progress, level-up notice, streak, specialty count, weekly goal, review, retry, next patient, dashboard.
- Guests still see the educational debrief and one invitation to save the result. No repeated popup.

Recommended cases use chief complaint, age, specialty, difficulty, and time. They do not show the diagnosis. In-progress cases are offered as Continue. The recommendation prefers a specialty the learner has not finished and a difficulty near their recent scores. Nothing is locked by level.

The activity streak is the run of UTC dates that contain a completed case or a finished Daily Case. Yesterday still counts. A missed day resets the current run and leaves the longest run. Historical streaks are calculated from stored timestamps, not invented. The seven-day calendar and milestone celebrations are Phase 2.

A solved Daily Case can be copied or shared from the dashboard. The text uses guess squares, the case number, and `https://medcess.org`. It does not include the diagnosis or clues. The Wordle-style lifetime chart is Phase 2.

## Database

Migration `prisma/migrations/20261212210000_xp_rules_phase1`:

- `User.xpRulesVersion` (default 0)
- `XpAward.source` and `XpAward.refId`
- Index on `(userId, awardedAt)`

No existing rows are deleted. The first signed-in request after deploy runs `ensureXpRules`. It inserts only missing keys, using the original attempt time as `earnedAt`, then sets `xpRulesVersion` to 2. Running it again does not pay twice. Version 2 exists so an account that was stamped at version 1 by an earlier planner still receives any missing diagnosis, difficulty, perfect-score, day-first, and Daily Case rows.

Apply with:

```bash
npm run db:deploy
```

No new environment variables.

## Tests

```bash
npx tsx --test scripts/verify-gamification.mts scripts/verify-daily-xp.mts scripts/verify-clinical-score.mts scripts/verify-phase2.mts scripts/verify-phase3.mts scripts/verify-phase4.mts scripts/verify-phase5.mts
```

`scripts/verify-xp-db.mts` checks the ledger against `DATABASE_URL` after the migration is applied.

## Later phases

## Phase 2

- The dashboard shows a seven-day UTC activity calendar. A streak of 3, 7, 14, 30, 60, 100, or 365 days shows an encouraging note on the day it is reached. Ending a streak does not remove XP or an achievement already stored.
- Achievements are defined in `lib/achievements.ts` and stored in `AchievementUnlock`. The unique `(userId, achievementId)` key blocks a second award. Locked badges stay visible with progress. Specialty badges are created from the current case library.
- `/journey` is the specialty journey and rank roadmap. Mastery stars use unique completions and the mean best score: 20%, 40%, then 60% at 70% average, 80% at 80% average, and every case at 90% average. Cases stay unlocked.
- `/achievements` lists every badge with category filters.
- Three daily and three weekly missions are chosen from activity the learner can still do. Guided-reasoning missions are omitted because cases do not ask discrete reasoning questions. A finished library does not receive a “new cases” mission. Mission XP uses `mission:{period}:{date}:{id}` and does not count toward the existing 3-activity weekly goal.
- The Daily Case card adds solved/played totals, win rate, guess distribution, recent results, both streaks, and the time until the next UTC puzzle. Shared text still omits the diagnosis. Puzzles have no difficulty field, so none is shown.

Migration `prisma/migrations/20261213023000_phase2_achievements` creates `AchievementUnlock`. Apply with `npm run db:deploy`. No new environment variables.

## Phase 3

- Public leaderboards cover weekly XP, monthly XP, all-time XP, unique cases completed, and Daily Cases solved. A player appears only after opting in. The public label is the chosen public name, or `@username` when that name is empty. Account names and email addresses are not shown. Ties go to whoever reached the score first, then username. Lifetime XP is not reset when a week or month ends. Boards do not rank speed.
- `/profile` sets the public name, visibility (`private` or `public`), leaderboard opt-in, avatar and join-date visibility, and up to three featured achievements. The default is private and opted out. `/u/[username]` shows the profile only when the viewer is allowed.
- Friends, friend requests, and friend challenges are not part of the app.

Migration `prisma/migrations/20261213040000_phase3_community` adds the profile columns. `20261213043000_drop_groups` removes the unused group tables. `20261214030000_drop_friends` removes `Friendship`, `FriendChallenge`, and the friend-request setting, and makes profiles that were visible only to friends private again. Apply with `npm run db:deploy`. No new environment variables.

## Phase 4

- The case library sends a public card only: title or chief complaint, age, opening presentation, specialty, difficulty, duration, available XP, status, personal best, and performance stars. Diagnosis options, answer yields, teaching points, and debrief copy are not on that page. Filters cover all, not started, in progress, completed, and recommended cases. Sort covers recently added, difficulty, recommended, highest available XP, and previously completed. Free starter cases stay first.
- Public title, description, teaser, and objectives are checked against the case's hidden answers and confirmatory-result phrasing. When a public field matches, the card uses the opening complaint instead. The original case text is not rewritten. `/admin/gamification` lists those fields for review.
- The case player no longer receives the answer key. Correct-answer labels are removed from the differential list. Scoring still uses the full case on the server.
- Mobile screens have a bottom bar: Home, Cases, Daily, Progress, and Profile. The bar is hidden while a case is open. Desktop navigation is unchanged. Daily jumps to the Daily Case on the dashboard, or the public home page for a guest.
- `/admin/gamification` is limited to the existing admin check. It shows registered users, 1-day, 7-day, and 30-day activity, completions, average score, Daily Case participation, return rate, popular specialties, level counts, mission awards, and achievement counts. Administrators can record an XP adjustment with a required reason, make a public profile private, and enable or disable achievement and mission templates. Every change is an `AdminAuditLog` row. XP amounts and rank thresholds stay in `lib/xp.ts`. Group-name moderation is not included because groups were removed.

Migration `prisma/migrations/20261214010000_phase4_admin` creates `GamificationSetting` and `AdminAuditLog`. Apply with `npm run db:deploy`. No new environment variables.

## Phase 5

- A player picks one avatar: initials, pulse, study, journey, shield, or star. Other people see it only when “Show my avatar” is on. A hidden avatar stays blank. Public marks use the username or the preset, never the account name or email. An existing https profile image is used only for the initials choice.
- Confetti plays for a level change or an epic or legendary achievement. Ordinary case completions still count XP and reveal stars without confetti. A mission that just paid its reward gets a short check animation. The level bar eases forward. Reduced motion shows the final state immediately.
- Dashboard, cases, achievements, journey, leaderboards, and profile show a loading skeleton. Specialty journey is in the settings menu.
- Groups and friends stay removed.

Migration `prisma/migrations/20261214020000_phase5_avatar` adds `User.avatarId`. Apply with `npm run db:deploy`. No new environment variables.
