# ETÜ Ortam: policies

## Code signing policy

Windows releases (`OrtamSade-kurulum.exe`, `OrtamSade.exe` in `OrtamSade-win-x64.zip`)
are built only by the [GitHub Actions release workflow](.github/workflows/surum.yml) from this repository; every release file
carries a GitHub build provenance attestation. The Android app (`EtuCep.apk`) is built by the same workflow and signed
there with the project's own Android key (kept as a GitHub secret). **Signing status:** Windows release files are currently unsigned.

- **Committers and reviewers:** Eren Akyurt ([@Soft-Coder-183](https://github.com/Soft-Coder-183)). Changes from anyone else
  (pull requests) are reviewed before merging.
- **Approvers:** Eren Akyurt ([@Soft-Coder-183](https://github.com/Soft-Coder-183)). Every release is approved manually.

## Privacy policy

The program runs entirely on the user's device; it has no server of its own and collects no telemetry (full policy in Turkish and English:
[soft-coder-183.github.io/ortam-sade/gizlilik.html](https://soft-coder-183.github.io/ortam-sade/gizlilik.html)). It connects only to:

- **The school's sites** (`*.etu.edu.tr`) and **piazza.com**, with the user's own account, after the user signs in. The password
  is sent only to these sites' login pages and is stored, if the user chooses "remember me", encrypted on the device
  (Windows DPAPI / Android Keystore).
- **Legislation sources** (`mevzuat.gov.tr`, Resmî Gazete), only when the user opens the legislation screen or the app's search screen.
- **Google Drive** (`drive.google.com`, `drive.usercontent.google.com`), only when the user opens the course archive (the public folder listed at
  tobbetu.org/arsiv) or downloads a file from it. No Google account, API key or personal data is used.
- **GitHub** (`api.github.com`, `github.com`), to check for a new release (every 2 hours on Windows, every 6 hours on Android). No personal data is sent. Updates are
  downloaded and installed only when the user clicks "Update". The Google Play version does not contact GitHub; Google Play updates it.
- **The user's own school e-mail account**: optional notification summaries are sent from the user's address to the same address
  (can be turned off in settings); the feedback form sends a message to the developer only when the user clicks "Send". To keep notifications read on all of the
  user's devices, the app keeps one unsent draft ("[ETÜ Ortam · Eşitleme]") in the user's own Drafts folder holding only
  short hashes of read notifications and their times; it has no recipient and is never sent.

System changes, all announced and reversible: the installer installs per user (no administrator rights), adds Start menu and
optional desktop shortcuts, an optional start-at-login entry (a checkbox in the installer) and registers the `ortamsade:` link
type under the current user. When updating from a version released under the old name "Ortam Sade" (before 1.11.0), the
installer removes only the app's own old-named shortcuts. The uninstaller removes all of these and asks before deleting the user's saved data. The portable zip version installs
nothing; it only registers the `ortamsade:` link type for the current user when first started. Downloaded files are written only
when the user asks: to the user's Downloads folder (a bulk Piazza or course archive download "to a folder" creates a new subfolder there and opens it
in Explorer).
