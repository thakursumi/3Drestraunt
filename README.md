# Forno Pizzeria

An interactive restaurant site built with a WebGL dining experience, a Cloudflare Worker and a shared D1 database. The hosted restaurant is fictional. Use test contact information, since reservations and orders are saved online.

## Using the site

- Choose **Book a Table** for a 90-minute seating. The private dining form reserves the entire room for three hours. Availability follows Brooklyn opening hours in America/New_York.
- Choose **Order Online**, add menu items and open the bag. Checkout places a scheduled pickup order. Payment is due in person. No card information is collected. Alcohol is dine-in only.
- Open **My Visits** to see confirmations and status changes. Reservations can be edited or cancelled before the start. A pickup order can be cancelled before preparation starts and before the chosen time.
- The owner can open **Staff dashboard** from My Visits or the footer. Select a date to view the day's service, seat diners, cancel bookings and advance orders from received through collected. An open dashboard refreshes every 15 seconds. Confirmations appear on site, with no email, SMS, printer or POS integration.

## Development

Use Node 24 or newer. Run `npm run build` and `npm test`. Run `npm run dev` for a local preview on port 4173. The local developer preview uses a mock manager and a separate in-memory SQLite database that resets on restart. Never deploy the development server.

The build assembles the Worker, its embedded assets, any `.openai` configuration and SQL migrations in `dist/`. The site uses the existing Sites identity headers and database binding DB. Keep the private access policy. The hosted manager email is configured in the FORNO_MANAGER environment secret. Do not trust identity headers on a host without the platform's authenticated gateway.

## Configuration

- Edit `web/catalog.js` for dishes, prices, pickup eligibility and tax. The server recomputes totals and rejects unsupported items, quantities and stale totals.
- Edit `worker/index.js` for seating, opening hours, lead time and pickup limits. Reservations use eight four-seat table units, two units for parties of 5–8 and all eight for private dining. Pickup is capped at six orders per half hour. Pickup is available up to seven days ahead and seating up to 90 days ahead. New arrivals need 30 minutes' lead time. Private dinners start from the next day.
- Update `web/index.html` and `web/service.js` for matching copy, location and policies. Replace fictional details and verify capacity, pricing, taxes, guest privacy and food safety before handling real guests.
- `web/pizza.js` builds six textured meshes and moves the same canvas among page anchors. Eight separate draw ranges give each slice its own motion. The site honors reduced motion and includes a pause control in the footer. `web/assets` contains generated food and dining imagery, fonts and their licenses.
- `drizzle/` contains ordered migrations. Append a new migration for future schema changes. Previous browser-only demo entries are intentionally not imported as confirmed bookings.
