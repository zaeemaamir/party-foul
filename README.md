# Party Foul

A drinking party game for a TV and up to 16 phones. The host opens it on the big screen. Everyone else opens the same link on their phone and types the 4-letter room code, or scans the QR code on the TV.

No accounts needed for players. This folder is the whole thing: a small Node.js server (`server.js`) and the game page (`public/index.html`).

## Put it online for free with Render

You need a free GitHub account and a free Render account. It takes about 10 minutes.

1. On GitHub, create a new repository called `party-foul`.
2. On the empty repository page, click **uploading an existing file**. Drag in everything from this folder: `server.js`, `package.json`, `render.yaml`, `README.md`, `.gitignore` and the `public` folder. Click **Commit changes**.
3. Go to [render.com](https://render.com), sign up with your GitHub account, then click **New** and choose **Blueprint**. Pick the `party-foul` repository and click **Deploy**. Render reads `render.yaml` and creates a free web service.
   - Prefer clicking through it yourself? Choose **New**, then **Web Service**, pick the repository, set the build command to `npm install`, the start command to `npm start`, and the instance type to **Free**.
4. When Render says **Live**, open the address it gives you, something like `https://party-foul-abcd.onrender.com`. That's the link you share.

### Good to know about the free plan

- The server goes to sleep after 15 minutes with no visitors. The first visit after that takes about a minute while it wakes up, so open the link a few minutes before people arrive.
- While a game is running, the live connections keep it awake.
- If Render restarts the server during a game, phones reconnect on their own and the game carries on. The host's screen holds the game state.
- Free services get 750 hours a month, which is plenty for parties.
- From Toronto, picking the Ohio or Virginia region when you create the service cuts a little lag. Oregon works fine too.

## Or run it on a laptop at the party (no hosting)

Everyone must be on the same Wi-Fi.

1. Install Node.js 18 or newer from [nodejs.org](https://nodejs.org).
2. In this folder, run `npm install`, then `npm start`.
3. Find the laptop's local IP address in your network settings, for example `192.168.1.23`.
4. On the laptop, open `http://192.168.1.23:3000` (use the IP, not `localhost`, so the QR code on screen works for phones) and choose **Host a game**.
5. Phones open the same address, or scan the QR code.

To use a different port, set the `PORT` environment variable.

## How it works

- `server.js` serves the page and relays messages between the devices in each room. It stores nothing on disk.
- The host's screen runs the game: the rounds, timers and scores. Phones send their answers and votes.
- Rooms hold up to 16 players plus the host and any TV screens. A room disappears when everyone leaves.

## Playing

- **Host a game**, choose **This screen is the TV** on a laptop connected to the TV, or **Host from my phone and play**.
- A second screen can follow along with **Show it on a TV** and the room code.
- The first player to join is the VIP and can start or skip rounds from their phone.
- Unhinged mode is 18+. Water counts as a drink.
