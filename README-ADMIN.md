# TRI-NS Admin Dashboard

## Start

1. Copy `.env.example` to `.env`.
2. Set `SESSION_SECRET` and `ADMIN_SETUP_TOKEN`.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000` for the store and `http://localhost:3000/admin` for login.

## First administrator setup

Run:

```powershell
npm run setup-admin
```

Enter the username and password at the secure prompt. You can also use the protected setup API by sending a POST request to `/api/admin/setup` with header `x-admin-setup-token` matching `ADMIN_SETUP_TOKEN` and JSON:

```json
{"username":"admin","password":"a-long-secure-password"}
```

The setup endpoint refuses to create a second administrator. Data is stored in `trins.sqlite`; uploaded images are stored in `uploads/`.

Admin operations require a secure session. `/admin/dashboard` redirects customers to login.
