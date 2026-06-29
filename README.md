# Spotify Clone Basic

A small Spotify-style music app with:

- MySQL-backed users and songs
- JWT login/register
- User and admin roles
- Admin upload/delete for songs
- Protected listening experience for logged-in users

## Requirements

- Node.js 18 or newer
- MySQL 8 or compatible

## Local Setup

Install dependencies:

```bash
npm install
```

Create `.env` from `.env.example`:

```bash
cp .env.example .env
```

Update the MySQL values in `.env`, then start MySQL.

Run the app:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

The server creates the configured database and tables automatically when the MySQL user has permission.

## Roles

Users can register as `user` or `admin`.

For production, set `ADMIN_SIGNUP_CODE` in `.env`. Anyone registering as admin must enter that code. Keep this code private.

## Production Checklist

- Set `NODE_ENV=production`
- Set a long random `JWT_SECRET`
- Set a private `ADMIN_SIGNUP_CODE`
- Set `CORS_ORIGIN` to your deployed domain
- Use a MySQL user with only the permissions this app needs
- Keep `.env` out of git
- Back up the MySQL database and `uploads/` directory
- Serve behind HTTPS through your host or reverse proxy

## Useful Scripts

```bash
npm start
npm run check
```

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/me`
- `GET /api/songs`
- `POST /api/songs` admin only
- `DELETE /api/songs/:id` admin only
- `GET /api/health`
