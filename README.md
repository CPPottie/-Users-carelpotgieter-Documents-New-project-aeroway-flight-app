# AeroWay Flight Price App

## Local use

```bash
npm start
```

Open `http://127.0.0.1:5174`.

## Real Flight Prices

The app is connected to Amadeus Flight Offers Search when credentials are configured. Without credentials, the app clearly falls back to demo prices.

Setup:

1. Create an Amadeus for Developers account at `https://developers.amadeus.com`.
2. Create a Self-Service app.
3. Copy the API key and API secret.
4. Copy `.env.example` to `.env`.
5. Fill in:

   ```bash
   AMADEUS_CLIENT_ID=your_api_key
   AMADEUS_CLIENT_SECRET=your_api_secret
   AMADEUS_ENV=test
   ```

6. Start the app:

   ```bash
   node server.js
   ```

7. Check provider status:

   ```text
   http://127.0.0.1:5174/api/provider-status
   ```

Important provider limitations:

- Amadeus Self-Service does not include every airline.
- British Airways and some low-cost carriers may not be available through this API.
- For final payment/booking flows, use Amadeus Flight Offers Price to confirm availability and exact final price before taking payment.

## Several users on a network

```bash
npm run start:network
```

Open `http://<this-computer-ip>:5174`.

## HTTPS

For browser-trusted HTTPS, use a real domain and TLS certificate. Set:

```bash
HOST=0.0.0.0 PORT=443 SSL_CERT_PATH=/path/to/fullchain.pem SSL_KEY_PATH=/path/to/privkey.pem node server.js
```

For a live public app, the usual setup is:

- Point a domain name at the server.
- Use a trusted certificate, for example from Let's Encrypt or your hosting platform.
- Run the app behind an HTTPS reverse proxy such as Caddy, Nginx, Cloudflare, Render, Railway, or Fly.io.
- Move `data/*.json` to a database before heavy multi-user traffic.

Without `SSL_CERT_PATH` and `SSL_KEY_PATH`, the app runs over HTTP.

## Send One Link To Users

The app is now installable as a Progressive Web App. Once it is hosted at a trusted HTTPS URL, send users that URL. They can open it in Chrome, Edge, Safari, or mobile browsers and install it from the browser prompt or the **Install app** button.

Example public flow:

1. Deploy this folder to a hosting service that supports Docker or Node.
2. Attach a domain, for example `https://flights.example.com`.
3. Turn on HTTPS through the host or use `SSL_CERT_PATH` and `SSL_KEY_PATH`.
4. Send users `https://flights.example.com`.
5. Users click the link and install the app from the browser.

### iPhone

On iPhone, users install it through Safari:

1. Open the HTTPS link in Safari.
2. Tap the Share button.
3. Tap **Add to Home Screen**.
4. Open **AeroWay** from the Home Screen.

The app includes iPhone web-app metadata and an Apple touch icon.

For same-Wi-Fi testing from this Mac, run the app on the network:

```bash
HOST=0.0.0.0 PORT=5174 node server.js
```

Then open `http://<mac-ip-address>:5174` on the iPhone.

For temporary local HTTPS testing, generate a certificate for the Mac IP and run:

```bash
HOST=0.0.0.0 PORT=8443 SSL_CERT_PATH=certs/local.crt SSL_KEY_PATH=certs/local.key node server.js
```

Then open `https://<mac-ip-address>:8443`. iPhone may warn because this local certificate is not from a public certificate authority. A public domain with a trusted certificate is required for a clean no-warning link.

## Docker

Build and run locally:

```bash
docker build -t aeroway-flight-app .
docker run --rm -p 5174:5174 aeroway-flight-app
```

For production, deploy the same Docker image behind HTTPS.

## Send To Another Person Without Hosting

Without hosting, a normal link cannot make the app run on another person's notebook. The simple no-hosting flow is:

1. Create the sharing ZIP:

   ```bash
   ./package-for-sharing.sh
   ```

2. Send `aeroway-flight-app.zip` by email, Teams, WhatsApp, OneDrive, Google Drive, Dropbox, or another file-sharing link.
3. The other person unzips it.
4. They start the app:
   - Mac: double-click `start-aeroway-mac.command`
   - Windows: double-click `start-aeroway-windows.bat`
5. If Node.js is missing, the launcher opens the official Node.js download page and asks them to install the LTS version.
6. They double-click the launcher again.
7. The launcher opens:

   ```text
   http://127.0.0.1:5174
   ```

If people on that same Wi-Fi need to use it, they open:

```text
http://<that-notebook-ip>:5174
```

For a single clean `https://...` link that users can open without downloading anything, the app must be hosted or exposed through a tunnel such as Cloudflare Tunnel or ngrok.

### If Prices Do Not Load

Most common causes:

- The user opened `index.html` directly instead of using the launcher.
- The black/terminal server window was closed.
- Another app is already using port `5174`.
- Firewall/security software blocked Node.js.

Fix:

1. Close the browser tab.
2. Double-click the launcher again.
3. Keep the server window open.
4. Open `http://127.0.0.1:5174`.

To check the server, open:

```text
http://127.0.0.1:5174/api/health
```

It should show `ok: true`.

### Mac Says The Launcher Is Damaged

macOS may block downloaded unsigned `.command` files with a message like “file is damaged.” The launcher is not damaged; it is being blocked by Gatekeeper quarantine.

Open Terminal and run:

```bash
xattr -dr com.apple.quarantine /path/to/the/unzipped/aeroway-folder
```

Then double-click `start-aeroway-mac.command` again.

For non-technical Mac users, the cleanest option is hosting the app at an HTTPS link. The second-best option is signing and notarizing a Mac app with an Apple Developer account.
