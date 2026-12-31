# shared/vendor/: code written by others

Copies of the free libraries the app uses, exactly as published by their authors (npm; `xlsx` only at cdn.sheetjs.com, the copy on npm is old and has known faults). They used to be loaded from another
company's server (jsDelivr); if somebody had changed them there, that code would have run inside PlayPivot.
Do not edit them. To update one, replace the file, change this table and run all the tests.

| File | Library and version | For | Licence |
|---|---|---|---|
| `supabase.js` | @supabase/supabase-js 2.121.0 | accounts and data | MIT |
| `jspdf.umd.min.js` | jspdf 4.2.1 | PDF | MIT |
| `xlsx.full.min.js` | xlsx 0.20.3 | Excel | Apache-2.0 |
| `pdf.min.js`, `pdf.worker.min.js` | pdfjs-dist 6.5.438 (`legacy/build/*.min.mjs`, renamed to `.js`) | reading the official match sheet | Apache-2.0 |
| `gif.js`, `gif.worker.js` | gif.js 0.2.0 | GIF of a play | MIT |

