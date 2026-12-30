import { db } from "./firebase-config.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { fetchCategories } from "./quiz-api.js";

// ============================================================
// PHẦN 1: LẤY CÁC THẺ HTML & XỬ LÝ CHUYỂN TAB (NHIỆM VỤ 1)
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
const demoNotice = document.getElementById("demo-notice");

let allCustomQuizzes = [];
let hasScrolledToPreset = false;

// Dữ liệu mẫu CHỈ dùng tạm khi db === null (chưa nối Firebase thật)
const DEMO_QUIZZES = [
  {
    id: "demo-1",
    title: "Kiến thức HTML & CSS cơ bản",
    category: "Lập trình Web",
    difficulty: "easy",
    authorName: "Dữ liệu mẫu",
    questionsCount: 5,
    createdAtMs: 1735500000000
  },
  {
    id: "demo-2",
    title: "JavaScript cho người mới",
    category: "Lập trình Web",
    difficulty: "medium",
    authorName: "Dữ liệu mẫu",
    questionsCount: 10,
    createdAtMs: 1735600000000
  },
  {
    id: "demo-3",
    title: "Cơ sở dữ liệu & SQL",
    category: "Công nghệ thông tin",
    difficulty: "hard",
    authorName: "Dữ liệu mẫu",
    questionsCount: 8,
    createdAtMs: 1735400000000
  }
];

function switchTab(source) {
  if (source === "custom") {
    tabCustom.classList.add("active");
    tabApi.classList.remove("active");
    panelCustom.classList.remove("hidden");
    panelApi.classList.add("hidden");
  } else {
    tabApi.classList.add("active");
    tabCustom.classList.remove("active");
    panelApi.classList.remove("hidden");
    panelCustom.classList.add("hidden");
  }
}

tabApi.addEventListener("click", () => switchTab("api"));
tabCustom.addEventListener("click", () => switchTab("custom"));

// ============================================================
// PHẦN 2: ĐỌC THAM SỐ TỪ URL (NHIỆM VỤ 2)
// Ví dụ: ?category=18 hoặc ?source=custom&id=demo-1
// ============================================================
const params = new URLSearchParams(window.location.search);
const presetCategory = params.get("category");
const presetSource = params.get("source");
const presetQuizId = params.get("id");

// Nếu URL có ?source=custom (hoặc ?id=...) thì tự chuyển sang Tab 2 ngay
if (presetSource === "custom") {
  switchTab("custom");
} else {
  switchTab("api");
}

// ============================================================
// PHẦN 3: TẢI DỮ LIỆU ĐỘNG BẰNG async/await + try/catch (NHIỆM VỤ 3)
// ============================================================

// 3.1. Gọi fetchCategories() đổ vào <select id="category-select">
async function loadCategories() {
  categoryStatus.className = "inline-status";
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

    // QUAN TRỌNG: Chỉ gán giá trị ?category=... SAU KHI đổ xong danh sách <option>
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
    categoryStatus.className = "inline-status error";
    categoryStatus.innerHTML =
      'Không tải được chủ đề từ API. <button type="button" id="btn-retry-cat" class="btn btn-outline btn-sm">Thử lại</button>';
    document.getElementById("btn-retry-cat").addEventListener("click", loadCategories);
  }
}

// Nút "Bắt đầu thi" ở Tab 1 -> chuyển sang quiz-play.html kèm lựa chọn trên URL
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

// Hàm phụ đổi độ khó sang tiếng Việt
function getDifficultyLabel(level) {
  if (level === "easy") return "Dễ";
  if (level === "hard") return "Khó";
  return "Trung bình";
}

// 3.2. Gọi getDocs(collection(db, "customQuizzes")) lấy bộ đề tự tạo
async function loadCustomQuizzes() {
  // Nếu chưa có Firebase thật (db === null), tạm dùng DEMO_QUIZZES để test giao diện & lọc
  if (!db) {
    demoNotice.classList.remove("hidden");
    allCustomQuizzes = DEMO_QUIZZES;
    renderCustomQuizzes();
    return;
  }

  demoNotice.classList.add("hidden");
  customQuizList.innerHTML = '<div class="state-box"><p>Đang tải danh sách bộ đề...</p></div>';

  try {
    const snapshot = await getDocs(collection(db, "customQuizzes"));
    allCustomQuizzes = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();

      // Đổi ngày tạo sang số mili-giây để sắp xếp mới nhất / cũ nhất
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
      <div class="state-box error">
        <p>Không tải được danh sách bộ đề từ Firebase.</p>
        <button type="button" id="btn-retry-custom" class="btn btn-outline btn-sm">Thử lại</button>
      </div>
    `;
    document.getElementById("btn-retry-custom").addEventListener("click", loadCustomQuizzes);
  }
}

// Lọc theo từ khóa, độ khó, sắp xếp rồi vẽ thẻ bộ đề ra màn hình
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

  // Sắp xếp
  if (sortType === "oldest") {
    filtered.sort((a, b) => a.createdAtMs - b.createdAtMs);
  } else if (sortType === "title") {
    filtered.sort((a, b) => a.title.localeCompare(b.title, "vi"));
  } else {
    filtered.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  customQuizList.innerHTML = "";

  if (filtered.length === 0) {
    const emptyBox = document.createElement("div");
    emptyBox.className = "state-box";
    const p = document.createElement("p");
    p.textContent = "Không tìm thấy bộ đề phù hợp.";
    emptyBox.appendChild(p);
    customQuizList.appendChild(emptyBox);
    return;
  }

  let matchedCard = null;

  for (let i = 0; i < filtered.length; i++) {
    const quiz = filtered[i];

    const card = document.createElement("div");
    card.className = "card quiz-item";

    // Nếu trùng với ?id=... trên URL -> tô viền xanh nổi bật
    if (presetQuizId && quiz.id === presetQuizId) {
      card.classList.add("highlight-card");
      matchedCard = card;
    }

    const topWrap = document.createElement("div");

    const topRow = document.createElement("div");
    topRow.className = "quiz-item-top";

    const titleEl = document.createElement("h3");
    titleEl.textContent = quiz.title;

    const badge = document.createElement("span");
    badge.className = `badge badge-${quiz.difficulty}`;
    badge.textContent = getDifficultyLabel(quiz.difficulty);

    topRow.appendChild(titleEl);
    topRow.appendChild(badge);

    const metaEl = document.createElement("p");
    metaEl.className = "quiz-meta";
    metaEl.textContent = `${quiz.category} • ${quiz.questionsCount} câu • Bởi: ${quiz.authorName}`;

    topWrap.appendChild(topRow);
    topWrap.appendChild(metaEl);

    const playLink = document.createElement("a");
    playLink.href = `quiz-play.html?source=custom&id=${encodeURIComponent(quiz.id)}`;
    playLink.className = "btn btn-primary btn-sm";
    playLink.textContent = "Làm bài";

    card.appendChild(topWrap);
    card.appendChild(playLink);
    customQuizList.appendChild(card);
  }

  // Tự cuộn tới thẻ được chọn sẵn từ URL (chỉ cuộn 1 lần đầu khi mới mở trang)
  if (matchedCard && !hasScrolledToPreset) {
    hasScrolledToPreset = true;
    matchedCard.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// Gắn sự kiện lọc & sắp xếp ngay khi người dùng gõ hoặc chọn
customSearch.addEventListener("input", renderCustomQuizzes);
customDifficultyFilter.addEventListener("change", renderCustomQuizzes);
customSort.addEventListener("change", renderCustomQuizzes);

// Chạy 2 hàm tải dữ liệu khi vừa mở trang
loadCategories();
loadCustomQuizzes();