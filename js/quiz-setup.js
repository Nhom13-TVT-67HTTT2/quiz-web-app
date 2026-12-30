import { db } from "./firebase-config.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { fetchCategories } from "./quiz-api.js";

// ============================================================
// PHẦN 1: LẤY THẺ HTML & XỬ LÝ CHUYỂN TAB
// ============================================================
const tabApi = document.getElementById("tab-api");
const tabCustom = document.getElementById("tab-custom");
const panelApi = document.getElementById("panel-api");
const panelCustom = document.getElementById("panel-custom");

const categorySelect = document.getElementById("category-select");
const categoryStatus = document.getElementById("category-status");
const difficultySelect = document.getElementById("difficulty-select");
const amountSelect = document.getElementById("amount-select");
const btnStartApi = document.getElementById("btn-start-api");

const customSearch = document.getElementById("custom-search");
const customDifficultyFilter = document.getElementById("custom-difficulty-filter");
const customSort = document.getElementById("custom-sort");
const customQuizList = document.getElementById("custom-quiz-list");

let allCustomQuizzes = [];
let hasScrolledToPreset = false;

function switchTab(source) {
  if (source === "custom") {
    tabCustom.classList.add("active");
    tabApi.classList.remove("active");
    panelCustom.classList.remove("d-none");
    panelApi.classList.add("d-none");
  } else {
    tabApi.classList.add("active");
    tabCustom.classList.remove("active");
    panelApi.classList.remove("d-none");
    panelCustom.classList.add("d-none");
  }
}

tabApi.addEventListener("click", () => switchTab("api"));
tabCustom.addEventListener("click", () => switchTab("custom"));

// ============================================================
// PHẦN 2: ĐỌC THAM SỐ TỪ URL
// ============================================================
const params = new URLSearchParams(window.location.search);
const presetCategory = params.get("category");
const presetSource = params.get("source");
const presetQuizId = params.get("id");

if (presetSource === "custom") {
  switchTab("custom");
} else {
  switchTab("api");
}

// ============================================================
// PHẦN 3: TẢI DỮ LIỆU ĐỘNG BẰNG async/await + try/catch
// ============================================================
async function loadCategories() {
  categoryStatus.className = "inline-status mb-0";
  categoryStatus.textContent = "Đang tải danh sách chủ đề...";

  try {
    const categories = await fetchCategories();
    categorySelect.innerHTML = "";

    for (let i = 0; i < categories.length; i++) {
      const opt = document.createElement("option");
      opt.value = categories[i].id;
      opt.textContent = categories[i].name;
      categorySelect.appendChild(opt);
    }

    if (presetCategory) {
      let found = false;
      for (let i = 0; i < categorySelect.options.length; i++) {
        if (categorySelect.options[i].value === presetCategory) {
          found = true;
          break;
        }
      }
      if (found) {
        categorySelect.value = presetCategory;
      }
    }

    categoryStatus.textContent = "";
  } catch (error) {
    console.log("Lỗi tải chủ đề API:", error.message);
    categorySelect.innerHTML = `
      <option value="9">General Knowledge (Mặc định)</option>
      <option value="18">Science: Computers (Mặc định)</option>
      <option value="21">Sports (Mặc định)</option>
    `;
    if (presetCategory) {
      categorySelect.value = presetCategory;
    }
    categoryStatus.className = "inline-status error mb-0";
    categoryStatus.innerHTML =
      'Không tải được chủ đề từ API. <button type="button" id="btn-retry-cat" class="btn btn-outline-danger btn-sm ms-1 py-0">Thử lại</button>';
    document.getElementById("btn-retry-cat").addEventListener("click", loadCategories);
  }
}

btnStartApi.addEventListener("click", () => {
  const category = categorySelect.value;
  const selectedOpt = categorySelect.options[categorySelect.selectedIndex];
  const categoryName = selectedOpt ? selectedOpt.textContent : "Kiến thức chung";
  const difficulty = difficultySelect.value;
  const amount = amountSelect.value;

  const query = new URLSearchParams({
    source: "api",
    category: category,
    categoryName: categoryName,
    difficulty: difficulty,
    amount: amount
  });

  window.location.href = `quiz-play.html?${query.toString()}`;
});

function getDifficultyLabel(level) {
  if (level === "easy") return "Dễ";
  if (level === "hard") return "Khó";
  return "Trung bình";
}

function getDifficultyBadgeClass(level) {
  if (level === "easy") return "badge EASY text-dark";
  if (level === "hard") return "badge HARD";
  return "badge MEDIUM text-dark";
}

async function loadCustomQuizzes() {
  customQuizList.innerHTML = `
    <div class="col-12">
      <div class="card text-center py-4 text-secondary">Đang tải danh sách bộ đề...</div>
    </div>
  `;

  try {
    const snapshot = await getDocs(collection(db, "customQuizzes"));
    allCustomQuizzes = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();

      let createdAtMs = 0;
      if (data.createdAt && typeof data.createdAt.toMillis === "function") {
        createdAtMs = data.createdAt.toMillis();
      } else if (data.createdAt instanceof Date) {
        createdAtMs = data.createdAt.getTime();
      }

      allCustomQuizzes.push({
        id: docSnap.id,
        title: data.title || "Bộ đề chưa đặt tên",
        category: data.category || "Tổng hợp",
        difficulty: data.difficulty || "medium",
        authorName: data.authorName || "Thành viên",
        questionsCount: Array.isArray(data.questions) ? data.questions.length : 0,
        createdAtMs: createdAtMs
      });
    });

    renderCustomQuizzes();
  } catch (error) {
    console.log("Lỗi tải customQuizzes:", error.message);
    customQuizList.innerHTML = `
      <div class="col-12">
        <div class="card border-danger bg-danger-subtle text-danger text-center py-4">
          <p class="mb-2">Không tải được danh sách bộ đề từ Firebase.</p>
          <div>
            <button type="button" id="btn-retry-custom" class="btn btn-outline-danger btn-sm">Thử lại</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("btn-retry-custom").addEventListener("click", loadCustomQuizzes);
  }
}

function renderCustomQuizzes() {
  const keyword = customSearch.value.trim().toLowerCase();
  const diffFilter = customDifficultyFilter.value;
  const sortType = customSort.value;

  const filtered = [];
  for (let i = 0; i < allCustomQuizzes.length; i++) {
    const quiz = allCustomQuizzes[i];
    const matchKeyword =
      quiz.title.toLowerCase().includes(keyword) ||
      quiz.category.toLowerCase().includes(keyword);
    const matchDiff = diffFilter === "all" || quiz.difficulty === diffFilter;

    if (matchKeyword && matchDiff) {
      filtered.push(quiz);
    }
  }

  if (sortType === "oldest") {
    filtered.sort((a, b) => a.createdAtMs - b.createdAtMs);
  } else if (sortType === "title") {
    filtered.sort((a, b) => a.title.localeCompare(b.title, "vi"));
  } else {
    filtered.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  customQuizList.innerHTML = "";

  if (filtered.length === 0) {
    const emptyCol = document.createElement("div");
    emptyCol.className = "col-12";
    const emptyCard = document.createElement("div");
    emptyCard.className = "card text-center py-4 text-secondary";
    emptyCard.textContent =
      allCustomQuizzes.length === 0
        ? "Chưa có bộ đề tự tạo nào trên Firestore."
        : "Không tìm thấy bộ đề phù hợp.";
    emptyCol.appendChild(emptyCard);
    customQuizList.appendChild(emptyCol);
    return;
  }

  let matchedCard = null;

  for (let i = 0; i < filtered.length; i++) {
    const quiz = filtered[i];

    const col = document.createElement("div");
    col.className = "col-12 col-md-4";

    const card = document.createElement("div");
    card.className = "card h-100 shadow-sm quiz-item";
    if (presetQuizId && quiz.id === presetQuizId) {
      card.classList.add("highlight-card");
      matchedCard = card;
    }

    const body = document.createElement("div");
    body.className = "card-body d-flex flex-column justify-content-between gap-3";

    const topWrap = document.createElement("div");

    const topRow = document.createElement("div");
    topRow.className = "d-flex justify-content-between align-items-start gap-2 mb-2";

    const titleEl = document.createElement("h3");
    titleEl.className = "h6 fw-bold mb-0";
    titleEl.textContent = quiz.title;

    const badge = document.createElement("span");
    badge.className = getDifficultyBadgeClass(quiz.difficulty);
    badge.textContent = getDifficultyLabel(quiz.difficulty);

    topRow.appendChild(titleEl);
    topRow.appendChild(badge);

    const metaEl = document.createElement("p");
    metaEl.className = "text-secondary small mb-0";
    metaEl.textContent = `${quiz.category} • ${quiz.questionsCount} câu • Bởi: ${quiz.authorName}`;

    topWrap.appendChild(topRow);
    topWrap.appendChild(metaEl);

    const playLink = document.createElement("a");
    playLink.href = `quiz-play.html?source=custom&id=${encodeURIComponent(quiz.id)}`;
    playLink.className = "btn btn-tvt btn-sm fw-semibold align-self-start";
    playLink.textContent = "Làm bài";

    body.appendChild(topWrap);
    body.appendChild(playLink);
    card.appendChild(body);
    col.appendChild(card);
    customQuizList.appendChild(col);
  }

  if (matchedCard && !hasScrolledToPreset) {
    hasScrolledToPreset = true;
    matchedCard.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

customSearch.addEventListener("input", renderCustomQuizzes);
customDifficultyFilter.addEventListener("change", renderCustomQuizzes);
customSort.addEventListener("change", renderCustomQuizzes);

loadCategories();
loadCustomQuizzes();