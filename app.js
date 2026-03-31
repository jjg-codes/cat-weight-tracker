const STORAGE_KEY = "kittenWeightTracker:v1";
const MAX_PHOTO_FILE_BYTES = 12 * 1024 * 1024;
const MAX_PHOTO_EDGE_PX = 640;

/** @typedef {{ id: string, date: string, grams: number }} WeightEntry */
/** @typedef {{ id: string, name: string, weights: WeightEntry[], photo: string | null }} Kitten */
/** @typedef {{ kittens: Kitten[] }} Store */

/**
 * @param {File} file
 * @returns {Promise<string>}
 */
function fileToStoredPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Not an image"));
      return;
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      reject(new Error("File too large"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== "string") {
        reject(new Error("Read failed"));
        return;
      }
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w < 1 || h < 1) {
          reject(new Error("Invalid image"));
          return;
        }
        if (w > MAX_PHOTO_EDGE_PX || h > MAX_PHOTO_EDGE_PX) {
          if (w >= h) {
            h = Math.round((h * MAX_PHOTO_EDGE_PX) / w);
            w = MAX_PHOTO_EDGE_PX;
          } else {
            w = Math.round((w * MAX_PHOTO_EDGE_PX) / h);
            h = MAX_PHOTO_EDGE_PX;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.88));
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => reject(new Error("Load failed"));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error("Read failed"));
    reader.readAsDataURL(file);
  });
}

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
        photo:
          typeof k.photo === "string" && k.photo.startsWith("data:image/")
            ? k.photo
            : null,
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
    const photoFrame = node.querySelector(".kitten-photo-frame");
    const photoImg = node.querySelector(".kitten-photo");
    const photoInput = node.querySelector(".input-photo");
    const removePhotoBtn = node.querySelector(".btn-remove-photo");

    card.dataset.kittenId = kitten.id;
    title.textContent = kitten.name;
    removeKittenBtn.dataset.kittenId = kitten.id;
    form.dataset.kittenId = kitten.id;
    photoInput.dataset.kittenId = kitten.id;
    removePhotoBtn.dataset.kittenId = kitten.id;

    if (kitten.photo) {
      photoFrame.classList.add("has-photo");
      photoImg.src = kitten.photo;
      photoImg.alt = `Photo of ${kitten.name}`;
      removePhotoBtn.hidden = false;
    } else {
      photoFrame.classList.remove("has-photo");
      photoImg.removeAttribute("src");
      photoImg.alt = "";
      removePhotoBtn.hidden = true;
    }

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

  kittenListEl.querySelectorAll(".input-photo").forEach((input) => {
    input.onchange = async () => {
      const kittenId = input.dataset.kittenId;
      const file = input.files?.[0];
      input.value = "";
      if (!file || !kittenId) return;
      const kitten = store.kittens.find((k) => k.id === kittenId);
      if (!kitten) return;
      try {
        kitten.photo = await fileToStoredPhoto(file);
        saveStore(store);
        render(store);
      } catch {
        /* invalid or oversized image */
      }
    };
  });

  kittenListEl.querySelectorAll(".btn-remove-photo").forEach((btn) => {
    btn.onclick = () => {
      const kittenId = btn.dataset.kittenId;
      const kitten = store.kittens.find((k) => k.id === kittenId);
      if (!kitten) return;
      kitten.photo = null;
      saveStore(store);
      render(store);
    };
  });
}

addKittenForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const nameInput = document.getElementById("kitten-name");
  const photoInput = document.getElementById("kitten-photo");
  const name = nameInput.value.trim();
  if (!name) return;

  let photo = null;
  const file = photoInput.files?.[0];
  if (file) {
    try {
      photo = await fileToStoredPhoto(file);
    } catch {
      photo = null;
    }
  }

  const store = loadStore();
  store.kittens.push({
    id: uid(),
    name,
    photo,
    weights: [],
  });
  nameInput.value = "";
  photoInput.value = "";
  saveStore(store);
  render(store);
});

render(loadStore());
