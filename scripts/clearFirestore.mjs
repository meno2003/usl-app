import { initializeApp } from 'firebase/app';
import { collection, getDocs, writeBatch } from 'firebase/firestore';
import { getFirestore } from 'firebase/firestore';

// Same Firebase project as app configuration. d1ea7 = digit 1, not letter l.
const PROJECT_REF = 'university-super-league-d1ea7';
const firebaseConfig = {
  apiKey: 'AIzaSyAD2NU9wPbTX2fAFCVrjmkRgLrD5MOMsZY',
  authDomain: `${PROJECT_REF}.firebaseapp.com`,
  projectId: PROJECT_REF,
  storageBucket: `${PROJECT_REF}.firebasestorage.app`,
  messagingSenderId: '942965626311',
  appId: '1:942965626311:web:224826c0d6e81e0f66f5e2',
  measurementId: 'G-JXJ2WH1VH4',
};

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
