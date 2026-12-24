# Mobile app

The mobile app lives in `apps/mobile`. It is built with Expo SDK 58 and Expo
Router, with NativeWind for styling. It uses the same API, types, validation
schemas and design tokens as the web app.

## Screens

Each role has its own folder under `app/`, with its own tab bar. A user who
opens another role's screens is redirected to their own home.

| Role | Tabs | Other screens |
| --- | --- | --- |
| Student (`app/student`) | Home, Planner, Assignments, Profile | Calendar, Attendance, Progress, Grades, Achievements, Achievement celebration, assignment detail and submission (files or a camera photo), course detail, lesson player, Downloads (files saved for offline reading) |
| Teacher (`app/teacher`) | Home, Classes, Assignments, Profile | Class roster with attendance and start/end class, assignment submissions, grading, My courses (materials, students, resources), a student's progress, grades and attendance, Calendar, Resources |
| Administrator (`app/admin`) | Home, Users, Courses, Profile | User detail (invite, suspend, reactivate, reset access), course detail (publish, archive), Enrollments (enroll, drop), Reports (PDF, Excel and CSV export), Calendar, Platform settings |

Every role also has Messages (conversations, threads, new message),
Notifications and Settings (notification channels, reminders, privacy). The
home screen header opens Messages and Notifications, and the profile lists
them too.

Sign-in and password recovery are in `app/(auth)`. The profile screen edits
name and contact details, uploads an avatar, and signs out of this device or
all devices. Nobody can change their role from the app.

What the mobile app does not do yet:

- **Video for live classes.** Teachers can start and end a class from the
  phone, and students are notified. The video room itself runs in the web
  app, because the native LiveKit SDK needs a development build and was not
  added.
- **Course authoring.** Teachers can read their course materials. Creating
  or editing modules, lessons and assignments happens in the web app.
- **Institution details and the grading scale.** Administrators edit these in
  the web app. The other platform rules can be changed on the phone.

Shared code is in `src/`:

- `src/lib`: API client, session store, SecureStore tokens, Socket.IO, push
  notifications, date formatting, forms, uploads, offline downloads, report
  export.
- `src/components`: UI kit, charts, screen shell, role layouts.
- `src/screens`: screens every role uses: profile, messages, notifications,
  calendar and settings.

## Running in development

1. Start the API and seed the database. See the [README](../README.md).
2. Start the Expo dev server:

   ```sh
   npm run dev:mobile          # same as: npm run start -w @learnova/mobile
   ```

3. Set the API address the app should use, in `.env` or in your shell:

   | Where the app runs | `EXPO_PUBLIC_API_URL` |
   | --- | --- |
   | iOS simulator | `http://localhost:4000` |
   | Android emulator | `http://10.0.2.2:4000` |
   | Physical device on the same Wi-Fi | `http://<your computer's LAN IP>:4000` |

   `EXPO_PUBLIC_*` values are compiled into the app bundle, so put only public
   values there. Restart Expo with `--clear` after changing one.

4. Open the app in Expo Go, or in a development build
   (`eas build --profile development`).

The app keeps the access and refresh tokens in SecureStore. It refreshes the
session automatically, and returns to the sign-in screen when the refresh
token expires or is revoked.

## Checks

```sh
npm run typecheck -w @learnova/mobile
npm run lint -w @learnova/mobile
npm test -w @learnova/mobile          # Jest (jest-expo) + React Native Testing Library
npx expo export --platform android --platform ios   # from apps/mobile: bundles both platforms
```

On Windows, run Expo from a path that starts with an uppercase drive letter
(`C:\...`), as PowerShell and Command Prompt give it. From a shell whose
working directory is `c:\...`, Metro cannot resolve the workspace packages
(`Unable to resolve module @learnova/design-tokens`). If a bundle still fails
after a dependency change, add `--clear`.

## Builds with EAS

`eas.json` defines three profiles:

| Profile | Output | Use |
| --- | --- | --- |
| `development` | Development client, internal distribution | Local work. It points at `http://10.0.2.2:4000` (Android emulator) |
| `preview` | Android APK and iOS ad-hoc build, internal distribution, channel `preview` | Testers |
| `production` | Store builds, with the build number raised automatically, channel `production` | Store releases, only with the project owner's approval |

Steps:

1. Install the EAS CLI (`npm install -g eas-cli`). Then run `eas login`, and
   `eas init` in `apps/mobile`. `eas init`
   creates the EAS project and writes its `projectId` to `app.json`. Push
   notifications need that `projectId`.
2. Set `EXPO_PUBLIC_API_URL` for the `preview` and `production` environments
   in the EAS dashboard, or under `env` in `eas.json`. Use the public HTTPS
   address of the API. Release builds of Android block plain HTTP, and the
   default `http://localhost:4000` does not work on a device.
3. Build:

   ```sh
   npm run build:android:preview -w @learnova/mobile
   npm run build:ios:preview -w @learnova/mobile    # needs an Apple developer account
   ```

   Or start `.github/workflows/mobile-preview.yml` from GitHub Actions. It needs
   the repository secret `EXPO_TOKEN`.

The `submit` profile exists, but nothing in this repository runs
`eas submit`. Publishing to Google Play or the App Store is a manual step that
needs explicit approval.

## Push notifications

1. On sign-in, the app asks for notification permission. It then gets an Expo
   push token and registers it with `POST /api/v1/notifications/push-token`.
2. The API's worker sends notifications through Expo's push service.
3. Set `EXPO_PROJECT_ID` (and optionally `EXPO_ACCESS_TOKEN`) for the API.

Push needs a development or EAS build that has a `projectId`. Expo Go and
builds without a `projectId` skip registration. Simulators cannot receive
push. When the app is open, notifications also arrive over Socket.IO.

## Maestro flows

The flows in `apps/mobile/maestro/flows` sign in as each role and walk through
the main screens:

| Flow | Covers |
| --- | --- |
| `01-sign-in-errors` | Validation and wrong-password messages |
| `02-student-tour` | Every student screen from the home shortcuts and tabs |
| `03-student-assignment-draft` | Open an assignment and save a draft submission |
| `04-teacher-attendance` | The grading queue, and the attendance controls on a past class roster |
| `05-admin-users-courses` | Search users, open a user, browse courses |
| `06-messages` | Start a conversation with a teacher and send a message |

Run them on an emulator or device with a development or preview build
installed. The accounts must exist in the database (run the seed):

```sh
maestro test -e LEARNOVA_PASSWORD=<SEED_USER_PASSWORD> apps/mobile/maestro
```

The flows find elements by their visible text and by `testID`, for example
`shortcut-calendar`.
