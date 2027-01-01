import { db } from "./firebase-config.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { fetchCategories } from "./quiz-api.js";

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

const params = new URLSearchParams(window.location.search);
const presetCategory = params.get("category");
const presetSource = params.get("source");
const presetQuizId = params.get("id");

if (presetSource === "custom") {
  switchTab("custom");
} else {
  switchTab("api");
}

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

btnStartApi.addEventListener("click", function () {
  const category = categorySelect.value;
  const difficulty = difficultySelect.value;
  const amount = amountSelect.value;

  const index = categorySelect.selectedIndex;
  let categoryName = "Kiến thức chung";
  if (index >= 0) {
    categoryName = categorySelect.options[index].textContent;
  }

  const url =
    "quiz-play.html?source=api" +
    "&category=" + category +
    "&categoryName=" + encodeURIComponent(categoryName) +
    "&difficulty=" + difficulty +
    "&amount=" + amount;

  window.location.href = url;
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
  customQuizList.innerHTML =
    '<div class="col-12">' +
      '<div class="card text-center py-4 text-secondary">Đang tải danh sách bộ đề...</div>' +
    '</div>';

  try {
    const snapshot = await getDocs(collection(db, "customQuizzes"));
    const docs = snapshot.docs;
    allCustomQuizzes = [];

    for (let i = 0; i < docs.length; i++) {
      const docSnap = docs[i];
      const data = docSnap.data();

      let createdAtMs = 0;
      if (data.createdAt && data.createdAt.toMillis) {
        createdAtMs = data.createdAt.toMillis();
      } else if (data.createdAt instanceof Date) {
        createdAtMs = data.createdAt.getTime();
      }

      let count = 0;
      if (Array.isArray(data.questions)) {
        count = data.questions.length;
      }

      allCustomQuizzes.push({
        id: docSnap.id,
        title: data.title || "Bộ đề chưa đặt tên",
        category: data.category || "Tổng hợp",
        difficulty: data.difficulty || "medium",
        authorName: data.authorName || "Thành viên",
        questionsCount: count,
        createdAtMs: createdAtMs
      });
    }

    renderCustomQuizzes();
  } catch (error) {
    console.log("Lỗi tải customQuizzes:", error.message);
    customQuizList.innerHTML =
      '<div class="col-12">' +
        '<div class="card border-danger bg-danger-subtle text-danger text-center py-4">' +
          '<p class="mb-2">Không tải được danh sách bộ đề từ Firebase.</p>' +
          '<div><button type="button" id="btn-retry-custom" class="btn btn-outline-danger btn-sm">Thử lại</button></div>' +
        '</div>' +
      '</div>';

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
    const titleLower = quiz.title.toLowerCase();
    const catLower = quiz.category.toLowerCase();

    const matchKeyword = titleLower.includes(keyword) || catLower.includes(keyword);
    const matchDiff = (diffFilter === "all") || (quiz.difficulty === diffFilter);

    if (matchKeyword && matchDiff) {
      filtered.push(quiz);
    }
  }

  if (sortType === "oldest") {
    filtered.sort(function (a, b) {
      return a.createdAtMs - b.createdAtMs; 
    });
  } else if (sortType === "title") {
    filtered.sort(function (a, b) {
      return a.title.localeCompare(b.title, "vi"); 
    });
  } else {
    filtered.sort(function (a, b) {
      return b.createdAtMs - a.createdAtMs; 
    });
  }

  if (filtered.length === 0) {
    let message = "Không tìm thấy bộ đề phù hợp.";
    if (allCustomQuizzes.length === 0) {
      message = "Chưa có bộ đề tự tạo nào trên Firestore.";
    }
    customQuizList.innerHTML =
      '<div class="col-12">' +
        '<div class="card text-center py-4 text-secondary">' + message + '</div>' +
      '</div>';
    return;
  }

  let html = "";
  for (let i = 0; i < filtered.length; i++) {
    const quiz = filtered[i];

    let cardClass = "card h-100 shadow-sm quiz-item";
    if (presetQuizId && quiz.id === presetQuizId) {
      cardClass = cardClass + " highlight-card";
    }

    const badgeClass = getDifficultyBadgeClass(quiz.difficulty);
    const badgeText = getDifficultyLabel(quiz.difficulty);
    const playUrl = "quiz-play.html?source=custom&id=" + encodeURIComponent(quiz.id);

    html +=
      '<div class="col-12 col-md-4">' +
        '<div class="' + cardClass + '">' +
          '<div class="card-body d-flex flex-column justify-content-between gap-3">' +
            '<div>' +
              '<div class="d-flex justify-content-between align-items-start gap-2 mb-2">' +
                '<h3 class="h6 fw-bold mb-0">' + quiz.title + '</h3>' +
                '<span class="' + badgeClass + '">' + badgeText + '</span>' +
              '</div>' +
              '<p class="text-secondary small mb-0">' +
                quiz.category + ' • ' + quiz.questionsCount + ' câu • Bởi: ' + quiz.authorName +
              '</p>' +
            '</div>' +
            '<a href="' + playUrl + '" class="btn btn-tvt btn-sm fw-semibold align-self-start">Làm bài</a>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  customQuizList.innerHTML = html;
}

customSearch.addEventListener("input", renderCustomQuizzes);
customDifficultyFilter.addEventListener("change", renderCustomQuizzes);
customSort.addEventListener("change", renderCustomQuizzes);

loadCategories();
loadCustomQuizzes();