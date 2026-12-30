// Save and load data in the browser (localStorage)
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("clock:" + key)) ?? fallback;
  } catch (error) {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem("clock:" + key, JSON.stringify(value));
  } catch (error) {
    console.warn("Could not save", error);
  }
}

// City list: name and time zone. Daylight saving is handled by the browser.
const CITIES = [
  ["Chennai","Asia/Kolkata"],["London","Europe/London"],["New York","America/New_York"],["Los Angeles","America/Los_Angeles"],
  ["Chicago","America/Chicago"],["Toronto","America/Toronto"],["Sao Paulo","America/Sao_Paulo"],["Mexico City","America/Mexico_City"],
  ["Paris","Europe/Paris"],["Berlin","Europe/Berlin"],["Madrid","Europe/Madrid"],["Rome","Europe/Rome"],["Moscow","Europe/Moscow"],
  ["Cairo","Africa/Cairo"],["Johannesburg","Africa/Johannesburg"],["Nairobi","Africa/Nairobi"],["Dubai","Asia/Dubai"],
  ["Karachi","Asia/Karachi"],["Dhaka","Asia/Dhaka"],["Bangkok","Asia/Bangkok"],["Singapore","Asia/Singapore"],
  ["Hong Kong","Asia/Hong_Kong"],["Tokyo","Asia/Tokyo"],["Seoul","Asia/Seoul"],["Sydney","Australia/Sydney"],["Auckland","Pacific/Auckland"]
].map(([name, zone]) => ({ name, zone }));
const DAY_NAMES = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

const $ = (id) => document.getElementById(id);

function formatTime(date, hour12, zone, seconds = true) {
  return date.toLocaleTimeString("en-IN", { timeZone: zone, hour12, hour: "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined });
}

// How far a city is from UTC, for example GMT+5:30
function offsetText(date, zone) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(date);
  return parts.find((p) => p.type === "timeZoneName").value;
}

function hourIn(date, zone) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(date));
}

function renderCities(cities, hour12) {
  const now = new Date();
  $("cityList").innerHTML = cities.map((zone, i) => {
    const city = CITIES.find((c) => c.zone === zone);
    const hour = hourIn(now, zone);
    const icon = hour >= 6 && hour < 18 ? "☀️" : "🌙";
    const buttons = i === 0 ? "<span>Your city (pinned)</span>" :
      `<span><button data-up="${i}" aria-label="Move up">↑</button><button data-down="${i}" aria-label="Move down">↓</button><button data-remove="${i}">Remove</button></span>`;
    return `<li><b>${icon} ${city.name}</b><span>${formatTime(now, hour12, zone, false)} (${offsetText(now, zone)})</span>${buttons}</li>`;
  }).join("");
}

function renderStrip(cities) {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  $("strip").innerHTML = cities.map((zone) => {
    let row = `<tr><th>${CITIES.find((c) => c.zone === zone).name}</th>`;
    for (let h = 0; h < 24; h++) {
      const hour = hourIn(new Date(start.getTime() + h * 3600000), zone);
      row += `<td class="${hour >= 9 && hour < 18 ? "day" : ""}">${hour}</td>`;
    }
    return row + "</tr>";
  }).join("");
}

// Keeps a typed label from being read as HTML
function safe(text) {
  const box = document.createElement("div");
  box.textContent = text;
  return box.innerHTML;
}

function renderAlarms(alarms) {
  $("alarmList").innerHTML = alarms.map((a) => {
    const days = a.days.length ? a.days.map((d) => DAY_NAMES[d]).join(", ") : "Once";
    return `<li><b>${a.time}</b><span>${safe(a.label)} | ${days} | ${a.sound}</span><span>
      <button data-toggle="${a.id}">${a.enabled ? "On" : "Off"}</button>
      <button data-edit="${a.id}">Edit</button><button data-delete="${a.id}">Delete</button></span></li>`;
  }).join("") || "<p>No alarms yet. Add your first alarm above.</p>";
}

// Main program: clock, world clock and alarms
const settings = load("settings", { hour12: true, dark: true });
let cities = load("cities", ["Asia/Kolkata", "Europe/London", "America/New_York"]);
let alarms = load("alarms", []);
let editingId = null;
let ringing = null;
let soundTimer = null;
let audio = null;
let lastMinute = new Date().getMinutes();

// ---------- Clock ----------
for (let i = 0; i < 12; i++) {
  $("ticks").innerHTML += `<line x1="100" y1="10" x2="100" y2="18" transform="rotate(${i * 30} 100 100)"/>`;
}
const turn = (id, angle) => $(id).setAttribute("transform", `rotate(${angle} 100 100)`);

function drawClock() {
  const now = new Date();
  // The same moment as clock time in the chosen city
  const local = new Date(now.toLocaleString("en-US", { timeZone: cities[0] }));
  const s = local.getSeconds() + now.getMilliseconds() / 1000; // smooth sweep
  const m = local.getMinutes() + s / 60;
  const h = (local.getHours() % 12) + m / 60;
  turn("secondHand", s * 6);
  turn("minuteHand", m * 6);
  turn("hourHand", h * 30);
  $("digital").textContent = formatTime(now, settings.hour12, cities[0]);
  $("date").textContent = now.toLocaleDateString("en-IN", { timeZone: cities[0], weekday: "long", day: "numeric", month: "long", year: "numeric" });
  requestAnimationFrame(drawClock);
}

// ---------- World clock ----------
$("citySelect").innerHTML = CITIES.map((c) => `<option value="${c.zone}">${c.name}</option>`).join("");

$("mainCity").innerHTML = $("citySelect").innerHTML;

// Choosing a city moves it to the top, and the main clock follows it
$("mainCity").onchange = () => {
  const zone = $("mainCity").value;
  cities = [zone, ...cities.filter((c) => c !== zone)];
  changeCities();
};

function showWorld() {
  $("mainCity").value = cities[0];
  renderCities(cities, settings.hour12);
  renderStrip(cities);
}
function changeCities() {
  save("cities", cities);
  showWorld();
}
$("addCity").onclick = () => {
  const zone = $("citySelect").value;
  if (!cities.includes(zone)) cities.push(zone);
  changeCities();
};
$("cityList").onclick = (event) => {
  const { up, down, remove } = event.target.dataset;
  const swap = (a, b) => ([cities[a], cities[b]] = [cities[b], cities[a]]);
  if (remove) cities.splice(Number(remove), 1);
  else if (up && up > 1) swap(Number(up), up - 1); // position 0 stays pinned
  else if (down && Number(down) < cities.length - 1) swap(Number(down), Number(down) + 1);
  else return;
  changeCities();
};

// ---------- Alarms ----------
DAY_NAMES.forEach((name, i) => {
  $("days").insertAdjacentHTML("beforeend", `<label><input type="checkbox" value="${i}"> ${name}</label> `);
});

// Finds the next date and time when an alarm should ring
function nextTime(alarm) {
  const [hours, minutes] = alarm.time.split(":").map(Number);
  const next = new Date();
  next.setHours(hours, minutes, 0, 0);
  while (next <= new Date() || (alarm.days.length && !alarm.days.includes(next.getDay()))) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime();
}
function changeAlarms() {
  save("alarms", alarms);
  renderAlarms(alarms);
}
$("alarmForm").onsubmit = (event) => {
  event.preventDefault();
  const alarm = {
    id: editingId || Date.now(),
    time: $("alarmTime").value,
    label: $("alarmLabel").value.trim() || "Alarm",
    sound: $("alarmSound").value,
    days: [...document.querySelectorAll("#days input:checked")].map((box) => Number(box.value)),
    enabled: true
  };
  alarm.next = nextTime(alarm);
  alarms = alarms.filter((a) => a.id !== alarm.id).concat(alarm);
  editingId = null;
  $("saveAlarm").textContent = "Save alarm";
  event.target.reset();
  changeAlarms();
};
$("alarmList").onclick = (event) => {
  const { toggle, edit, delete: del } = event.target.dataset;
  const alarm = alarms.find((a) => a.id === Number(toggle || edit || del));
  if (!alarm) return;
  if (del) alarms = alarms.filter((a) => a !== alarm);
  if (toggle) {
    alarm.enabled = !alarm.enabled;
    alarm.next = nextTime(alarm);
  }
  if (edit) {
    editingId = alarm.id;
    $("alarmTime").value = alarm.time;
    $("alarmLabel").value = alarm.label;
    $("alarmSound").value = alarm.sound;
    document.querySelectorAll("#days input").forEach((box) => (box.checked = alarm.days.includes(Number(box.value))));
    $("saveAlarm").textContent = "Update alarm";
  }
  changeAlarms();
};

// ---------- Sound and ringing ----------
// Browsers allow sound only after the user has clicked the page
document.addEventListener("click", () => {
  audio = audio || new AudioContext();
  audio.resume();
});
function playSound(type) {
  if (!audio) return;
  const tone = audio.createOscillator();
  tone.type = { beep: "sine", bell: "triangle", buzz: "sawtooth" }[type];
  tone.frequency.value = { beep: 880, bell: 1320, buzz: 220 }[type];
  tone.connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.5);
}
function ring(alarm) {
  ringing = alarm;
  $("ringText").textContent = `⏰ ${alarm.label} (${alarm.time})`;
  $("overlay").hidden = false;
  clearInterval(soundTimer);
  soundTimer = setInterval(() => playSound(alarm.sound), 1000);
}
function stopRinging() {
  clearInterval(soundTimer);
  $("overlay").hidden = true;
  ringing = null;
}
function snooze(minutes) {
  ringing.snoozeAt = Date.now() + minutes * 60000;
  save("alarms", alarms);
  stopRinging();
}
$("snooze5").onclick = () => snooze(5);
$("snooze10").onclick = () => snooze(10);
$("dismiss").onclick = stopRinging;

function checkAlarms() {
  if (ringing) return;
  const now = Date.now();
  for (const alarm of alarms) {
    const snoozed = alarm.snoozeAt && now >= alarm.snoozeAt;
    const due = alarm.enabled && now >= alarm.next;
    if (!snoozed && !due) continue;
    delete alarm.snoozeAt;
    const missed = due && !snoozed && now - alarm.next > 60000;
    if (due) {
      if (alarm.days.length) alarm.next = nextTime(alarm);
      else alarm.enabled = false;
    }
    changeAlarms();
    if (missed) alert(`Missed alarm: ${alarm.label} at ${alarm.time}`);
    else ring(alarm);
    break;
  }
}

// ---------- Buttons and start ----------
document.querySelector("nav").onclick = (event) => {
  const name = event.target.dataset.tab;
  if (!name) return;
  document.querySelectorAll(".tab, nav button").forEach((el) => el.classList.remove("active"));
  $(name).classList.add("active");
  event.target.classList.add("active");
};
$("formatBtn").onclick = () => {
  settings.hour12 = !settings.hour12;
  save("settings", settings);
  showWorld();
};
$("themeBtn").onclick = () => {
  settings.dark = document.body.classList.toggle("dark");
  save("settings", settings);
};
$("fullBtn").onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
};

document.body.classList.toggle("dark", settings.dark);
drawClock();
showWorld();
renderAlarms(alarms);
setInterval(() => {
  // Redraw the city list only when the minute changes, so button clicks are not lost
  if (new Date().getMinutes() !== lastMinute) {
    lastMinute = new Date().getMinutes();
    showWorld();
  }
  checkAlarms();
}, 1000);
