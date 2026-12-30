import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDCI9Kr52gOzkWorKoTOlz-8dhlsKD-jVE",
  authDomain: "quiz-web-app-4c1ef.firebaseapp.com",
  projectId: "quiz-web-app-4c1ef",
  storageBucket: "quiz-web-app-4c1ef.firebasestorage.app",
  messagingSenderId: "781077826607",
  appId: "1:781077826607:web:3908290c56a8bd139e8ada",
  measurementId: "G-2ZTKYPWNZ7"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);