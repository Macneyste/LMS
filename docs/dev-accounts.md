# Development accounts

`npm run db:seed` creates these accounts for local development and testing.
They do not exist anywhere else.

- **Password:** every account uses the value of `SEED_USER_PASSWORD` from
  your `.env`. No password is stored in the repository. Pick one when you set
  up `.env`.
- **Production:** the seed refuses to run when `NODE_ENV` is `production` or
  `staging`, so these accounts never reach a real deployment. Production uses
  one administrator created by `npm run bootstrap:admin -w @learnova/api`.
- **Running it again:** the seed does nothing while the development accounts
  exist.
- **Resetting:** to start over, run `npm run db:reset`, then
  `npm run db:seed`. **`db:reset` deletes every row in the local database**
  and applies the migrations again.

## Administrator

| Email | Name |
| --- | --- |
| admin@learnova.edu | Learnova Administrator |

## Teachers

| Email | Name | Courses |
| --- | --- | --- |
| mehta@learnova.edu | Prof. Arjun Mehta | Data Structures (current), Discrete Mathematics |
| iyer@learnova.edu | Prof. Lakshmi Iyer | Database Systems (current), Web Technology |
| verma@learnova.edu | Prof. Rohan Verma | Operating Systems (current), Computer Architecture |
| rao@learnova.edu | Prof. Sunita Rao | Computer Networks (current), Software Engineering |

Each teacher sees only their own courses. Signing in as two different teachers
is a quick way to check that a teacher cannot open a course they are not
assigned to.

## Students

| Email | Name |
| --- | --- |
| ananya.sharma@learnova.edu | Ananya Sharma: the fullest record, with grades, attendance, plans, goals and achievements |
| rahul.gupta@learnova.edu | Rahul Gupta |
| priya.patel@learnova.edu | Priya Patel |
| arjun.reddy@learnova.edu | Arjun Reddy |
| sneha.kulkarni@learnova.edu | Sneha Kulkarni |
| vikram.singh@learnova.edu | Vikram Singh |
| meera.joshi@learnova.edu | Meera Joshi |
| karan.malhotra@learnova.edu | Karan Malhotra |
| diya.kapoor@learnova.edu | Diya Kapoor |
| rohan.das@learnova.edu | Rohan Das |
| neha.bansal@learnova.edu | Neha Bansal |
| siddharth.menon@learnova.edu | Siddharth Menon |

The seed sets each account's join date relative to the day it runs, so the
dashboards always show recent activity. `SEED_TIMEZONE` (default
`Asia/Kolkata`) sets the timezone used to lay out the class schedule.

## Accounts used by the tests

- **Playwright** (`tests/e2e/accounts.ts`) signs in as `admin@learnova.edu`,
  `mehta@learnova.edu` and `ananya.sharma@learnova.edu`. You can change them
  with `E2E_ADMIN`, `E2E_TEACHER` and `E2E_STUDENT`. The password comes from
  `E2E_PASSWORD`.
- **Maestro** flows use the same three accounts. The password comes from
  `-e LEARNOVA_PASSWORD=...`.
- **API tests** seed their own disposable database. They do not touch your
  development data.
