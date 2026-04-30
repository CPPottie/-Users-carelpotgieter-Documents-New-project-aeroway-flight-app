const API_BASE = window.location.protocol === "file:" ? "http://127.0.0.1:5174" : "";
let installPrompt = null;

const form = document.querySelector("#flightForm");
const installAppButton = document.querySelector("#installAppButton");
const iosInstallTip = document.querySelector("#iosInstallTip");
const dismissIosTip = document.querySelector("#dismissIosTip");
const fromCity = document.querySelector("#fromCity");
const toCity = document.querySelector("#toCity");
const departDate = document.querySelector("#departDate");
const returnDate = document.querySelector("#returnDate");
const departDay = document.querySelector("#departDay");
const returnDay = document.querySelector("#returnDay");
const passengers = document.querySelector("#passengers");
const cabin = document.querySelector("#cabin");
const currency = document.querySelector("#currency");
const sortFlights = document.querySelector("#sortFlights");
const resultsList = document.querySelector("#resultsList");
const resultsTitle = document.querySelector("#resultsTitle");
const summaryRoute = document.querySelector("#summaryRoute");
const summaryDetails = document.querySelector("#summaryDetails");
const baseFare = document.querySelector("#baseFare");
const taxes = document.querySelector("#taxes");
const totalFare = document.querySelector("#totalFare");
const priceSource = document.querySelector("#priceSource");
const alternateDatesButton = document.querySelector("#alternateDatesButton");
const alternateDatesResult = document.querySelector("#alternateDatesResult");
const specialsList = document.querySelector("#specialsList");
const refreshSpecials = document.querySelector("#refreshSpecials");
const emailForm = document.querySelector("#emailForm");
const emailAddress = document.querySelector("#emailAddress");
const emailMessage = document.querySelector("#emailMessage");
const airlineChoices = document.querySelector("#airlineChoices");
const comparedAirlines = document.querySelector("#comparedAirlines");
const airlineForm = document.querySelector("#airlineForm");
const airlineName = document.querySelector("#airlineName");
const airlineCode = document.querySelector("#airlineCode");
const airlineUrl = document.querySelector("#airlineUrl");
const airlineMessage = document.querySelector("#airlineMessage");
const swapRoute = document.querySelector("#swapRoute");
const returnField = document.querySelector(".return-field");

let flights = [];
let airlines = [];
let selectedFlightId = "";
let currentSearch = {};

function isoDaysFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function money(value, currency = "USD") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "Price unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0
  }).format(value);
}

function minutesToDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return `${hours}h ${remaining}m`;
}

function dayLabel(value) {
  if (!value) return "Select a date";
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric"
  }).format(date);
}

function updateDateLabels() {
  departDay.textContent = dayLabel(departDate.value);
  returnDay.textContent = dayLabel(returnDate.value);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getTripType() {
  return document.querySelector("input[name='tripType']:checked").value;
}

function getSearchParams() {
  return {
    from: fromCity.value.trim() || "Cape Town",
    to: toCity.value.trim() || "London",
    departDate: departDate.value,
    returnDate: returnDate.value,
    tripType: getTripType(),
    passengers: passengers.value,
    cabin: cabin.value,
    currency: currency.value,
    sort: sortFlights.value
  };
}

function setLoading() {
  resultsList.innerHTML = `
    <div class="state-card">
      <strong>Checking prices</strong>
      <span>Looking for available fares across airline sources.</span>
    </div>
  `;
}

function setError(message) {
  const helpText = message === "Failed to fetch"
    ? "The local app server is not reachable. Close this tab, double-click the AeroWay launcher, and keep the server window open."
    : message;

  resultsList.innerHTML = `
    <div class="state-card error">
      <strong>Could not load prices</strong>
      <span>${escapeHtml(helpText)}</span>
    </div>
  `;
  summaryRoute.textContent = "No fare selected";
  summaryDetails.textContent = "Start the backend server, then search again.";
  baseFare.textContent = `${currency.value} 0`;
  taxes.textContent = `${currency.value} 0`;
  totalFare.textContent = `${currency.value} 0`;
  priceSource.textContent = "Unavailable";
  alternateDatesResult.textContent = "Alternate date savings unavailable.";
}

async function searchFlights() {
  currentSearch = getSearchParams();
  const query = new URLSearchParams(currentSearch);
  setLoading();
  resultsTitle.textContent = `${currentSearch.from} to ${currentSearch.to}`;

  try {
    const response = await fetch(`${API_BASE}/api/flights?${query.toString()}`);
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || "The flight price service returned an error.");
    }

    const data = await response.json();
    flights = data.flights;
    selectedFlightId = flights[0]?.id || "";
    priceSource.textContent = data.source;
    renderFlights();
    updateSummary();
    resetAlternateDates();
  } catch (error) {
    setError(error.message);
  }
}

function renderFlights() {
  if (!flights.length) {
    resultsList.innerHTML = `
      <div class="state-card">
        <strong>No prices found</strong>
        <span>Try a different route, date, or cabin.</span>
      </div>
    `;
    return;
  }

  resultsList.innerHTML = flights
    .map((flight) => {
      const selectedClass = flight.id === selectedFlightId ? " selected" : "";
      const stopText = flight.stopCity ? `${flight.stops} via ${flight.stopCity}` : flight.stops;
      const tags = flight.tags
        .map((tag, index) => `<span class="tag${index === 0 ? " alert" : ""}">${escapeHtml(tag)}</span>`)
        .join("");
      const legs = (flight.legs || [])
        .map((leg) => `
          <div class="leg-price">
            <span>${escapeHtml(leg.label)} · ${escapeHtml(leg.from)} to ${escapeHtml(leg.to)}</span>
            <strong>${money(leg.price, leg.currency)}</strong>
            <small>${escapeHtml(leg.date || "")}${leg.note ? ` · ${escapeHtml(leg.note)}` : ""}</small>
          </div>
        `)
        .join("");

      return `
        <article class="flight-card${selectedClass}" data-flight-id="${escapeHtml(flight.id)}">
          <div>
            <div class="airline">
              <span class="airline-logo">${escapeHtml(flight.logo)}</span>
              <span>${escapeHtml(flight.airline)}</span>
            </div>
            <div class="route-row">
              <div>
                <div class="time">${escapeHtml(flight.depart)}</div>
                <div class="city-code">${escapeHtml(flight.originCode)}</div>
              </div>
              <div class="route-line" aria-hidden="true">
                <span class="route-dot"></span>
              </div>
              <div>
                <div class="time">${escapeHtml(flight.arrive)}</div>
                <div class="city-code">${escapeHtml(flight.destinationCode)}</div>
              </div>
            </div>
            <div class="meta">${minutesToDuration(flight.duration)} · ${escapeHtml(stopText)} · ${escapeHtml(currentSearch.cabin)}</div>
            <div class="tag-row">${tags}</div>
            <div class="leg-price-list">${legs}</div>
          </div>
          <div class="flight-side">
            <div class="price">${money(flight.price, flight.currency)}</div>
            <button class="select-button" type="button">${flight.id === selectedFlightId ? "Comparing" : "Compare"}</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function updateSummary() {
  const flight = flights.find((item) => item.id === selectedFlightId);
  if (!flight) {
    summaryRoute.textContent = "Choose a fare";
    summaryDetails.textContent = "Pick one of the available fares to compare the full estimated total.";
    baseFare.textContent = `${currentSearch.currency} 0`;
    taxes.textContent = `${currentSearch.currency} 0`;
    totalFare.textContent = `${currentSearch.currency} 0`;
    alternateDatesButton.disabled = true;
    return;
  }

  summaryRoute.textContent = `${currentSearch.from} to ${currentSearch.to}`;
  summaryDetails.textContent = `${flight.airline} ${flight.id.toUpperCase()} · ${currentSearch.tripType} · ${currentSearch.passengers} passenger${Number(currentSearch.passengers) > 1 ? "s" : ""} · ${currentSearch.cabin}`;
  if (!flight.fare) {
    baseFare.textContent = "Unavailable";
    taxes.textContent = "Unavailable";
    totalFare.textContent = "Unavailable";
    alternateDatesButton.disabled = true;
    alternateDatesResult.textContent = "Same-week savings require live local fare prices.";
    return;
  }

  baseFare.textContent = money(flight.fare.base, flight.currency);
  taxes.textContent = money(flight.fare.taxes, flight.currency);
  totalFare.textContent = money(flight.fare.total, flight.currency);
  alternateDatesButton.disabled = false;
}

function resetAlternateDates() {
  alternateDatesResult.textContent = "Compare nearby dates after selecting a fare.";
}

async function checkAlternateDates() {
  const selectedFlight = flights.find((item) => item.id === selectedFlightId);
  if (!selectedFlight || !selectedFlight.fare) return;

  alternateDatesButton.disabled = true;
  alternateDatesResult.textContent = "Checking the rest of the week";

  try {
    const query = new URLSearchParams(currentSearch);
    const response = await fetch(`${API_BASE}/api/alternate-dates?${query.toString()}`);
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || "Could not check alternate dates.");
    }

    const data = await response.json();
    const best = data.best;
    const currentTotal = selectedFlight.fare.total;
    const savings = currentTotal - best.fare.total;

    if (savings > 0) {
      alternateDatesResult.innerHTML = `
        <strong>${money(savings, best.currency)} cheaper</strong>
        <span>Leave ${escapeHtml(dayLabel(best.departDate))}${best.returnDate ? ` and return ${escapeHtml(dayLabel(best.returnDate))}` : ""} with ${escapeHtml(best.airline)} for ${money(best.fare.total, best.currency)} total.</span>
      `;
    } else {
      alternateDatesResult.innerHTML = `
        <strong>Current date is best</strong>
        <span>No cheaper same-week date was found for this search.</span>
      `;
    }
  } catch (error) {
    alternateDatesResult.textContent = error.message;
  } finally {
    alternateDatesButton.disabled = false;
  }
}

function syncTripType() {
  const hideReturn = getTripType() !== "Round trip";
  returnField.style.display = hideReturn ? "none" : "grid";
  returnDate.required = !hideReturn;
}

async function loadBritishAirwaysSpecials() {
  const selectedAirlineIds = getSelectedAirlineIds();
  const idsToLoad = selectedAirlineIds.length ? selectedAirlineIds : ["british-airways"];

  specialsList.innerHTML = `
    <div class="state-card compact">
      <strong>Checking airline specials</strong>
      <span>Reading selected official offers pages.</span>
    </div>
  `;

  try {
    const results = await Promise.all(idsToLoad.map(async (airlineId) => {
      const response = await fetch(`${API_BASE}/api/specials/${encodeURIComponent(airlineId)}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || "Could not load airline specials.");
      }
      return response.json();
    }));

    specialsList.innerHTML = `
      ${results
        .map((data) => `
          <div class="specials-meta">
            ${escapeHtml(data.airlineName)} · Updated ${new Date(data.checkedAt).toLocaleString()} · <a href="${escapeHtml(data.url)}" target="_blank" rel="noreferrer">Official page</a>
          </div>
          ${data.specials
            .map((special) => `
              <article class="special-item">
                <strong>${escapeHtml(special.title)}</strong>
                <span>${escapeHtml(special.detail)}</span>
              </article>
            `)
            .join("")}
        `)
        .join("")}
    `;
  } catch (error) {
    specialsList.innerHTML = `
      <div class="state-card error compact">
        <strong>Specials unavailable</strong>
        <span>${escapeHtml(error.message)}</span>
      </div>
    `;
  }
}

function getSelectedAirlineIds() {
  return [...airlineChoices.querySelectorAll("input[type='checkbox']:checked")]
    .map((input) => input.value);
}

function renderAirlineChoices() {
  airlineChoices.innerHTML = airlines
    .map((airline) => `
      <label class="choice-item">
        <input type="checkbox" value="${escapeHtml(airline.id)}" ${airline.id === "british-airways" ? "checked" : ""} ${airline.specialsUrl ? "" : "disabled"}>
        <span>${escapeHtml(airline.name)}</span>
      </label>
    `)
    .join("");
}

function renderComparedAirlines() {
  comparedAirlines.innerHTML = airlines
    .map((airline) => `
      <span class="airline-chip">
        <span class="airline-logo mini">${escapeHtml(airline.logo)}</span>
        ${escapeHtml(airline.name)}
      </span>
    `)
    .join("");
}

async function loadAirlines() {
  const response = await fetch(`${API_BASE}/api/airlines`);
  if (!response.ok) {
    throw new Error("Could not load airlines.");
  }

  const data = await response.json();
  airlines = data.airlines;
  renderAirlineChoices();
  renderComparedAirlines();
}

async function addAirline(event) {
  event.preventDefault();
  airlineMessage.textContent = "Adding airline";

  try {
    const response = await fetch(`${API_BASE}/api/airlines`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: airlineName.value.trim(),
        carrierCode: airlineCode.value.trim().toUpperCase(),
        specialsUrl: airlineUrl.value.trim()
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Could not add that airline.");
    }

    airlines = data.airlines;
    renderAirlineChoices();
    renderComparedAirlines();
    airlineMessage.textContent = `${data.airline.name} added to price comparison.`;
    airlineName.value = "";
    airlineCode.value = "";
    airlineUrl.value = "";
    searchFlights();
  } catch (error) {
    airlineMessage.textContent = error.message;
  }
}

async function saveEmailSubscription(event) {
  event.preventDefault();
  emailMessage.textContent = "Saving email address";

  try {
    const response = await fetch(`${API_BASE}/api/subscriptions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: emailAddress.value.trim(),
        airlineIds: getSelectedAirlineIds()
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Could not save that email address.");
    }

    const selectedNames = airlines
      .filter((airline) => data.airlineIds.includes(airline.id))
      .map((airline) => airline.name)
      .join(", ");
    emailMessage.textContent = `Daily specials for ${selectedNames || "selected airlines"} will be emailed to ${data.email}.`;
    emailAddress.value = "";
  } catch (error) {
    emailMessage.textContent = error.message;
  }
}

departDate.value = isoDaysFromToday(28);
returnDate.value = isoDaysFromToday(42);
updateDateLabels();

function clearOnFirstEdit(input) {
  input.addEventListener("focus", () => {
    if (input.dataset.cleared === "true") return;
    input.value = "";
    input.dataset.cleared = "true";
  });
}

clearOnFirstEdit(fromCity);
clearOnFirstEdit(toCity);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  searchFlights();
});

sortFlights.addEventListener("change", searchFlights);
passengers.addEventListener("change", searchFlights);
cabin.addEventListener("change", searchFlights);
currency.addEventListener("change", searchFlights);
departDate.addEventListener("change", updateDateLabels);
returnDate.addEventListener("change", updateDateLabels);
refreshSpecials.addEventListener("click", loadBritishAirwaysSpecials);
emailForm.addEventListener("submit", saveEmailSubscription);
airlineForm.addEventListener("submit", addAirline);
document.querySelectorAll("input[name='tripType']").forEach((input) => {
  input.addEventListener("change", () => {
    syncTripType();
    searchFlights();
  });
});

swapRoute.addEventListener("click", () => {
  const currentOrigin = fromCity.value;
  fromCity.value = toCity.value;
  toCity.value = currentOrigin;
  searchFlights();
});

resultsList.addEventListener("click", (event) => {
  const button = event.target.closest(".select-button");
  if (!button) return;

  const card = button.closest(".flight-card");
  selectedFlightId = card.dataset.flightId;
  renderFlights();
  updateSummary();
  resetAlternateDates();
});

alternateDatesButton.addEventListener("click", checkAlternateDates);

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installAppButton.hidden = false;
});

installAppButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  installAppButton.hidden = true;
});

if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js");
  });
}

function isIosSafari() {
  const userAgent = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(userAgent);
  const isStandalone = window.navigator.standalone === true;
  return isIos && !isStandalone;
}

if (isIosSafari() && localStorage.getItem("hideIosInstallTip") !== "true") {
  iosInstallTip.hidden = false;
}

dismissIosTip.addEventListener("click", () => {
  localStorage.setItem("hideIosInstallTip", "true");
  iosInstallTip.hidden = true;
});

syncTripType();
loadAirlines()
  .then(() => {
    searchFlights();
    loadBritishAirwaysSpecials();
  })
  .catch((error) => {
    airlineChoices.innerHTML = `<div class="form-message">${escapeHtml(error.message)}</div>`;
    searchFlights();
  });
