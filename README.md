# ReloMate

A full-stack accommodation and roommate discovery platform for students and corporate newcomers.

## Run locally

```powershell
npm install
```

The React client opens at `http://localhost:5173` and uses the Express API at
`http://localhost:8001` by default.

Start MongoDB. For local development, Express defaults to
`mongodb://127.0.0.1:27017/relomate`. You can set `MONGODB_URI` in
`backend/.env` to use another database; if the file already exists, add the line
without replacing your existing TomTom key:

```powershell
docker compose up -d mongodb
```

Seed the 15 Pune listings once, then start the Express server:

```powershell
npm run seed:stays
npm run server
```

Express listens on `http://localhost:8001` by default. It reads the Pune hostel
listings from MongoDB and returns the original dataset details along with the
existing API field names. The TomTom key and MongoDB URI are read from
`backend/.env`. To use another MongoDB server, set its connection URI there.

The seed command adds missing records without overwriting existing records. It
does not create values for unknown rent, images, or coordinates. Express routes
can be tested with `npm run test:server`. The MongoDB integration test can be
run against a throwaway database using `MONGODB_TEST_URI`.

Start the frontend in a separate terminal:

```powershell
npm run dev
```

The existing FastAPI backend and MySQL service remain available during migration,
but the current React UI uses Express and MongoDB.

## Accounts

The Express API supports seeker/owner registration, login, session checks, and
logout. New passwords use bcrypt; existing scrypt password hashes are upgraded
to bcrypt after a successful login. Authentication uses a signed JWT in an
HttpOnly, SameSite=Lax cookie, with a hashed session ID stored in MongoDB so
logout can revoke the token. Admin accounts cannot be created through public
registration.

For local development, a temporary JWT secret is generated if `JWT_SECRET` is
unset; active logins will need to sign in again after restarting the API. Set a
private `JWT_SECRET` of at least 32 bytes in `backend/.env` for stable local
sessions, and always configure a private secret in production. Existing
opaque-cookie sessions from before the JWT migration must sign in again.

Owners can create a listing with `POST /api/owner/listings` and view only their
own listings with `GET /api/owner/listings`. Both routes require the signed-in
owner cookie; the API ignores any submitted owner ID or publication status.
Signed-in seekers can switch their own account to owner mode using
`POST /api/auth/become-owner`, which is useful for accounts created before
roles were introduced.
New listings are marked `pending` and are not shown in public accommodation
search. The 15 imported Pune listings are migrated to `approved` while
remaining unowned and unverified. Admin moderation is not implemented yet, so
pending owner listings need a later admin approval feature before they become
public. Owners now have a separate dashboard to submit and view their own
listings. Images can currently be supplied as HTTPS/HTTP URLs; image upload,
listing edits/deletion, and admin moderation are not implemented yet.

Saved favorites, listing edits/deletion, and enquiry management are also not
implemented yet.

Use a private/local MongoDB database for testing. Do not commit `backend/.env`
or use the development cookie settings as a production deployment configuration.

To start the legacy FastAPI service separately:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

## Live nearby search

Add a TomTom Search API key to `backend/.env` as `TOMTOM_API_KEY`. The **Find hostels & PGs near me** button requests the visitor's browser location and returns live nearby point-of-interest names, addresses, maps links, and phone numbers when available. Both API backends read the key from the backend environment file.

The current Pune dataset has no property photos or verified coordinates. Cards
show a photo-unavailable state, and Maps links search the supplied address rather
than claiming to navigate to an exact property pin.

Selecting **Details** opens a full property view with the available listing
facts, amenities, address, source, and contact actions only when a phone number
is present. Availability, commute distance, and inquiry submission are not
shown because the dataset/API does not provide those features yet.


## Features

- Browse 15 Pune-based PG and hostel listings.
- Search accommodations by name and address.
- Filter listings by gender, budget, and amenities.
- View detailed accommodation information.
- Explore nearby places using location-based search.
- Register and log in as a seeker or hostel owner.
- Owner dashboard to submit and view accommodation listings.
- Protected authentication using JWT and HTTP-only cookies.

## AI-Assisted Development (Code0)

The Code0 VS Code extension was used during selected development activities.

### Development activities
| Development activity | What we can document |
|---|---|
| Backend API development | Express routes, API responses and error handling |
| Authentication | Seeker/owner registration, login and protected routes |
| MongoDB integration | Storing and retrieving hostel listings |
| Frontend integration | Connecting React components to Express APIs |
| Testing | API tests, authentication tests and debugging |

For each activity, document what Code0 assisted with, what I independently verified, and the final outcome.
