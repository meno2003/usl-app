/**
 * Deletes only seeded / demo Firestore data (does not wipe Users or non-seed docs).
 *
 * Teams:  IDs like l{league}-t{n} (e.g. l3-t1) from seedFirestore / CS demo
 * Players: seed === true OR seedCs === true OR id starts with seed-cs-
 * Matches: seed === true OR seedCs === true
 * DegreePlayers/{degreeId}/Players: same rules as Players
 *
 * Run: node scripts/deleteSeedFirestore.mjs
 */
import { initializeApp } from 'firebase/app';
import { collection, doc, getDocs, getFirestore, writeBatch } from 'firebase/firestore';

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

const BATCH_LIMIT = 450;

function isSeedTeamId(id) {
  const s = String(id);
  return s.startsWith('l') && s.includes('-t');
}

function isSeedPlayerDoc(id, data = {}) {
  if (data?.seed === true || data?.seedCs === true) return true;
  if (String(id).startsWith('seed-cs-')) return true;
  return false;
}

function isSeedMatchDoc(data = {}) {
  return data?.seed === true || data?.seedCs === true;
}

async function commitDeletes(db, refs) {
  let deleted = 0;
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const chunk = refs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((r) => batch.delete(r));
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

async function deleteSeedMatches(db) {
  const snap = await getDocs(collection(db, 'Matches'));
  const refs = snap.docs.filter((d) => isSeedMatchDoc(d.data())).map((d) => d.ref);
  return commitDeletes(db, refs);
}

async function deleteSeedPlayersTopLevel(db) {
  const snap = await getDocs(collection(db, 'Players'));
  const refs = snap.docs.filter((d) => isSeedPlayerDoc(d.id, d.data())).map((d) => d.ref);
  return commitDeletes(db, refs);
}

async function deleteSeedDegreePlayersNested(db) {
  const root = await getDocs(collection(db, 'DegreePlayers'));
  let deleted = 0;
  for (const degreeDoc of root.docs) {
    const nested = await getDocs(collection(db, 'DegreePlayers', degreeDoc.id, 'Players'));
    const refs = nested.docs.filter((d) => isSeedPlayerDoc(d.id, d.data())).map((d) => d.ref);
    deleted += await commitDeletes(db, refs);
  }
  return deleted;
}

async function deleteSeedTeams(db) {
  const snap = await getDocs(collection(db, 'Teams'));
  const refs = snap.docs.filter((d) => isSeedTeamId(d.id)).map((d) => d.ref);
  return commitDeletes(db, refs);
}

async function run() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  console.log('Deleting seed-only documents (Matches → Players → DegreePlayers → Teams)...');

  const m = await deleteSeedMatches(db);
  console.log(`Matches (seed): ${m}`);

  const p = await deleteSeedPlayersTopLevel(db);
  console.log(`Players (seed): ${p}`);

  const dp = await deleteSeedDegreePlayersNested(db);
  console.log(`DegreePlayers/*/Players (seed): ${dp}`);

  const t = await deleteSeedTeams(db);
  console.log(`Teams (seed id pattern l*-t*): ${t}`);

  console.log('Done. Users and non-seed documents were not deleted.');
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
