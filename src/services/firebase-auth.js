import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDIoRCASNwepJ3NYzetQZppYfJ5lOjhSHI",
  authDomain: "sleepwhy.firebaseapp.com",
  projectId: "sleepwhy",
  storageBucket: "sleepwhy.firebasestorage.app",
  messagingSenderId: "691925897841",
  appId: "1:691925897841:web:5e3988100b41c1eb74c1d0",
  measurementId: "G-1GWQ3KNDS0",
};

export const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export function signOutGoogle() {
  return signOut(auth);
}

export function observeGoogleAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export function firebaseAuthErrorMessage(error) {
  const messages = {
    "auth/popup-closed-by-user": "你已關閉 Google 登入視窗。",
    "auth/popup-blocked": "瀏覽器封鎖了登入視窗，請允許此網站開啟彈出視窗後再試一次。",
    "auth/unauthorized-domain": "這個網站網域尚未加入 Firebase 授權網域。",
    "auth/network-request-failed": "網路連線失敗，請檢查連線後再試一次。",
    "auth/operation-not-allowed": "Firebase 專案尚未啟用 Google 登入。",
  };
  return messages[error?.code] ?? "Google 登入失敗，請稍後再試。";
}
