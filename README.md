# SchoolSync API

[![Tests](https://github.com/som-to/school-management-api/actions/workflows/tests.yml/badge.svg)](https://github.com/som-to/school-management-api/actions/workflows/tests.yml)

The back end of SchoolSync, a school management system. It is a REST API for student records, teachers, classes, attendance, grades, fees and announcements, with separate permissions for admins, teachers, students and parents.

The web app that uses it is in [school-management-system](https://github.com/som-to/school-management-system). There is more about the project, with screenshots, on [my portfolio](https://somtochukwu-portfolio-zeta.vercel.app/work/schoolsync.html).

**Built with** TypeScript, Node.js, Express, PostgreSQL, Drizzle ORM and Zod.

## What it does

- **Sign-in:** access tokens with refresh tokens, email verification and password reset. Five wrong passwords lock an account for 15 minutes.
- **Permissions:** each route checks the user's role. Students can only read their own grades and fees.
- **Consistent records:** adding a student creates the login and the student record in one database transaction, so one cannot exist without the other.
- **Validation:** request bodies are checked with Zod, and mistakes come back as a `400` naming the field.
- **Limits:** 100 requests per 15 minutes from one address by default.

## Run it locally

You need Node.js 20 or newer and a PostgreSQL database that accepts SSL connections. Supabase works. The API always connects over SSL.

1. Install the packages and create your settings file.

   ```bash
   git clone https://github.com/som-to/school-management-api.git
   cd school-management-api
   npm install
   cp .env.example .env
   ```

2. In `.env`, set `DATABASE_URL`, `JWT_SECRET` and `JWT_REFRESH_SECRET`. The API will not start without them.

3. Create the tables in an empty database. Use the same address as `DATABASE_URL`.

   ```bash
   psql "postgresql://user:password@host:5432/database" -f drizzle/0000_flashy_morbius.sql
   ```

   Use this instead of `npm run db:migrate`, which fails on a fresh clone because Drizzle's `meta` folder is not in the repository.

4. Create the first admin. Public sign-up only creates students and parents.

   ```bash
   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='choose-a-password' npm run create-admin
   ```

   In Windows PowerShell, set the two values first with `$env:ADMIN_EMAIL="..."` and `$env:ADMIN_PASSWORD="..."`.

5. Start the API.

   ```bash
   npm run dev
   ```

   Open http://localhost:3000/health to check that it is running.

### Settings

| Variable | Needed | What it is for |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL address |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Yes | Sign the access and refresh tokens |
| `CORS_ORIGIN` | No | Web addresses allowed to call the API, separated by commas |
| `FRONTEND_URL` | No | Used for the links in emails |
| `BREVO_API_KEY` | No | Sends email through Brevo. Without it, emails are skipped |

The rest are in [`.env.example`](.env.example).

## Tests

```bash
npm test
```

The tests send real requests to the API, using a PostgreSQL database that runs in memory, so they need no database or `.env` file. They cover role permissions on every protected route, accounts and tokens, and each area from students to announcements. GitHub Actions runs them on every pull request.

## Endpoints

All 53 are under `/api`. Send the access token as `Authorization: Bearer <token>`.

| Path | Endpoints | Who can use it |
|---|---|---|
| `/auth` | 10 | Sign-up, login, logout, token refresh, password reset and email verification are public. Profile and password change need a login |
| `/students` | 7 | Admins and teachers |
| `/teachers` | 5 | Admins |
| `/classes` | 5 | Admins and teachers |
| `/attendance` | 6 | Admins and teachers |
| `/grades` | 6 | Admins and teachers write. Students read their own |
| `/fees` | 7 | Admins manage. Students read their own |
| `/announcements` | 6 | Admins and teachers write. Everyone reads |
| `/dashboard` | 1 | Everyone. Only admins get the money totals |

Every reply has the same shape:

```json
{
  "success": true,
  "message": "Success",
  "data": [],
  "meta": { "page": 1, "limit": 10, "total": 0, "totalPages": 1 },
  "timestamp": "2026-12-29T19:59:38.093Z"
}
```

## Project structure

```
src/
  routes/        URLs and who can use them
  controllers/   what each endpoint does
  validators/    Zod checks for request bodies
  models/        the 14 database tables and their relations
  middleware/    login check, role check, error handling
  utils/         tokens, passwords, email, pagination
  scripts/       create-admin
drizzle/         SQL that creates the database
```

## Known gaps

- Parents see no grades or fees, because the database does not link a parent to a student yet.
- The API lets teachers add, edit and delete students and classes, although the web app only shows those buttons to admins.
- Tables exist for exams, timetables, subjects, enrolments and audit logs, but they have no endpoints of their own.

## Author

Chijioke Somtochukwu Franklyn: [portfolio](https://somtochukwu-portfolio-zeta.vercel.app/), [LinkedIn](https://www.linkedin.com/in/chijioke-somtochukwu-646445213/), [GitHub](https://github.com/som-to)
