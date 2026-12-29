# OilYaad — oil change reminders for lube shops

Day 8 of the 100-day SaaS challenge. Live: https://marslanabbas.github.io/oilyaad/

OilYaad is a free, no-signup tool for lube shops and car and bike workshops in Pakistan. It reminds customers when their oil change is due, so they come back to the same shop.

- **Next oil change, worked out automatically.** The due point is a km reading or a number of days, whichever comes first (default 5,000 km or 120 days for cars, 1,000 km or 45 days for bikes; both can be changed). The date for the km limit is estimated from how far that vehicle drove between its last two visits.
- **Aaj ke reminder.** A daily list of vehicles that are due now or due within 3 days. One tap sends a ready Roman Urdu WhatsApp reminder; "Baad mein" hides a vehicle for 3 days.
- **After each oil change**, the shop sends a WhatsApp message with the km, oil, litres, filters, bill and next due point, plus a **digital service card** link that replaces the windshield sticker.
- **Proof that it works.** The Hisaab tab counts customers who "came back after a reminder" each month, next to services, income, litres and udhaar.
- **Udhaar.** Each oil change has a bill and an amount paid. Udhaar is listed per vehicle, with a WhatsApp reminder and a payment button.
- **Search** by number plate (spaces and dashes are ignored), phone or name. Backup and restore as a JSON file, and a CSV export.

## Privacy

All data stays in the browser's localStorage on the shop's phone. There is no server, no account and no tracking. The service card link holds only the shop name and phone, the owner's first name, the vehicle, its next due point and its last 6 oil changes.

## Code

- `js/core.js` holds the pure logic (UMD module), tested with `node --test tests/core.test.js`.
- `js/app.js` holds the UI. User text is only set with `textContent`.
- A strict CSP allows only same-origin scripts and styles, with no inline code.
