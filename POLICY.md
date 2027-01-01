# Privacy policy

The program runs entirely on the user's device; it has no server of its own and collects no telemetry (full policy in Turkish and English:
[soft-coder-183.github.io/ortam-sade/gizlilik.html](https://soft-coder-183.github.io/ortam-sade/gizlilik.html)). It connects only to:

- **The school's sites** (`*.etu.edu.tr`) and **piazza.com**, with the user's own account, after the user signs in. The password
  is sent only to these sites' login pages and is stored, if the user chooses "remember me", encrypted on the device
  (Windows DPAPI / Android Keystore).
- **Legislation sources** (`mevzuat.gov.tr`, Resmî Gazete), only when the user opens the legislation screen or the app's search screen.
- **Google Drive** (`drive.google.com`, `drive.usercontent.google.com`), only when the user opens the course archive (the public folder listed at
  tobbetu.org/arsiv) or downloads a file from it. No Google account, API key or personal data is used.
- **GitHub** (`api.github.com`, `github.com`), to check for a new release (every 2 hours on Windows, every 6 hours on Android). No personal data is sent. Updates are
  downloaded and installed only when the user clicks "Update". The Google Play version is updated by Google Play and does not make this check.
- **GitHub** (`raw.githubusercontent.com`), in all versions, to check every 2 hours whether the public course schedule data has been renewed. No personal data is
  sent. The data (course codes, instructors, hours) is downloaded only when the user clicks "Update"; it contains no code.
- **The user's own school e-mail account**: optional notification summaries are sent from the user's address to the same address
  (can be turned off in settings); the feedback form and the course information form send a message to the developer only when the user clicks "Send". The course
  information form shows the full text first and contains course codes, terms, instructors and class averages. The user's own score and letter grade are included only if the user types them; the public data set then
  holds only the score range of each letter, without names. Each course entry also carries a random code, different for every course, so that the same person is counted once; the public
  data keeps this code but not the name or address. These messages carry the user's school address but not their name, are used only to fix problems, reply and check course data,
  are kept in the developer's Gmail account and computer and are deleted within 6 months; only the course lines, with the e-mail address removed, are checked with the help of
  Claude, an AI tool by Anthropic. To keep notifications read on all of the
  user's devices, the app keeps one unsent draft ("[ETÜ Ortam · Eşitleme]") in the user's own Drafts folder holding only
  short hashes of read notifications and their times; it has no recipient and is never sent.

System changes, all announced and reversible: the installer installs per user (no administrator rights), adds Start menu and
optional desktop shortcuts, an optional start-at-login entry (a checkbox in the installer) and registers the `ortamsade:` link
type under the current user. When updating from a version released under the old name "Ortam Sade" (before 1.11.0), the
installer removes only the app's own old-named shortcuts. The uninstaller removes all of these and asks before deleting the user's saved data. The portable zip version installs
nothing; it only registers the `ortamsade:` link type for the current user when first started. Piazza posts, comments and likes are sent to Piazza only when the user presses the button;
unsent drafts stay on the device. Downloaded files are written only
when the user asks: to the user's Downloads folder (a bulk Piazza or course archive download "to a folder" creates a new subfolder there and opens it
in Explorer).
