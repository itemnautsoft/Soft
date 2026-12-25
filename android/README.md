# Quest apps

Each folder holds the settings for one headset app. The app is a small shell: it opens the game from
GitHub Pages, straight into VR. Changes to the game reach it without a new APK. Build a new APK only when
the name, icon, start address or these settings change, and raise `appVersionCode` and `appVersion` first.

- `.github/workflows/apk.yml` builds an **unsigned** APK when a file in `android/` changes and puts it on the `apk-build` branch.
- Signing happens away from GitHub, always with the same key. The key and its password never go in this repo.
- The app opens only while `https://itemnautsoft.github.io/.well-known/assetlinks.json` lists its package name
  and key fingerprint. That file lives in the `itemnautsoft/itemnautsoft.github.io` repo.
