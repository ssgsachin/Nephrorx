# NephroRx — prescription desk

Version 1: a single-page app (`index.html`) that runs in any browser with no server.

- Patient registration with auto UHID
- Investigation grid: one column per report date, auto eGFR (CKD-EPI 2021), high/low flags
- "Paste report text" reader: you confirm every value before it is added
- Medicine list for nephrology, copy-last-prescription, templates
- A4 printable prescription; WhatsApp message to the patient's number
- Data is stored in the browser (localStorage); use Clinic settings → backup

`app.html` is the same page without the document wrapper (used for the claude.ai preview).

## iPad / iPhone
- Touch-sized controls; text fields are 16px so iOS Safari does not zoom on tap.
- iPad portrait (and phones) use one column with a "← Patients" button; landscape shows the list beside the sheet.
- "PDF for WhatsApp" builds an A4 PDF in the browser (html2canvas + jsPDF from cdnjs) and opens the share sheet
  (Web Share API on the hosted copy; the `downloads` capability inside claude.ai).
- `index.html` + `manifest.webmanifest` + icons make it installable with Safari → Share → Add to Home Screen.
  Run `./build.sh` after editing `app.html`.

## Records, offline, practice (December 2026)
- Records in IndexedDB (moved automatically from the old 5 MB storage); red warning if a save fails.
- Works offline on the clinic's web address (service worker + local printing tools).
- Backups: records weekly, photos monthly, with a reminder; restore shows what it replaces.
- Delete a visit or a patient; past visits locked, "Amend" records the date.
- Sex-specific ranges, adult-only eGFR, allergies, date of birth, duplicate-mobile warning, KDIGO stage.
- Today screen (follow-ups due/missed with WhatsApp reminders, collection), fees and receipts, signature and logo,
  vitals graphs, dialysis/transplant profile, PIN lock.
