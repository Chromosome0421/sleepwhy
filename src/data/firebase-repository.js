import { createMockRepository } from "./mock-repository.js";
import {
  loadFirestoreAccount,
  saveFirestoreAccount,
  subscribeFirestoreAccount,
} from "../services/firestore.js";

export function createFirebaseRepository(storage) {
  return createMockRepository(storage, {
    loadAccount: loadFirestoreAccount,
    saveAccount: saveFirestoreAccount,
    subscribeAccount: subscribeFirestoreAccount,
  });
}
