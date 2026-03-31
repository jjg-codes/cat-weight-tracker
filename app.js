const STORAGE_KEY = "kittenWeightTracker:v1";

/** @typedef {{ id: string, date: string, grams: number }} WeightEntry */
/** @typedef {{ id: string, name: string, weights: WeightEntry[] }} Kitten */
/** @typedef {{ kittens: Kitten[] }} Store */

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { kittens: [] };
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.kittens)) return { kittens: [] };
    return {
      kittens: data.kittens.map((k) => ({
        id: String(k.id),
        name: String(k.name || "Unnamed"),
        weights: Array.isArray(k.weights)
          ? k.weights.map((w) => ({
              id: String(w.id),
              date: String(w.date),
              grams: Number(w.grams) || 0,
            }))
          : [],
      })),
    };
  } catch {
    return { kittens: [] };
  }
}

/** @param {Store} store */
function saveStore(store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function uid() {
  return crypto.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** @param {WeightEntry[]} weights */
function sortedWeights(weights) {
  return [...weights].sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    return a.id.localeCompare(b.id);
  });
}

/** @param {number | null} delta */
function formatDelta(delta) {
  if (delta === null) return "—";
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta} g`;
}

/** @param {HTMLElement} listEl */
function renderEmpty(listEl) {
  listEl.innerHTML = "";
  const div = document.createElement("div");
  div.className = "empty-state";
  div.innerHTML = "<p>No kittens yet. Add one above to start tracking weights.</p>";
  listEl.appendChild(div);
}

const kittenTemplate = document.getElementById("kitten-card-template");
const weightRowTemplate = document.getElementById("weight-row-template");
const kittenListEl = document.getElementById("kitten-list");
const addKittenForm = document.getElementById("add-kitten-form");

/** @param {Store} store */
function render(store) {
  if (store.kittens.length === 0) {
    renderEmpty(kittenListEl);
    return;
  }

  kittenListEl.innerHTML = "";

  for (const kitten of store.kittens) {
    const node = kittenTemplate.content.cloneNode(true);
    const card = node.querySelector(".kitten-card");
    const title = node.querySelector(".kitten-card__title");
    const removeKittenBtn = node.querySelector(".btn-remove-kitten");
    const form = node.querySelector(".add-weight-form");
    const weightsUl = node.querySelector(".weights");
    const weightsWrap = node.querySelector(".weights-wrap");
    const dateInput = node.querySelector(".weight-date");

    card.dataset.kittenId = kitten.id;
    title.textContent = kitten.name;
    removeKittenBtn.dataset.kittenId = kitten.id;
    form.dataset.kittenId = kitten.id;

    const today = new Date().toISOString().slice(0, 10);
    dateInput.value = today;

    const ordered = sortedWeights(kitten.weights);
    if (ordered.length > 0) weightsWrap.classList.add("has-rows");

    ordered.forEach((w, index) => {
      const prev = index > 0 ? ordered[index - 1].grams : null;
      const delta = prev === null ? null : w.grams - prev;

      const row = weightRowTemplate.content.cloneNode(true);
      const li = row.querySelector(".weight-row");
      const dateSpan = row.querySelector(".weight-row__date");
      const valueSpan = row.querySelector(".weight-row__value");
      const deltaSpan = row.querySelector(".weight-row__delta");
      const removeBtn = row.querySelector(".btn-remove-weight");

      const formattedDate = new Date(w.date + "T12:00:00").toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      dateSpan.textContent = formattedDate;
      valueSpan.textContent = `${w.grams} g`;

      deltaSpan.textContent = formatDelta(delta);
      deltaSpan.classList.remove("weight-row__delta--up", "weight-row__delta--down", "weight-row__delta--none");
      if (delta === null) {
        deltaSpan.classList.add("weight-row__delta--none");
      } else if (delta > 0) {
        deltaSpan.classList.add("weight-row__delta--up");
      } else if (delta < 0) {
        deltaSpan.classList.add("weight-row__delta--down");
      } else {
        deltaSpan.classList.add("weight-row__delta--none");
      }

      removeBtn.dataset.kittenId = kitten.id;
      removeBtn.dataset.weightId = w.id;

      weightsUl.appendChild(row);
    });

    kittenListEl.appendChild(node);
  }

  bindCardEvents(store);
}

/** @param {Store} store */
function bindCardEvents(store) {
  kittenListEl.querySelectorAll(".btn-remove-kitten").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.kittenId;
      store.kittens = store.kittens.filter((k) => k.id !== id);
      saveStore(store);
      render(store);
    };
  });

  kittenListEl.querySelectorAll(".add-weight-form").forEach((form) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const kittenId = form.dataset.kittenId;
      const kitten = store.kittens.find((k) => k.id === kittenId);
      if (!kitten) return;

      const dateInput = form.querySelector(".weight-date");
      const valueInput = form.querySelector(".weight-value");
      const grams = Math.round(Number(valueInput.value));
      if (!Number.isFinite(grams) || grams < 0) return;

      kitten.weights.push({
        id: uid(),
        date: dateInput.value,
        grams,
      });
      valueInput.value = "";
      saveStore(store);
      render(store);
    };
  });

  kittenListEl.querySelectorAll(".btn-remove-weight").forEach((btn) => {
    btn.onclick = () => {
      const kittenId = btn.dataset.kittenId;
      const weightId = btn.dataset.weightId;
      const kitten = store.kittens.find((k) => k.id === kittenId);
      if (!kitten) return;
      kitten.weights = kitten.weights.filter((w) => w.id !== weightId);
      saveStore(store);
      render(store);
    };
  });
}

addKittenForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const nameInput = document.getElementById("kitten-name");
  const name = nameInput.value.trim();
  if (!name) return;

  const store = loadStore();
  store.kittens.push({
    id: uid(),
    name,
    weights: [],
  });
  nameInput.value = "";
  saveStore(store);
  render(store);
});

render(loadStore());
