Simple sign-in demo

Files
- `index.html` — static sign-in form with client-side validation
- `styles.css` — minimal styling
- `script.js` — client-side logic that simulates authentication and stores a demo token in `localStorage` or `sessionStorage`

How to open
- Open `web-signin/index.html` directly in a browser (works for a static demo).

Run with a local server (recommended for some browsers):

PowerShell (from project root):
```powershell
cd "c:\Users\USER\PROJECT 2020\web-signin"
python -m http.server 8000
# then open http://localhost:8000 in your browser
```

Or with Node (if you have `http-server` installed):
```powershell
npx http-server -c-1 . -p 8000
```

Notes
- This is a client-only demo; replace the simulated auth in `script.js` with real API calls for production.
- Demo credentials: `user@example.com` / `password123`
