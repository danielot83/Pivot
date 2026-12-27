# shared/vendor/: code written by others

Copies of the free libraries the app uses, exactly as published by their authors (npm; `xlsx` only at cdn.sheetjs.com, the copy on npm is old and has known faults). They used to be loaded from another
company's server (jsDelivr); if somebody had changed them there, that code would have run inside PlayPivot.
Do not edit them. To update one, replace the file, change this table and run all the tests.

| File | Library and version | For | Licence |
|---|---|---|---|
| `supabase.js` | @supabase/supabase-js 2.121.0 | accounts and data | MIT |
| `jspdf.umd.min.js` | jspdf 4.2.1 | PDF | MIT |
| `xlsx.full.min.js` | xlsx 0.20.3 | Excel | Apache-2.0 |
| `gif.js`, `gif.worker.js` | gif.js 0.2.0 | GIF of a play | MIT |

The photo reader (tesseract.js 5.1.1) is large and still comes from jsDelivr, only when somebody reads a photo.
Its first file has a fingerprint in `match.js`: the browser refuses it if it changes.
