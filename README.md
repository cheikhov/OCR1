# PDF to Editable Word (.docx) — Static Vercel Version

100% client-side PDF to editable `.docx` converter that runs directly in the browser using PDF.js, JSZip, and lazy-loaded Tesseract.js.

- **Free on Vercel 24/7:** Pure static site (`index.html`, `app.js`, `pdf-decompose.js`, `docx-xml.js`, `vercel.json`) — no Python runtime, no serverless payload limit, and your PC does not need to stay on.
- **No upload size cap:** PDFs are read and converted locally in the browser (limited only by browser memory).
- **Individually editable objects:** Every embedded image, straight line (`prst="line"`), rectangle/underline/border, vector path, and text line is emitted as its own editable Word element.

## Deploy to Vercel

1. Replace the contents of `github.com/cheikhov/OCR` with **only** the files in this `vercel version` folder (remove any old `server.py`, `requirements.txt`, or `Dockerfile` so Vercel treats it as a static site).
2. Commit and push to `main`. Vercel will build and deploy automatically in a few seconds.

## Caveats vs. the Python Desktop/Server Version

- Fonts are mapped to standard Microsoft Word font names (`Arial`, `Times New Roman`, `Comic Sans MS`, `Century Gothic`, etc.) rather than extracting and embedding `.odttf` font subsets from the PDF.
- OCR for image-only/scanned pages runs in WebAssembly (`Tesseract.js`) in the browser and downloads language traineddata on first use.
