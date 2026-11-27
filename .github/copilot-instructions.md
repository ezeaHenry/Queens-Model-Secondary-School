# Queens Model School Management System

- Use JavaScript ES modules. The React/Vite frontend is in `client/`; the Express/Mongoose REST API is in `server/`.
- Keep public pages responsive, accessible, and on-brand: royal blue, white, and restrained gold with reusable components.
- Use React Router for routes and Lucide React for icons. Keep API calls pointed at `VITE_API_URL` or the local API default.
- Validate all untrusted input at the API boundary. Protect private endpoints with authentication and least-privilege role checks; never trust a client-provided role or student identifier for access decisions.
- Keep secrets in server environment variables. Do not expose Paystack secret keys or simulate successful payments; only mark a fee payment successful after verifying it with Paystack server-side.
- Record important administrative changes in the activity log. Avoid returning private student records beyond the authenticated user's authorized scope.
- Before completing changes, run `npm run build` and parse-check changed server modules with Node.js. Do not launch the application without the user's confirmation.
- Update README setup guidance when changing scripts, required environment variables, or supported API behavior.
