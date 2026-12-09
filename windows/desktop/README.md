# Aldar desktop shell (Windows development preview)

This restricted Electron shell loads the existing **built** React/Three.js avatar frontend from the local `dist/` directory over a private `aldar://app` origin. It uses WebGL where Windows GPU drivers permit, sandboxed renderer, context isolation, disabled Node integration, one running instance, no remote navigation and no granted renderer permissions.

## Development

1. Build the root UI with `npm install && npm run build`.
2. In `windows/desktop`, run `npm install` and `npm start`.
3. The standalone view reads the same local UI and graphics quality preferences as the web app, subject to renderer storage and supported OS APIs.

**Not a production installer.** The Electron version is pinned to a known development range pending an updated security review. The shell cannot control Windows settings, microphone, native apps, Windows Group Policy, enrollment, FIDO2 keys or the local password vault; there is no authorized native IPC bridge. The web API routes are intentionally disabled until Aldar has locally verified MFA. All real Windows rights, signing, native modules and offline sync require separate verified implementations.

Do not package or distribute it as a secure operating-system interface yet.
