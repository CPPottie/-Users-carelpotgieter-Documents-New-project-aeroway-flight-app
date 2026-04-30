const http = require("http");
const https = require("https");
const path = require("path");
const fs = require("fs");
const { URL, URLSearchParams } = require("url");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;

    const [key, ...valueParts] = trimmed.split("=");
    if (!process.env[key]) {
      process.env[key] = valueParts.join("=").replace(/^["']|["']$/g, "");
    }
  }
}

loadEnvFile(path.join(__dirname, ".env"));

const port = Number(process.env.PORT || 5174);
const host = process.env.HOST || "127.0.0.1";
const publicDir = __dirname;
const dataDir = path.join(__dirname, "data");
const subscribersPath = path.join(dataDir, "subscribers.json");
const airlinesPath = path.join(dataDir, "airlines.json");
const currencyRates = {
  USD: 1,
  GBP: 0.8,
  ZAR: 18.7
};

const amadeusEnvironment = process.env.AMADEUS_ENV === "production" ? "production" : "test";
const amadeusBaseUrl = amadeusEnvironment === "production"
  ? "https://api.amadeus.com"
  : "https://test.api.amadeus.com";

const carrierNames = {
  QR: "Qatar Airways",
  EK: "Emirates",
  KL: "KLM",
  BA: "British Airways",
  LH: "Lufthansa",
  AF: "Air France",
  VS: "Virgin Atlantic",
  TK: "Turkish Airlines"
};

const defaultAirlines = [
  {
    id: "british-airways",
    name: "British Airways",
    logo: "B",
    carrierCode: "BA",
    base: 930,
    specialsUrl: "https://www.britishairways.com/en-us/offers/flight-deals"
  },
  {
    id: "qatar-airways",
    name: "Qatar Airways",
    logo: "Q",
    carrierCode: "QR",
    base: 860,
    specialsUrl: "https://www.qatarairways.com/en/offers.html"
  },
  {
    id: "emirates",
    name: "Emirates",
    logo: "E",
    carrierCode: "EK",
    base: 890,
    specialsUrl: "https://www.emirates.com/za/english/special-offers/"
  },
  {
    id: "klm",
    name: "KLM",
    logo: "K",
    carrierCode: "KL",
    base: 820,
    specialsUrl: "https://www.klm.com/deals"
  }
];

const stopCities = ["Doha", "Dubai", "Amsterdam", "Istanbul", "Frankfurt"];
const southAfricanAirports = new Set([
  "CPT",
  "JNB",
  "HLA",
  "DUR",
  "GRJ",
  "PLZ",
  "ELS",
  "BFN",
  "KIM",
  "MQP",
  "HDS",
  "UTN",
  "RCB",
  "UTT",
  "MGH",
  "PBZ",
  "SZK",
  "PHW",
  "PTG"
]);

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function ensureDataFiles() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(subscribersPath)) {
    fs.writeFileSync(subscribersPath, "[]\n");
  }

  if (!fs.existsSync(airlinesPath)) {
    fs.writeFileSync(airlinesPath, `${JSON.stringify(defaultAirlines, null, 2)}\n`);
  }
}

function readSubscribers() {
  ensureDataFiles();
  try {
    const subscribers = JSON.parse(fs.readFileSync(subscribersPath, "utf8"));
    return Array.isArray(subscribers) ? subscribers : [];
  } catch (error) {
    return [];
  }
}

function writeSubscribers(subscribers) {
  ensureDataFiles();
  fs.writeFileSync(subscribersPath, `${JSON.stringify(subscribers, null, 2)}\n`);
}

function readAirlines() {
  ensureDataFiles();
  try {
    const airlines = JSON.parse(fs.readFileSync(airlinesPath, "utf8"));
    return Array.isArray(airlines) ? airlines : defaultAirlines;
  } catch (error) {
    return defaultAirlines;
  }
}

function writeAirlines(airlines) {
  ensureDataFiles();
  fs.writeFileSync(airlinesPath, `${JSON.stringify(airlines, null, 2)}\n`);
}

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function isValidUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch (error) {
    return false;
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 100000) {
        req.destroy();
        reject(new Error("Request body is too large."));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function sendStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(publicDir, pathname));

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".png": "image/png",
      ".svg": "image/svg+xml",
      ".webmanifest": "application/manifest+json",
      ".json": "application/json; charset=utf-8"
    };

    res.writeHead(200, {
      "Content-Type": types[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self' http://127.0.0.1:5174"
    });
    res.end(content);
  });
}

function cityCode(city) {
  const normalized = String(city || "").trim().toLowerCase();
  const raw = String(city || "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(raw)) {
    return raw;
  }

  const knownCodes = {
    "cape town": "CPT",
    london: "LHR",
    johannesburg: "JNB",
    "or tambo": "JNB",
    "o r tambo": "JNB",
    lanseria: "HLA",
    durban: "DUR",
    george: "GRJ",
    "port elizabeth": "PLZ",
    gqeberha: "PLZ",
    "east london": "ELS",
    bloemfontein: "BFN",
    kimberley: "KIM",
    nelspruit: "MQP",
    mbombela: "MQP",
    hoedspruit: "HDS",
    upington: "UTN",
    "richards bay": "RCB",
    mthatha: "UTT",
    margate: "MGH",
    "plettenberg bay": "PBZ",
    skukuza: "SZK",
    phalaborwa: "PHW",
    "polokwane": "PTG",
    paris: "CDG",
    "new york": "JFK",
    amsterdam: "AMS",
    dubai: "DXB",
    doha: "DOH",
    istanbul: "IST",
    madrid: "MAD",
    munich: "MUC",
    boston: "BOS",
    chicago: "CHI"
  };

  if (knownCodes[normalized]) {
    return knownCodes[normalized];
  }

  return String(city || "")
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, "X");
}

function hashRoute(from, to, date) {
  return `${from}${to}${date}`.split("").reduce((total, char) => total + char.charCodeAt(0), 0);
}

function addMinutes(time, minutes) {
  const [hours, mins] = time.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  const dayMinutes = ((total % 1440) + 1440) % 1440;
  const nextHours = String(Math.floor(dayMinutes / 60)).padStart(2, "0");
  const nextMinutes = String(dayMinutes % 60).padStart(2, "0");
  return `${nextHours}:${nextMinutes}`;
}

function cabinMultiplier(cabin) {
  return {
    Economy: 1,
    "Premium Economy": 1.35,
    Business: 2.65,
    First: 4.1
  }[cabin] || 1;
}

function normalizeQuery(query) {
  const from = query.get("from") || "Cape Town";
  const to = query.get("to") || "London";
  const departDate = query.get("departDate") || "";
  const returnDate = query.get("returnDate") || "";
  const tripType = query.get("tripType") || "Round trip";
  const passengers = Math.max(1, Math.min(9, Number(query.get("passengers") || 1)));
  const cabin = query.get("cabin") || "Economy";
  const currency = ["GBP", "USD", "ZAR"].includes(query.get("currency")) ? query.get("currency") : "USD";
  const sort = query.get("sort") || "recommended";

  if (!from.trim() || !to.trim()) {
    return { error: "Please enter both origin and destination." };
  }

  return { from, to, departDate, returnDate, tripType, passengers, cabin, currency, sort };
}

function parseDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function daysBetween(start, end) {
  return Math.round((end - start) / 86400000);
}

function sameWeekDates(date) {
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = addDays(date, mondayOffset);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

function sortFlights(flights, sort) {
  if (sort === "price") {
    flights.sort((a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER));
  } else if (sort === "duration") {
    flights.sort((a, b) => a.duration - b.duration);
  } else {
    flights.sort((a, b) => a.score - b.score);
  }
}

function buildDemoFlights(search) {
  const routeHash = hashRoute(search.from, search.to, search.departDate);
  const tripMultiplier = search.tripType === "Round trip" ? 2 : 1;
  const originCode = cityCode(search.from);
  const destinationCode = cityCode(search.to);
  const isLocalSouthAfricanRoute = southAfricanAirports.has(originCode) && southAfricanAirports.has(destinationCode);

  const comparisonAirlines = readAirlines();
  const flights = comparisonAirlines.map((airline, index) => {
    const departMinutes = (7 + index * 4) * 60 + ((routeHash + index * 17) % 45);
    const depart = `${String(Math.floor(departMinutes / 60)).padStart(2, "0")}:${String(departMinutes % 60).padStart(2, "0")}`;
    const duration = 750 + ((routeHash + index * 83) % 240);
    const arrive = addMinutes(depart, duration);
    const nonstop = index === 0 || routeHash % 5 === index;
    const airlineBase = Number(airline.base) || 850;
    const usdPrice = Math.round((airlineBase + ((routeHash + index * 71) % 180)) * cabinMultiplier(search.cabin));
    const price = Math.round(usdPrice * currencyRates[search.currency]);
    const base = price * search.passengers * tripMultiplier;
    const taxes = Math.round(base * 0.13);
    const total = base + taxes;
    const outboundTotal = Math.round(total / tripMultiplier);
    const returnTotal = tripMultiplier === 2 ? total - outboundTotal : 0;
    const fare = isLocalSouthAfricanRoute ? null : { base, taxes, total };
    const legs = isLocalSouthAfricanRoute ? [] : [
      {
        label: "Outbound",
        from: originCode,
        to: destinationCode,
        date: search.departDate,
        price: outboundTotal,
        currency: search.currency,
        note: tripMultiplier === 2 ? "Estimated half of total fare" : "Estimated leg fare"
      },
      ...(tripMultiplier === 2 ? [{
        label: "Return",
        from: destinationCode,
        to: originCode,
        date: search.returnDate,
        price: returnTotal,
        currency: search.currency,
        note: "Estimated half of total fare"
      }] : [])
    ];

    return {
      id: `${(airline.carrierCode || airline.logo).toLowerCase()}${String(routeHash + index).slice(-3)}-${104 + index}`,
      airline: airline.name,
      logo: airline.logo,
      carrierCode: airline.carrierCode || "",
      depart,
      arrive,
      duration,
      stops: nonstop ? "Nonstop" : "1 stop",
      stopCity: nonstop ? "" : stopCities[(routeHash + index) % stopCities.length],
      price: isLocalSouthAfricanRoute ? null : price,
      currency: search.currency,
      originCode,
      destinationCode,
      tags: isLocalSouthAfricanRoute ? ["Local SA route", "Live API required for prices"] : airline.specialsUrl ? ["Airline direct", "Specials tracked"] : ["Airline direct", "No specials URL"],
      fare,
      legs,
      score: index === 0 ? 1 : index
    };
  });

  sortFlights(flights, search.sort);
  return {
    source: isLocalSouthAfricanRoute
      ? "Local SA prices hidden until live provider fares are configured."
      : "Demo prices only. Add Amadeus API credentials for live provider fares.",
    flights
  };
}

function hasAmadeusCredentials() {
  return Boolean(process.env.AMADEUS_CLIENT_ID && process.env.AMADEUS_CLIENT_SECRET);
}

function providerStatus() {
  return {
    provider: "Amadeus Flight Offers Search",
    configured: hasAmadeusCredentials(),
    environment: amadeusEnvironment,
    baseUrl: amadeusBaseUrl,
    limitations: [
      "Amadeus Self-Service does not include every airline.",
      "British Airways and some low-cost carriers may be unavailable through this API.",
      "Use Flight Offers Price before taking payment or confirming final availability."
    ]
  };
}

async function getAmadeusToken() {
  const params = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: process.env.AMADEUS_CLIENT_ID,
    client_secret: process.env.AMADEUS_CLIENT_SECRET
  });

  const response = await fetch(`${amadeusBaseUrl}/v1/security/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: params.toString()
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Amadeus authentication failed. ${body.slice(0, 180)}`);
  }

  const data = await response.json();
  return data.access_token;
}

function mapAmadeusCabin(cabin) {
  return {
    Economy: "ECONOMY",
    "Premium Economy": "PREMIUM_ECONOMY",
    Business: "BUSINESS",
    First: "FIRST"
  }[cabin] || "ECONOMY";
}

function minutesBetween(startIso, endIso) {
  return Math.max(0, Math.round((new Date(endIso) - new Date(startIso)) / 60000));
}

function buildLegsFromAmadeus(offer, totalPrice, currency) {
  const itineraries = offer.itineraries || [];
  const durations = itineraries.map((itinerary) => {
    const first = itinerary.segments[0];
    const last = itinerary.segments[itinerary.segments.length - 1];
    return minutesBetween(first.departure.at, last.arrival.at) || 1;
  });
  const totalDuration = durations.reduce((sum, duration) => sum + duration, 0) || 1;
  let allocated = 0;

  return itineraries.map((itinerary, index) => {
    const first = itinerary.segments[0];
    const last = itinerary.segments[itinerary.segments.length - 1];
    const isLast = index === itineraries.length - 1;
    const price = isLast
      ? totalPrice - allocated
      : Math.round(totalPrice * (durations[index] / totalDuration));
    allocated += price;

    return {
      label: index === 0 ? "Outbound" : index === 1 ? "Return" : `Leg ${index + 1}`,
      from: first.departure.iataCode,
      to: last.arrival.iataCode,
      date: first.departure.at.slice(0, 10),
      price,
      currency,
      note: "Estimated from total provider fare"
    };
  });
}

function airlineNameFor(code, dictionaries = {}) {
  return dictionaries.carriers?.[code] || carrierNames[code] || code;
}

function mapAmadeusOffer(offer, search, index, dictionaries = {}) {
  const firstItinerary = offer.itineraries[0];
  const segments = firstItinerary.segments;
  const first = segments[0];
  const last = segments[segments.length - 1];
  const price = Math.round(Number(offer.price.grandTotal));
  const base = Math.round(Number(offer.price.base || offer.price.grandTotal));
  const taxes = Math.max(0, price - base);
  const currency = offer.price.currency || "USD";
  const carrier = first.carrierCode || "AIR";
  const airlineName = airlineNameFor(carrier, dictionaries);

  return {
    id: offer.id || `${carrier.toLowerCase()}-${index}`,
    airline: airlineName,
    logo: carrier[0],
    depart: first.departure.at.slice(11, 16),
    arrive: last.arrival.at.slice(11, 16),
    duration: minutesBetween(first.departure.at, last.arrival.at),
    stops: segments.length === 1 ? "Nonstop" : `${segments.length - 1} stop${segments.length > 2 ? "s" : ""}`,
    stopCity: segments.length > 1 ? segments[0].arrival.iataCode : "",
    price,
    currency,
    originCode: cityCode(search.from),
    destinationCode: cityCode(search.to),
    tags: ["Live provider fare", `${offer.numberOfBookableSeats || "Limited"} seats`],
    fare: {
      base,
      taxes,
      total: price
    },
    legs: buildLegsFromAmadeus(offer, price, currency),
    score: index
  };
}

async function searchAmadeusFlights(search) {
  if (!hasAmadeusCredentials()) {
    return null;
  }

  const token = await getAmadeusToken();
  const query = new URLSearchParams({
    originLocationCode: cityCode(search.from),
    destinationLocationCode: cityCode(search.to),
    departureDate: search.departDate,
    adults: String(search.passengers),
    travelClass: mapAmadeusCabin(search.cabin),
    currencyCode: search.currency,
    max: "12"
  });

  if (search.tripType === "Round trip" && search.returnDate) {
    query.set("returnDate", search.returnDate);
  }

  const response = await fetch(`${amadeusBaseUrl}/v2/shopping/flight-offers?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Amadeus flight search failed. ${body.slice(0, 220)}`);
  }

  const data = await response.json();
  const flights = (data.data || []).map((offer, index) => mapAmadeusOffer(offer, search, index, data.dictionaries || {}));
  sortFlights(flights, search.sort);

  return {
    source: `Live fares from Amadeus Flight Offers Search (${amadeusEnvironment})`,
    flights
  };
}

async function getFlightPrices(query) {
  const search = normalizeQuery(query);
  if (search.error) {
    return search;
  }

  const liveResult = await searchAmadeusFlights(search);
  if (liveResult) {
    return liveResult;
  }

  return buildDemoFlights(search);
}

async function getAlternateDatePrices(query) {
  const search = normalizeQuery(query);
  if (search.error) {
    return search;
  }

  const depart = parseDate(search.departDate);
  if (!depart) {
    return { error: "Choose a valid departure date first." };
  }

  const returnDate = parseDate(search.returnDate);
  const tripLength = search.tripType === "Round trip" && returnDate
    ? Math.max(1, daysBetween(depart, returnDate))
    : 0;

  const alternatives = [];
  for (const date of sameWeekDates(depart)) {
    const departDate = formatDate(date);
    const shiftedReturn = tripLength ? formatDate(addDays(date, tripLength)) : "";
    const params = new URLSearchParams({
      from: search.from,
      to: search.to,
      departDate,
      returnDate: shiftedReturn,
      tripType: search.tripType,
      passengers: String(search.passengers),
      cabin: search.cabin,
      currency: search.currency,
      sort: "price"
    });

    const result = await getFlightPrices(params);
    if (result.flights?.length) {
      const cheapest = result.flights[0];
      if (!cheapest.fare) continue;
      alternatives.push({
        departDate,
        returnDate: shiftedReturn,
        airline: cheapest.airline,
        flightId: cheapest.id,
        price: cheapest.price,
        currency: cheapest.currency,
        fare: cheapest.fare,
        source: result.source
      });
    }
  }

  alternatives.sort((a, b) => a.fare.total - b.fare.total);

  return {
    source: alternatives[0]?.source || "No same-week prices found.",
    searchedWeek: sameWeekDates(depart).map(formatDate),
    best: alternatives[0],
    alternatives
  };
}

function stripTags(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function parseAirlineSpecials(html) {
  const matches = [...html.matchAll(/<h[2-3][^>]*>(.*?)<\/h[2-3]>([\s\S]*?)(?=<h[2-3][^>]*>|<footer|$)/gi)];
  const specials = matches
    .map((match) => {
      const title = stripTags(match[1]);
      const detail = stripTags(match[2]).slice(0, 220);
      return { title, detail };
    })
    .filter((item) => item.title && item.detail)
    .filter((item) => !/terms and conditions|you might also|visiting our site/i.test(item.title))
    .slice(0, 6);

  if (specials.length) {
    return specials;
  }

  return [
    {
      title: "Airline special offers",
      detail: "Open the official page for the latest listed flight deals, package offers, and offer terms."
    }
  ];
}

async function getAirlineSpecials(airlineId) {
  const airline = readAirlines().find((item) => item.id === airlineId);
  if (!airline) {
    throw new Error("That airline is not in the watchlist.");
  }

  if (!airline.specialsUrl) {
    throw new Error(`${airline.name} does not have a specials page URL yet.`);
  }

  const response = await fetch(airline.specialsUrl, {
    headers: {
      "User-Agent": "AeroWay price watcher/1.0"
    }
  });

  if (!response.ok) {
    throw new Error(`${airline.name} did not return its offers page.`);
  }

  const html = await response.text();
  return {
    airlineId: airline.id,
    airlineName: airline.name,
    source: `${airline.name} offers page`,
    url: airline.specialsUrl,
    checkedAt: new Date().toISOString(),
    specials: parseAirlineSpecials(html)
  };
}

const requestHandler = async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      timestamp: new Date().toISOString(),
      flightProvider: providerStatus()
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/provider-status") {
    sendJson(res, 200, providerStatus());
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/flights") {
    try {
      const result = await getFlightPrices(url.searchParams);
      if (result.error) {
        sendJson(res, 400, { message: result.error });
        return;
      }
      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 502, { message: error.message });
    }
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/alternate-dates") {
    try {
      const result = await getAlternateDatePrices(url.searchParams);
      if (result.error) {
        sendJson(res, 400, { message: result.error });
        return;
      }
      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 502, { message: error.message });
    }
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/airlines") {
    sendJson(res, 200, { airlines: readAirlines() });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/airlines") {
    try {
      const body = JSON.parse(await readBody(req) || "{}");
      const name = String(body.name || "").trim();
      const carrierCode = String(body.carrierCode || "").trim().toUpperCase();
      const specialsUrl = String(body.specialsUrl || "").trim();

      if (!name) {
        sendJson(res, 400, { message: "Enter an airline name." });
        return;
      }

      if (!isValidUrl(specialsUrl)) {
        sendJson(res, 400, { message: "Enter a valid offers page URL, or leave it blank." });
        return;
      }

      if (carrierCode && !/^[A-Z0-9]{2,3}$/.test(carrierCode)) {
        sendJson(res, 400, { message: "Enter a valid 2 or 3 character airline code." });
        return;
      }

      const airlines = readAirlines();
      const baseId = slugify(name);
      let id = baseId;
      let counter = 2;
      while (airlines.some((airline) => airline.id === id)) {
        id = `${baseId}-${counter}`;
        counter += 1;
      }

      const airline = {
        id,
        name,
        logo: name[0].toUpperCase(),
        carrierCode,
        base: 850 + ((name.length * 37) % 180),
        specialsUrl
      };

      airlines.push(airline);
      writeAirlines(airlines);
      sendJson(res, 201, { airline, airlines });
    } catch (error) {
      sendJson(res, 400, { message: "Could not add that airline." });
    }
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/specials/british-airways") {
    try {
      sendJson(res, 200, await getAirlineSpecials("british-airways"));
    } catch (error) {
      sendJson(res, 502, { message: error.message });
    }
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/specials/")) {
    try {
      const airlineId = decodeURIComponent(url.pathname.replace("/api/specials/", ""));
      sendJson(res, 200, await getAirlineSpecials(airlineId));
    } catch (error) {
      sendJson(res, 502, { message: error.message });
    }
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/subscriptions") {
    try {
      const body = JSON.parse(await readBody(req) || "{}");
      const email = String(body.email || "").trim().toLowerCase();
      const airlineIds = Array.isArray(body.airlineIds)
        ? body.airlineIds.map((id) => String(id)).filter(Boolean)
        : ["british-airways"];

      if (!isValidEmail(email)) {
        sendJson(res, 400, { message: "Enter a valid email address." });
        return;
      }

      const subscribers = readSubscribers();
      const existing = subscribers.find((subscriber) => subscriber.email === email);

      if (existing) {
        existing.airlineIds = airlineIds;
        existing.updatedAt = new Date().toISOString();
        writeSubscribers(subscribers);
      } else {
        subscribers.push({
          email,
          airlineIds,
          createdAt: new Date().toISOString()
        });
        writeSubscribers(subscribers);
      }

      sendJson(res, 201, {
        email,
        airlineIds,
        subscriberCount: readSubscribers().length
      });
    } catch (error) {
      sendJson(res, 400, { message: "Could not save that email address." });
    }
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/subscriptions") {
    const subscribers = readSubscribers().map((subscriber) => ({
      email: subscriber.email,
      airlineIds: subscriber.airlineIds || ["british-airways"],
      createdAt: subscriber.createdAt
    }));
    sendJson(res, 200, { subscribers });
    return;
  }

  sendStatic(req, res);
};

function createServer() {
  const certPath = process.env.SSL_CERT_PATH;
  const keyPath = process.env.SSL_KEY_PATH;

  if (certPath && keyPath) {
    return {
      protocol: "https",
      server: https.createServer({
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath)
      }, requestHandler)
    };
  }

  return {
    protocol: "http",
    server: http.createServer(requestHandler)
  };
}

const { protocol, server } = createServer();

server.listen(port, host, () => {
  console.log(`AeroWay is running at ${protocol}://${host}:${port}`);
  if (protocol === "http" && host !== "127.0.0.1") {
    console.log("For public use, set SSL_CERT_PATH and SSL_KEY_PATH or put this app behind an HTTPS reverse proxy.");
  }
});
