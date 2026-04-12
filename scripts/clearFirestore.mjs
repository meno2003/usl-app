import './loadDotenv.mjs';
import { initializeApp } from 'firebase/app';
import { collection, getDocs, writeBatch } from 'firebase/firestore';
import { getFirestore } from 'firebase/firestore';
import { getFirebaseWebSdkConfig } from '../lib/firebaseEnv.js';

const firebaseConfig = getFirebaseWebSdkConfig();

// Add or remove collection names here depending on what you want wiped.
const COLLECTIONS_TO_CLEAR = ['Users', 'Players', 'Teams', 'Matches'];
const BATCH_LIMIT = 450;

async function clearCollection(db, collectionName) {
  const snapshot = await getDocs(collection(db, collectionName));
  const docs = snapshot.docs;
  let deleted = 0;

  for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
    const chunk = docs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((documentRef) => batch.delete(documentRef.ref));
    await batch.commit();
    deleted += chunk.length;
  }

  return deleted;
}

async function run() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  console.log('Starting Firestore cleanup...');
  let totalDeleted = 0;

  for (const collectionName of COLLECTIONS_TO_CLEAR) {
    const deleted = await clearCollection(db, collectionName);
    totalDeleted += deleted;
    console.log(`Deleted ${deleted} docs from ${collectionName}`);
  }

  // Clear nested degree mirror docs: DegreePlayers/{degreeId}/Players/{playerId}
  const degreeRoot = await getDocs(collection(db, 'DegreePlayers'));
  for (const degreeDoc of degreeRoot.docs) {
    const nested = await getDocs(collection(db, 'DegreePlayers', degreeDoc.id, 'Players'));
    for (let i = 0; i < nested.docs.length; i += BATCH_LIMIT) {
      const chunk = nested.docs.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      totalDeleted += chunk.length;
    }
    console.log(`Deleted nested players under DegreePlayers/${degreeDoc.id}`);
  }

  console.log(`Done. Total documents deleted: ${totalDeleted}`);
  console.log('Firebase project parameters/config were not changed.');
}

run().catch((error) => {
  console.error('Failed to clear Firestore:', error);
  process.exitCode = 1;
});
