# Shop Cash Counter — tap-to-enter PWA

## Use
- Tap the blank Amount cell at the bottom of the notebook to type a new cash amount.
- Optionally tap the adjacent Note cell to add a short description.
- Press Return on the amount field to move to the note; press Return again to save.
- Tapping an existing amount or note lets you edit it in place. Changes save automatically.
- Use the small × at the end of a row to delete one entry.
- Clear resets the view/input; Reset today's entries clears the current day's records after confirmation.
- History stores daily totals and lets you print/save a date's statement as PDF.

## Deploy free with GitHub Pages
1. Create a public GitHub repository named `shop-cash-counter`.
2. Upload all files in this folder to the repository root.
3. Open Settings → Pages.
4. Under Build and deployment, choose Deploy from a branch.
5. Choose branch `main`, folder `/(root)`, then Save.
6. Open the URL GitHub provides under Settings → Pages.

GitHub Pages website files are public. Cash entries are stored in IndexedDB in the browser on this device and are not uploaded to GitHub.

## Install on iPhone
1. Open the published HTTPS URL in Safari while online.
2. Wait for the app to load once.
3. Tap Share → Add to Home Screen.
4. Launch it from the new Home Screen icon. It can work offline after its files are cached.

## Data safety
Records are stored locally in this browser. Clearing Safari website data, removing browser storage, or changing devices can remove records. Save daily PDFs as external records. This starter app does not sync or back up to a server.
