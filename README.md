Timetable Builder (server version)

Needs Node 22.13 or newer. No packages to install.

ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' node server.js

Open http://localhost:3000. The admin signs in on the same page and lands on /admin.

Going live

• Host on a server with a persistent disk. Set DATA_DIR to that disk and NODE_ENV=production.
• Serve over HTTPS (production cookies require it) behind a reverse proxy such as Caddy.
Login limits use the connecting address, so behind a proxy they apply per proxy address plus email.
• Back up DATA_DIR daily (the database, including its -wal file, or stop the server first).
• Excel export loads ExcelJS from cdnjs.cloudflare.com.

Payments

Schools pay to the number set in Admin > Settings. Confirm each payment in Admin > Schools
with its transaction ID. Nothing is collected or verified automatically.

Known limits

• One login per school.
• Scheduling runs in the browser. A suspended account cannot save on the server,
but a technical user could bypass the in-page lock on generating.
• No email or SMS reminders; reminders show inside the app.