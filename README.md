# Bolo Khata – Voice-first bookkeeping for kirana shops

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-one_command-2496ED?logo=docker&logoColor=white)

**Speak the sale. The khata keeps itself.**

Team **Code Pulse** · Madhya Pradesh

Most kirana shopkeepers in India still keep accounts in a paper bahi-khata. In the evening rush, credit (udhaar) sales are never written down, so money owed is forgotten and balances turn into arguments. Bolo Khata lets the shopkeeper run the shop's accounts by speaking, in Hindi, Telugu or English, in the same words they already use at the counter.

Bolo Khata is the voice-first part of our Smart Kirana platform, a MERN app for kirana shops with inventory, sales, expenses, profit analytics and AI insights.

**Live demo:** https://frontend-tau-coral-26.vercel.app → **Login** → **🎙️ Try the demo shop** (use Chrome). The backend runs on a free plan that sleeps when idle, so the first load can take up to a minute.

**Demo video (under 3 min):** https://youtu.be/41hXxQ4TNSU

---

## Run it with one command

No API keys and no `.env` file are needed.

```bash
git clone https://github.com/psp2535/Scaler_wisprflow.git
cd Scaler_wisprflow
docker compose up --build
```

The first build takes about 5–15 minutes. When the terminal shows `Demo shop ready` and `Accepting connections at http://localhost:3000`:

1. Open **http://localhost:3000** in Google Chrome.
2. Click **Login**, then **🎙️ Try the demo shop**.
3. Tap the mic and speak, or tap one of the sample sentences.

Demo shop login: phone `9000000001`, password `demo1234`.

---

## What you can say

| Say (Hindi, Telugu, English or mixed) | What happens |
|---|---|
| "शर्मा जी दो किलो चीनी एक अमूल दूध उधार में" | Reads back "Sharma ji ke khaate mein 123 rupaye… Kul baaki 1240. Sahi hai?" and saves after "haan". Records a 3-second clip of the customer's "haan" as credit proof. |
| "चीनी एक किलो" (while a sale is waiting) | Corrects the quantity and reads it back again |
| "రవి గారికి రెండు కిలో బియ్యం" | Asks "Cash or credit?", then continues |
| "दो पैकेट कुरकुरे" | Unknown item: asks for the price and adds it |
| "एक अमूल" | Two close matches: asks "Amul Gold Milk or Amul Milk 500ml?" |
| "दस किलो टमाटर" | Refuses: only 4 kg in stock |
| "रमेश ट्रेडर्स से आया बीस किलो आटा" | Adds stock |
| "बिजली का बिल 1200 दिया" | Records an expense |
| "आज का प्रॉफिट कितना हुआ" / "कल का मुनाफ़ा" / "इस महीने का प्रॉफिट" | Real profit for that period (sales − cost of goods − expenses) |
| "इस हफ्ते की बिक्री" / "आज कितना खर्चा हुआ" / "आज कैश कितना आया" | Sales, expenses or cash/UPI collected for the period asked |
| "चीनी कितनी बची है" / "चीनी का दाम क्या है" | Stock or price of that item (never treated as a sale) |
| "शर्मा जी का कितना बाकी है" / "कुल उधार कितना है" | One customer's balance / total credit due |
| "सबसे ज्यादा क्या बिका" / "क्या एक्सपायर होने वाला है" / "दुकान कैसी चल रही है" | Top seller, items expiring soon, shop health score |
| "क्या खत्म होने वाला है" / "किसका उधार 1000 से ज्यादा है" | Low stock / credit list |
| "शर्मा जी को याद दिलाओ" | Opens a WhatsApp reminder with the amount due |
| "दुकान बंद" | Closing summary, items to reorder and a health score out of 100 |

Every morning the app also speaks one tip: a festival coming with its items running low, or stock about to expire.

---

## How it handles noise, accents and mixed languages

- **Tap to talk.** Listening stops by itself when the owner stops speaking; holding the button also works.
- **Nothing is saved without "haan".** Every entry is read back, and is saved only after a spoken "haan", "yes" or "avunu", or a tap on the green tick.
- **Noise.** Unclear speech gets "Shor zyada hai, phone paas laakar dobara boliye", and nothing is saved.
- **Accents and spellings.** Devanagari and Telugu text is transliterated and matched by sound, so "चीनी", "cheeni", "chini", "sugar" and "chakkera" all find the same item.
- **Mic problems.** No microphone, blocked permission or no internet: the app says which, and opens a box to type instead.
- **Numbers come from code, not AI.** Prices come from the shop's own list, and a sale reduces stock with an atomic update, so two phones can never oversell.

---

## What it depends on

| Part | What we use | If it gets costly or stops |
|---|---|---|
| Speech to text, spoken replies | Browser Web Speech API in Chrome (hi-IN, te-IN, en-IN). Free, no key. | Typing is built in. Next: an Indian-language speech service such as Bhashini, or an on-device model. |
| Understanding the sentence | Our own offline parser. Free. | No outside service involved. |
| AI helper (optional) | Google Gemini 2.5 Flash for unclear sentences, bill photos and insights. | Bookkeeping keeps working; AI-only features say "key not set". |
| Data and app | MongoDB, Node.js and React, open source, in Docker. | Runs on any server. |
| Reminders | WhatsApp click-to-chat links. Free. | Switch to SMS or a printed slip. |

To turn on the optional AI features, copy `.env.example` to `.env` and add `GEMINI_API_KEY` (and `OPENAI_API_KEY` for the older conversational endpoint).

---

## Also in the platform

- **Retailers:** dashboard, inventory, sales, expenses, profit analytics, AI bill scanner, business health score, festival demand alerts, smart discounts.
- **Customers:** find nearby shops, browse hot deals, order from the nearby shop.
- **Wholesalers:** list products and manage retailer orders from Requested to Delivered.

---

## Tech stack

| Layer | Technologies |
| --- | --- |
| Voice | Web Speech API (speech-to-text and text-to-speech), offline Hindi/Telugu/English parser |
| Frontend | React 18, Tailwind CSS, Recharts, i18next (English / Hindi / Telugu), ZXing barcode scanning |
| Backend | Node.js, Express, JWT, bcrypt, express-rate-limit, express-validator, Multer |
| Database | MongoDB with Mongoose |
| AI (optional) | Google Gemini 2.5 Flash |
| Run | Docker Compose (MongoDB + backend + frontend) |

---

## Run without Docker

Needs Node.js 18+ and MongoDB running locally.

```bash
npm run install-all
cp backend/.env.example backend/.env
npm run dev
```

Frontend: http://localhost:3000 · Backend: http://localhost:5000. `backend/.env.example` lists every setting; with `SEED_DEMO=true` the demo shop is created on the start.

---

## Project structure

```text
Scaler_wisprflow/
├── docker-compose.yml        # One command: MongoDB + backend + frontend
├── .env.example              # Optional AI keys
├── backend/
│   ├── Dockerfile
│   └── src/
│       ├── controllers/      # voiceKhataController.js and the rest of the API
│       ├── services/         # voiceKhataParser.js, demoSeed.js, health score, festival forecast
│       ├── models/           # Mongoose schemas, including VoiceProof
│       ├── routes/           # API routes (/api/voice-khata, ...)
│       ├── middleware/       # JWT auth, validation, rate limits, AI key check
│       └── server.js
└── frontend/
    ├── Dockerfile
    └── src/
        ├── pages/            # VoiceKhata.jsx (the voice screen) and dashboards
        ├── components/
        └── services/         # API client
```

**Built for this hackathon:** the Bolo Khata voice screen (`frontend/src/pages/VoiceKhata.jsx`), the voice parser and API (`backend/src/services/voiceKhataParser.js`, `backend/src/controllers/voiceKhataController.js`, `backend/src/routes/voiceKhataRoutes.js`, `backend/src/models/VoiceProof.js`), the demo shop (`backend/src/services/demoSeed.js`), the Docker setup, running without API keys, and security and stability fixes across the platform.

---

## Team Code Pulse (Madhya Pradesh)

| Name | GitHub | LinkedIn |
| --- | --- | --- |
| Pathange Sai Pranav | [@psp2535](https://github.com/psp2535) | [LinkedIn](https://www.linkedin.com/in/pathangesaipranav/) |
| Surendra Chakali | [@suri5790](https://github.com/suri5790) | [LinkedIn](https://www.linkedin.com/in/surendrachakali/) |
| Duppala Satwik | [@Satwik2529](https://github.com/Satwik2529) | [LinkedIn](https://www.linkedin.com/in/satwik2529dsk/) |

---

## License

MIT License.
