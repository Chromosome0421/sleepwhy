import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { firebaseApp } from "./firebase-auth.js";

const firestore = getFirestore(firebaseApp);

function accountDocument(uid) {
  return doc(firestore, "users", uid);
}

function decodeAccount(snapshot) {
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  if (data.uid !== snapshot.id || data.schemaVersion !== 1 || typeof data.payload !== "string") {
    throw new Error("Firestore 中的帳號資料格式不正確，請保留畫面並聯絡管理者。");
  }
  try {
    return JSON.parse(data.payload);
  } catch {
    throw new Error("Firestore 中的帳號資料無法讀取，原有雲端資料尚未修改。");
  }
}

export async function loadFirestoreAccount(uid) {
  return decodeAccount(await getDoc(accountDocument(uid)));
}

export async function saveFirestoreAccount(uid, state) {
  const payload = JSON.stringify(state);
  if (new TextEncoder().encode(payload).length > 900_000) {
    throw new Error("帳號資料已超過 Firestore 單筆資料大小限制，這次變更未同步。");
  }
  await setDoc(accountDocument(uid), { uid, schemaVersion: 1, payload });
}

export function subscribeFirestoreAccount(uid, onState, onError) {
  return onSnapshot(accountDocument(uid), (snapshot) => {
    try {
      const state = decodeAccount(snapshot);
      if (state) onState(state);
    } catch (error) {
      onError(error);
    }
  }, onError);
}

export function firestoreErrorMessage(error) {
  const messages = {
    "permission-denied": "Firestore 安全規則拒絕存取，請確認已部署最新規則。",
    unavailable: "目前無法連線 Firestore，請檢查網路後重試。",
    "failed-precondition": "Firestore 尚未完成初始化，請稍後再試。",
    "unauthenticated": "登入狀態已失效，請重新使用 Google 登入。",
  };
  return messages[error?.code] ?? error?.message ?? "Firestore 同步失敗，請稍後再試。";
}
