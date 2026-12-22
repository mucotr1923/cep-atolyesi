[Türkçe](README.tr.md)

# Pocket Workshop

Pocket Workshop (Cep Atölyesi) is a mobile-first web app for compressing, resizing, cropping and converting photos, and for merging them into a single PDF or a ZIP archive. Everything runs locally in your browser: your photos are never uploaded to a server.

## Live site

<https://mucotr1923.github.io/cep-atolyesi/>

## Features

- Photo compression with a quality slider and before/after file-size comparison.
- Resizing by width and/or height, with an optional aspect-ratio lock and one-tap presets.
- Cropping with drag handles, touch support, keyboard arrows and fixed ratios (free, 1:1, 4:3, 3:2, 16:9).
- Conversion between JPG, PNG and WebP (WebP encoding is used when the browser supports it).
- Batch processing for multiple photos, with per-file status, reorder controls and individual downloads.
- One-click PDF export: all selected photos become pages of a single A4 PDF, with crop and resize settings applied.
- One-click ZIP download of all processed photos.
- Fully bilingual interface (Turkish and English). The app opens in your device language, the TR/EN switch is always visible, and your choice is remembered.
- Dark and light themes, remembered between visits.
- Progressive Web App (PWA): add it to your home screen and use it offline after the first load.

## Screenshots

![Pocket Workshop on mobile, Turkish interface](screenshots/tr-mobile.png)

![Pocket Workshop on desktop, English interface with the dark theme](screenshots/en-desktop-dark.png)

## Installation

No build step is required; the app is plain HTML, CSS and JavaScript.

Clone the repository and serve the folder with any static file server, for example:

```bash
git clone https://github.com/mucotr1923/cep-atolyesi.git
cd cep-atolyesi
python3 -m http.server 8000
```

Then open <http://localhost:8000/> in your browser.

To install it on your phone, open the live site and use "Add to home screen" (or the install button in the app when your browser offers it). After the first visit the app also works without an internet connection.

## Privacy

All image processing happens on your device with the Canvas API. Files never leave your browser, and the app has no analytics or tracking.

## License

MIT — see [LICENSE](LICENSE). The bundled third-party libraries JSZip and jsPDF keep their own licenses; see the note in the LICENSE file.
