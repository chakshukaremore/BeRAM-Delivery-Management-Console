# BeRAM Delivery Management Console

React + Vite, Node.js + Express, MongoDB Atlas + Mongoose, JWT + bcrypt, Leaflet + OpenStreetMap.

## Setup
1. `cd server && npm install`
2. Copy `.env.example` to `.env` and fill it in (never commit `.env`).
3. `npm run seed` then `npm run dev`
4. In a second terminal: `cd client && npm install && npm run dev`, then open http://localhost:5173

## Environment variables
| Variable | Where | Purpose |
|---|---|---|
| `MONGODB_URI` | server | Atlas connection string |
| `JWT_SECRET` | server | Long random string |
| `PORT` | server | Default 5000 |
| `SIM_STEP_KM` | server | Rider movement per second, default 0.02. Use 0.2 for a faster demo |
| `DEMO_MODE` | server | `true` enables the Reset Demo Data buttons. Anything else (or unset) disables every reset endpoint |
| `VITE_GEOCODER_URL` | client | Optional. Geocoder base URL, default is the public OpenStreetMap Nominatim |
| `VITE_API_URL` | client | Backend URL without `/api`, default http://localhost:5000 |

## Demo logins
| Role | Email | Password |
|---|---|---|
| Admin | admin@beram.com | Admin@123 |
| Rider | rider@beram.com | Rider@123 |
| Riders 1-10 | rider1@beram.com | Rider1@123 (same pattern up to 10) |

## Order lifecycle
`placed → accepted → rider_assigned → picked_up → delivered`, or `cancelled`.
- Only the server changes status, using conditional updates so a step cannot be skipped.
- Unaccepted orders cancel after 2 minutes. Manual cancel works for `placed` and `accepted`.
- The nearest rider with fewer than 2 active orders is assigned; waiting orders are retried.
- A rider with 2 orders serves one at a time (picked-up order first).

## API
`POST /api/auth/login`; demo: `GET /api/demo/status`, `POST /api/demo/reset` (admin), `POST /api/demo/reset/me` (rider); `GET /api/notifications` (admin: all events, rider: own events), `GET /api/analytics` (admin); admin: `/api/orders` (GET, POST, `:id`, `:id/accept`, `:id/cancel`), `/api/stores`, `/api/riders`; rider: `/api/rider/me`.

## Create order: address search
The Admin types a delivery address, picks a suggestion (or clicks the map) and the latitude and longitude are filled in automatically. Search waits 700 ms after typing stops, needs 3+ characters, and every Nominatim request (search and reverse) is queued at least 1.1 s apart, with results cached. Results are limited to India (`COUNTRY` in `client/src/geocode.js`). The public Nominatim server is for light use only; for heavy use, run your own instance and set `VITE_GEOCODER_URL`.

## Analytics and notifications
- The **Analytics** button above the status cards opens and closes the analytics section.
- Analytics (admin): totals, average delivery time, delivered, cancelled, active, success rate (delivered ÷ (delivered + cancelled)) and per-rider delivered, active and average minutes from acceptance to delivery. All values are calculated from the orders collection.
- Notifications: the backend saves an event when an order is assigned, delivered or cancelled (manually or automatically) and when a rider becomes busy or available again. Events expire after 7 days. Admins see all events, riders only their own. The unread count is kept per user in the browser.
- Branding: the footer has no contact details. Add your real support information in `client/src/Footer.jsx`.

## Reset demo data
Seeded stores, riders and orders carry `isDemo: true`. Resets look at that flag only, never at names or emails, and require a JWT, the right role and `DEMO_MODE=true`.
- Admin dashboard, **Reset Demo Data**: restores the 5 demo stores, the demo riders (locations, availability) and the 200 demo orders.
- Rider dashboard, **Reset My Demo Account**: restores only that rider's location and demo orders.
- Orders you create yourself are never deleted or edited. If one is active on a demo rider, it still counts toward that rider's two-order limit, so a rider may get fewer demo live orders back.
- After upgrading, run `npm run seed` once so existing demo records get the flag.

## Test
Analytics and notifications: `npm run test:features` in `server` (about 2 minutes, starts its own server on port 5056).
Reset feature: `npm run test:demo` in `server` (starts its own server on port 5055).
With a seeded server running: `npm test` in `server` (about 3 minutes; set `SIM_STEP_KM=0.2`). It creates test orders, so use a separate database.

## Deployment
- Backend (for example Render): root `server`, build `npm install`, start `npm start`, add the server variables, allow the host in Atlas Network Access. Run one instance only, because the jobs run inside the server, and it must stay awake.
- Frontend (for example Vercel or Netlify): root `client`, build `npm run build`, output `dist`, set `VITE_API_URL`.
