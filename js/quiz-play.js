import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, addDoc, collection } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { decodeHTML, shuffleArray } from "./quiz-api.js";
import { FALLBACK_QUESTIONS } from "./fallback-questions.js";

const params = new URLSearchParams(window.location.search);
let source = "api";
if (params.get("source") === "custom") {
  source = "custom";
}
const categoryParam = params.get("category") || "9";
const categoryNameParam = params.get("categoryName") || "";
const rawAmount = Number(params.get("amount")) || 10;
const amountParam = Math.min(Math.max(rawAmount, 1), 20);
const difficultyParam = params.get("difficulty") || "medium";
const quizIdParam = params.get("id");

const playLoading = document.getElementById("play-loading");
const playError = document.getElementById("play-error");
const playErrorText = document.getElementById("play-error-text");
const playContent = document.getElementById("play-content");
const fallbackNotice = document.getElementById("fallback-notice");

const quizCategoryBadge = document.getElementById("quiz-category-badge");
const quizTitleText = document.getElementById("quiz-title-text");
const questionCounter = document.getElementById("question-counter");
const timerPill = document.getElementById("timer-pill");
const timerDisplay = document.getElementById("timer-display");
const progressBarFill = document.getElementById("progress-bar-fill");

const questionText = document.getElementById("question-text");
const optionsList = document.getElementById("options-list");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");

const questionGrid = document.getElementById("question-grid");
const btnSubmit = document.getElementById("btn-submit");
const sidebarTotalQuestions = document.getElementById("sidebar-total-questions");
const sidebarAnsweredCount = document.getElementById("sidebar-answered-count");
const sidebarTotalTime = document.getElementById("sidebar-total-time");
const sidebarSourceText = document.getElementById("sidebar-source-text");

let currentUser = null;
let questions = [];
let userAnswers = []; // -1 nghĩa là chưa trả lời câu đó
let currentIndex = 0;
let totalTime = 0;
let timeLeft = 0;
let timerId = null;
let isSubmitted = false;

let quizIdValue = null;
if (source === "custom") {
  quizIdValue = quizIdParam;
}
let quizMeta = {
  source: source,
  quizId: quizIdValue,
  quizTitle: "Bộ câu hỏi tổng hợp",
  category: categoryNameParam || "Kiến thức chung",
  difficulty: difficultyParam
};

// Theo dõi trạng thái đăng nhập
onAuthStateChanged(auth, (user) => {
  currentUser = user;
});
// Đổi giây
function formatTimeMMSS(seconds) {
  let safeSec = seconds;
  if (safeSec < 0) {
    safeSec = 0; 
  }
  const mins = Math.floor(safeSec / 60); 
  const secs = safeSec % 60;          
  let mm;
  if (mins < 10) {
    mm = "0" + mins;
  } else {
    mm = String(mins);
  }
  let ss;
  if (secs < 10) {
    ss = "0" + secs;
  }
  else {
    ss = String(secs);
  }
  return mm + ":" + ss;
}

function formatTotalTimeLabel(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) {
    return mins + " phút";
  } else {
    return mins + " phút " + secs + " giây";
  }
}
// Báo lỗi
function showError(message) {
  playLoading.classList.add("d-none");
  playContent.classList.add("d-none");
  playErrorText.textContent = message;
  playError.classList.remove("d-none");
}

function countAnswered() {
  let count = 0;
  for (let i = 0; i < userAnswers.length; i++) {
    if (userAnswers[i] !== -1) count++;
  }
  return count;
}

function getFallbackList(limit) {
  if (!Array.isArray(FALLBACK_QUESTIONS) || FALLBACK_QUESTIONS.length === 0) {
    return [];
  }
  const copyList = [];
  for (let i = 0; i < FALLBACK_QUESTIONS.length; i++) {
    copyList.push(FALLBACK_QUESTIONS[i]);
  }
  const shuffled = shuffleArray(copyList);
  let count = limit;
  if (shuffled.length < limit) {
    count = shuffled.length;
  }
  const result = [];
  for (let i = 0; i < count; i++) {
    const q = shuffled[i];
    const optionsCopy = [];
    for (let j = 0; j < q.options.length; j++) {
      optionsCopy.push(q.options[j]);
    }
    let correctIdx = Number(q.correctIndex);
    if (!correctIdx) {
      correctIdx = 0;
    }
    let expl = q.explanation;
    if (!expl) {
      expl = "";
    }
    result.push({
      question: q.question,
      options: optionsCopy,
      correctIndex: correctIdx,
      explanation: expl
    });
  }
  return result;
}

async function loadFromApi() {
  const url = `https://opentdb.com/api.php?amount=${amountParam}&category=${encodeURIComponent(categoryParam)}&difficulty=${encodeURIComponent(difficultyParam)}&type=multiple`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error("Lỗi HTTP " + res.status);
    }
    const data = await res.json();
    if (data.response_code !== 0 || !Array.isArray(data.results) || data.results.length === 0) {
      throw new Error("API trả response_code = " + data.response_code);
    }
    // Chuẩn hóa dữ liệu API về chung 1 khuôn mẫu với Firestore
    const normalized = [];
    for (let i = 0; i < data.results.length; i++) {
      const item = data.results[i];
      const correctText = decodeHTML(item.correct_answer);
      const allOptions = [correctText];
      for (let j = 0; j < item.incorrect_answers.length; j++) {
        allOptions.push(decodeHTML(item.incorrect_answers[j]));
      }
      const shuffledOptions = shuffleArray(allOptions);
      // Tìm lại vị trí đáp án đúng sau khi đã xáo trộn A, B, C, D
      let correctIndex = 0;
      for (let k = 0; k < shuffledOptions.length; k++) {
        if (shuffledOptions[k] === correctText) {
          correctIndex = k;
          break;
        }
      }
      normalized.push({
        question: decodeHTML(item.question),
        options: shuffledOptions,
        correctIndex: correctIndex,
        explanation: ""
      });
    }
    const apiCategoryName = decodeHTML(data.results[0].category);
    quizMeta.category = categoryNameParam || apiCategoryName;
    quizMeta.quizTitle = quizMeta.category;
    questions = normalized;
  } catch (error) {
    console.log("Chuyển sang câu hỏi dự phòng vì:", error.message);
    questions = getFallbackList(amountParam);
    quizMeta.category = categoryNameParam || "Kiến thức dự phòng";
    quizMeta.quizTitle = quizMeta.category;
    fallbackNotice.classList.remove("d-none");
  }
}

async function loadFromFirestore() {
  if (!quizIdParam) {
    showError("Thiếu mã bộ đề trên đường dẫn URL.");
    return false;
  }
  try {
    const snap = await getDoc(doc(db, "customQuizzes", quizIdParam));
    if (!snap.exists()) {
      showError("Không tìm thấy bộ đề này (có thể đã bị xóa).");
      return false;
    }
    const data = snap.data();
    if (!Array.isArray(data.questions) || data.questions.length === 0) {
      showError("Bộ đề này hiện chưa có câu hỏi nào.");
      return false;
    }
    let opts;
    if (Array.isArray(q.options)) {
      opts = q.options; 
    } else {
      opts = []; }
    const list = [];
    for (let i = 0; i < data.questions.length; i++) {
      const q = data.questions[i];
      list.push({
        question: q.question || "",
        options: opts,
        correctIndex: Number(q.correctIndex) || 0,
        explanation: q.explanation || ""
      });
    }
    quizMeta.quizTitle = data.title || "Bộ đề tự tạo";
    quizMeta.category = data.category || "Tổng hợp";
    quizMeta.difficulty = data.difficulty || "medium";
    questions = list;
    return true;
  } catch (error) {
    console.log("Lỗi tải bộ đề Firestore:", error.message);
    showError("Lỗi kết nối khi tải bộ đề từ Firestore.");
    return false;
  }
}

function renderQuestionGrid() {
  questionGrid.innerHTML = "";
  for (let i = 0; i < questions.length; i++) {
    const btn = document.createElement("button"); 
    btn.type = "button";
    btn.textContent = i + 1;                     
    if (i === currentIndex) {
      btn.className = "grid-num-btn current";    
    } else if (userAnswers[i] !== -1) {
      btn.className = "grid-num-btn answered";    
    } else {
      btn.className = "grid-num-btn";          
    }
    btn.onclick = function () {
      currentIndex = i;
      renderQuestion();
    };
    questionGrid.appendChild(btn);
  }
  sidebarAnsweredCount.textContent = countAnswered();
}

function renderQuestion() {
  const q = questions[currentIndex];
  const total = questions.length;
  questionCounter.textContent = "Câu " + (currentIndex + 1) + " / " + total;
  const percent = ((currentIndex + 1) / total) * 100;
  progressBarFill.style.width = percent + "%";
  questionText.textContent = q.question;
  optionsList.innerHTML = "";
  const letters = ["A", "B", "C", "D"];

  for (let i = 0; i < q.options.length; i++) {
    const optBtn = document.createElement("button");
    optBtn.type = "button";
    if (userAnswers[currentIndex] === i) {
      optBtn.className = "option-btn selected";
    } else {
      optBtn.className = "option-btn";
    }
    const letterSpan = document.createElement("span");
    letterSpan.className = "option-letter";
    letterSpan.textContent = letters[i];
    const textSpan = document.createElement("span");
    textSpan.textContent = q.options[i];
    optBtn.appendChild(letterSpan);
    optBtn.appendChild(textSpan);
    optBtn.onclick = function () {
      if (isSubmitted) {
        return;
      }
      userAnswers[currentIndex] = i;
      renderQuestion();
    };
    optionsList.appendChild(optBtn);
  }
  if (currentIndex === 0) {
    btnPrev.disabled = true;
  } else {
    btnPrev.disabled = false;
  }
  if (currentIndex === total - 1) {
    btnNext.textContent = "Nộp bài";
    btnNext.classList.remove("btn-primary"); 
    btnNext.classList.add("btn-success");    
  } else {
    btnNext.textContent = "Câu tiếp";
    btnNext.classList.remove("btn-success"); 
    btnNext.classList.add("btn-primary");   
  }
  renderQuestionGrid();
}

function startTimer() {
  timerDisplay.textContent = formatTimeMMSS(timeLeft);
  function countDown() {
    timeLeft = timeLeft - 1;                             
    timerDisplay.textContent = formatTimeMMSS(timeLeft); 
    if (timeLeft <= 30) {
      timerPill.classList.add("warning");
    }
    if (timeLeft <= 0) {
      clearInterval(timerId);
      submitQuiz(true);
    }
  }
  timerId = setInterval(countDown, 1000);
}

let displayName = "Khách";
if (user) {
  if (user.displayName) {
    displayName = user.displayName;
  } else if (user.email) {
    displayName = user.email;
  } else {
    displayName = "Thành viên";
  }
}

function handleManualSubmit() {
  if (isSubmitted) return;
  const unanswered = questions.length - countAnswered();
  let message = "";
  if (unanswered > 0) {
    message = "Bạn còn " + unanswered + " câu chưa trả lời. Bạn vẫn muốn nộp bài chứ?";
  } else {
    message = "Bạn đã trả lời hết các câu hỏi. Xác nhận nộp bài?";
  }
  if (confirm(message)) {
    submitQuiz(false);
  }
}

async function submitQuiz(isAutoSubmit) {
  // BƯỚC 1: Khóa bài, tắt đồng hồ và khóa các nút bấm
  if (isSubmitted) {
    return;
  }
  isSubmitted = true;
  clearInterval(timerId);
  btnSubmit.disabled = true;
  btnNext.disabled = true;
  btnPrev.disabled = true;
  if (isAutoSubmit) {
    btnSubmit.textContent = "Hết giờ! Đang chấm...";
  } else {
    btnSubmit.textContent = "Đang lưu kết quả...";
  }
  // BƯỚC 2: Chấm điểm và gom chi tiết từng câu đã làm
  let score = 0;
  const answersDetail = [];
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const selectedIndex = userAnswers[i];
    if (selectedIndex === q.correctIndex) {
      score = score + 1;
    }
    answersDetail.push({
      question: q.question,
      options: q.options,
      selectedIndex: selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation || ""
    });
  }
  // BƯỚC 3: Tính thời gian làm bài và lấy tên người chơi
  let remaining = timeLeft;
  if (remaining < 0) {
    remaining = 0;
  }
  let timeSpent = totalTime - remaining;
  if (timeSpent < 0) {
    timeSpent = 0;
  }
  let activeUser = auth.currentUser;
  if (!activeUser) {
    activeUser = currentUser;
  }
  let userId = null;
  let displayName = "Khách";
  if (activeUser) {
    userId = activeUser.uid;
    if (activeUser.displayName) {
      displayName = activeUser.displayName;
    } else if (activeUser.email) {
      displayName = activeUser.email;
    } else {
      displayName = "Thành viên";
    }
  }
  // Gom tất cả thông tin kết quả vào 1 biến chung
  const resultBase = {
    userId: userId,
    displayName: displayName,
    source: quizMeta.source,
    quizId: quizMeta.quizId,
    quizTitle: quizMeta.quizTitle,
    category: quizMeta.category,
    difficulty: quizMeta.difficulty,
    score: score,
    totalQuestions: questions.length,
    timeSpent: timeSpent,
    answers: answersDetail
  };
  resultBase.createdAt = new Date().toISOString();
  try {
    localStorage.setItem("latestQuizResult", JSON.stringify(resultBase));
  } catch (err) {
    console.log("Không lưu được localStorage:", err.message);
  }
  if (activeUser) {
    try {
      resultBase.createdAt = new Date();
      const docRef = await addDoc(collection(db, "quizResults"), resultBase);
      window.location.href = "quiz-result.html?attemptId=" + encodeURIComponent(docRef.id);
      return;
    } catch (error) {
      console.log("Lỗi lưu quizResults lên Firestore:", error.message);
      alert("Không lưu được lên máy chủ, nhưng bạn vẫn xem được kết quả tạm thời.");
    }
  }
  window.location.href = "quiz-result.html";
}
// Gắn sự kiện nút bấm
btnPrev.addEventListener("click", () => {
  if (currentIndex > 0) {
    currentIndex--;
    renderQuestion();
  }
});

btnNext.addEventListener("click", () => {
  if (currentIndex < questions.length - 1) {
    currentIndex++;
    renderQuestion();
  } else {
    handleManualSubmit();
  }
});

btnSubmit.addEventListener("click", handleManualSubmit);

async function initQuiz() {
  if (source === "custom") {
    const ok = await loadFromFirestore();
    if (!ok) return;
  } else {
    await loadFromApi();
  }
  if (questions.length === 0) {
    showError("Không có câu hỏi nào để bắt đầu bài làm.");
    return;
  }
  userAnswers = [];
  for (let i = 0; i < questions.length; i++) {
    userAnswers.push(-1);
  }
  totalTime = questions.length * 30;
  timeLeft = totalTime;
  quizCategoryBadge.textContent = quizMeta.category;
  quizTitleText.textContent = quizMeta.quizTitle;
  sidebarTotalQuestions.textContent = String(questions.length);
  sidebarTotalTime.textContent = formatTotalTimeLabel(totalTime);
  sidebarSourceText.textContent =
    quizMeta.source === "custom" ? "Bộ đề tự tạo" : "Trắc nghiệm API";
  playLoading.classList.add("d-none");
  playContent.classList.remove("d-none");
  renderQuestion();
  startTimer();
}

initQuiz();