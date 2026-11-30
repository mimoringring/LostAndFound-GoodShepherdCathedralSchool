let items = [
  {
    id: 1, tagNumber: "LF-DEMO-0001", name: "My Brain", brand: "broken spine",
    image: "images/im-tired.jpg", location: "Home", date: "November 22, 2026",
    surrenderedBy: "Demo entry", description: "Absolutely not, I just want to take a shower guys.",
    status: "Available", archived: false
  },
  {
    id: 2, tagNumber: "LF-DEMO-0002", name: "Yoko Na", brand: "eto na",
    image: "images/tapon.jpg", location: "Pwet", date: "November 22, 2026",
    surrenderedBy: "Demo entry", description: "wag na wag na wag na",
    status: "Archived", archived: true
  },
  {
    id: 3, tagNumber: "LF-DEMO-0003", name: "YO IM DA GOAT", brand: "heheheh",
    image: "images/goat.jpg", location: "Chararareng", date: "October 9, 1999 eme",
    surrenderedBy: "Demo entry", description: "May pag-asa pa pala sis",
    status: "Archived", archived: true
  },
  {
    id: 4, tagNumber: "LF-DEMO-0004", name: "Test", brand: "broken spine",
    image: "images/filler.jpg", location: "", date: "November 22, 2026",
    surrenderedBy: "Demo entry", description: "",
    status: "Available", archived: false
  },
  {
    id: 5, tagNumber: "LF-DEMO-0005", name: "Hahaha", brand: "broken spine",
    image: "images/filler1.jpg", location: "", date: "November 22, 2026",
    surrenderedBy: "Demo entry", description: "",
    status: "Available", archived: false
  },
  {
    id: 6, tagNumber: "LF-DEMO-0006", name: "Yuh", brand: "broken spine",
    image: "images/filler2.jpg", location: "", date: "November 22, 2026",
    surrenderedBy: "Demo entry", description: "Di pako nag-aaral hehe",
    status: "Available", archived: false
  }
];

const gallery = document.getElementById("itemGallery");
const searchInput = document.getElementById("searchInput");
const emptyState = document.getElementById("emptyState");
const resultsLabel = document.getElementById("resultsLabel");
const modal = document.getElementById("itemModal");
const closeModalButton = document.getElementById("closeModal");
const claimButton = document.getElementById("claimButton");
const toast = document.getElementById("toast");
const addItemButton = document.getElementById("addItemButton");
const uploadModal = document.getElementById("uploadModal");
const closeUploadModalButton = document.getElementById("closeUploadModal");
const uploadForm = document.getElementById("uploadForm");
const itemPhotoInput = document.getElementById("itemPhoto");
const photoPreview = document.getElementById("photoPreview");
const photoPlaceholder = document.getElementById("photoPlaceholder");
const submitItemButton = document.getElementById("submitItemButton");

const DB_NAME = "lostFoundStudentPortal";
const DB_VERSION = 1;
const ITEM_STORE = "submittedItems";
const META_STORE = "metadata";

let activeTab = "home";
let selectedItem = null;
let lastFocusedElement = null;
let toastTimer;
let previewObjectUrl = null;

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support IndexedDB."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ITEM_STORE)) {
        db.createObjectStore(ITEM_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadSubmittedItems() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ITEM_STORE, "readonly");
    const request = transaction.objectStore(ITEM_STORE).getAll();

    request.onsuccess = () => {
      const savedItems = request.result.map(record => ({
        ...record,
        image: record.imageBlob ? URL.createObjectURL(record.imageBlob) : "",
        archived: Boolean(record.archived),
        status: record.archived ? "Archived" : "Available"
      }));
      resolve(savedItems);
    };
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

async function saveSubmittedItem(formData, imageFile) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([ITEM_STORE, META_STORE], "readwrite");
    const itemStore = transaction.objectStore(ITEM_STORE);
    const metaStore = transaction.objectStore(META_STORE);
    const sequenceRequest = metaStore.get("tagSequence");
    let savedItem;

    sequenceRequest.onsuccess = () => {
      const nextSequence = (sequenceRequest.result?.value || 0) + 1;
      const year = new Date().getFullYear();
      const tagNumber = `LF-${year}-${String(nextSequence).padStart(4, "0")}`;

      savedItem = {
        id: `submitted-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        tagNumber,
        name: formData.name,
        brand: "Student submission",
        imageBlob: imageFile,
        location: formData.location,
        date: formData.date,
        surrenderedBy: formData.surrenderedBy,
        description: formData.description || "No additional description provided.",
        status: "Available",
        archived: false,
        createdAt: new Date().toISOString()
      };

      metaStore.put({ key: "tagSequence", value: nextSequence });
      itemStore.add(savedItem);
    };

    transaction.oncomplete = () => {
      db.close();
      resolve({
        ...savedItem,
        image: URL.createObjectURL(imageFile)
      });
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error("Could not save the item.");
      db.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error("The item submission was cancelled.");
      db.close();
      reject(error);
    };
  });
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function renderItems() {
  const query = searchInput.value.trim().toLowerCase();
  const visibleItems = items.filter(item => {
    const matchesTab = activeTab === "archived" ? item.archived : !item.archived;
    const searchable = `${item.name} ${item.brand || ""} ${item.location || ""} ${item.description || ""} ${item.tagNumber || ""} ${item.surrenderedBy || ""}`.toLowerCase();
    return matchesTab && searchable.includes(query);
  });

  gallery.innerHTML = visibleItems.map(item => `
    <button class="item-card" type="button" data-item-id="${escapeHTML(item.id)}" aria-label="View details for ${escapeHTML(item.name)}">
      <img class="item-photo" src="${escapeHTML(item.image || "")}" alt="${escapeHTML(item.name)}" loading="lazy">
      <span class="item-name">${escapeHTML(item.name)}</span>
      <span class="item-tag">${escapeHTML(item.tagNumber || "Tag pending")}</span>
      <span class="item-location">${item.location ? `Found at ${escapeHTML(item.location)}` : "Location not specified"}</span>
      <span class="item-status ${item.archived ? "archived" : ""}">${item.archived ? "Archived" : "Available"}</span>
    </button>
  `).join("");

  emptyState.hidden = visibleItems.length > 0;
  resultsLabel.textContent = activeTab === "archived"
    ? "Previously listed items (NOTE: Archived Items last 3 days before expiry)"
    : "Recently surrendered";
  document.getElementById("homeCount").textContent = items.filter(item => !item.archived).length;
  document.getElementById("archivedCount").textContent = items.filter(item => item.archived).length;
  addItemButton.hidden = activeTab !== "home";
}

function setActiveTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".tab").forEach(button => {
    const selected = button.dataset.tab === tab;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
  });
  renderItems();
}

function openModal(item) {
  selectedItem = item;
  lastFocusedElement = document.activeElement;
  document.getElementById("modalImage").src = item.image || "";
  document.getElementById("modalImage").alt = item.name;
  document.getElementById("modalItemName").textContent = item.name;
  document.getElementById("modalBrand").textContent = item.brand || "";
  document.getElementById("modalTagNumber").textContent = item.tagNumber || "Not assigned";
  document.getElementById("modalDate").textContent = item.date || "Not provided";
  document.getElementById("modalLocation").textContent = item.location || "Not provided";
  document.getElementById("modalSurrenderedBy").textContent = item.surrenderedBy || "Not provided";
  document.getElementById("modalStatus").textContent = item.archived ? "Archived" : "Available";
  document.getElementById("modalStatus").classList.toggle("archived", item.archived);
  document.getElementById("modalDescription").textContent = item.description || "No description provided.";
  claimButton.disabled = item.archived;
  claimButton.textContent = item.archived ? "Item archived" : "Request to claim ↗";
  claimButton.classList.toggle("disabled", item.archived);
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  closeModalButton.focus();
}

function closeModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  if (lastFocusedElement) lastFocusedElement.focus();
}

function openUploadModal() {
  lastFocusedElement = document.activeElement;
  uploadModal.classList.add("open");
  uploadModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  document.getElementById("newItemName").focus();
}

function closeUploadModal() {
  uploadModal.classList.remove("open");
  uploadModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  uploadForm.reset();
  photoPreview.hidden = true;
  photoPreview.removeAttribute("src");
  photoPlaceholder.hidden = false;
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
  if (lastFocusedElement) lastFocusedElement.focus();
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3800);
}

itemPhotoInput.addEventListener("change", () => {
  const file = itemPhotoInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    itemPhotoInput.value = "";
    showToast("Please choose an image file.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    itemPhotoInput.value = "";
    showToast("Please choose an image smaller than 5 MB.");
    return;
  }

  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = URL.createObjectURL(file);
  photoPreview.src = previewObjectUrl;
  photoPreview.hidden = false;
  photoPlaceholder.hidden = true;
});

uploadForm.addEventListener("submit", async event => {
  event.preventDefault();

  const imageFile = itemPhotoInput.files[0];
  if (!imageFile) {
    showToast("Please upload an item photo first.");
    return;
  }

  const formData = {
    name: document.getElementById("newItemName").value.trim(),
    description: document.getElementById("newItemDescription").value.trim(),
    location: document.getElementById("newItemLocation").value.trim(),
    date: document.getElementById("newItemDate").value,
    surrenderedBy: document.getElementById("newItemSurrenderedBy").value.trim()
  };

  if (!formData.name || !formData.location || !formData.date || !formData.surrenderedBy) {
    showToast("Please complete all required fields.");
    return;
  }

  submitItemButton.disabled = true;
  submitItemButton.textContent = "Submitting...";

  try {
    const newItem = await saveSubmittedItem(formData, imageFile);
    items.unshift(newItem);
    searchInput.value = "";
    setActiveTab("home");
    closeUploadModal();
    showToast(`Item submitted successfully! Tag number: ${newItem.tagNumber}`);
  } catch (error) {
    console.error("Item submission failed:", error);
    showToast("The item could not be saved. Please try again.");
  } finally {
    submitItemButton.disabled = false;
    submitItemButton.textContent = "Submit Item";
  }
});

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => setActiveTab(button.dataset.tab));
});
searchInput.addEventListener("input", renderItems);

gallery.addEventListener("click", event => {
  const card = event.target.closest("[data-item-id]");
  if (!card) return;
  const item = items.find(entry => String(entry.id) === card.dataset.itemId);
  if (item) openModal(item);
});

addItemButton.addEventListener("click", openUploadModal);
closeModalButton.addEventListener("click", closeModal);
closeUploadModalButton.addEventListener("click", closeUploadModal);

modal.addEventListener("click", event => {
  if (event.target === modal) closeModal();
});
uploadModal.addEventListener("click", event => {
  if (event.target === uploadModal) closeUploadModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (uploadModal.classList.contains("open")) closeUploadModal();
    else if (modal.classList.contains("open")) closeModal();
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
  }
});

claimButton.addEventListener("click", () => {
  if (!selectedItem || selectedItem.archived) return;
  showToast("Claim requests will be connected when the admin features are added.");
});

async function initializePortal() {
  try {
    const savedItems = await loadSubmittedItems();
    items = [...savedItems, ...items];
  } catch (error) {
    console.error("Could not load saved submissions:", error);
    showToast("Browser storage could not be opened. New submissions may not be saved.");
  }
  renderItems();
}

initializePortal();
