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

const BATCH_LIMIT = 400;

function sanitizeUser(data = {}) {
  return {
    ...data,
    username: '',
    email: '',
    degreeName: data.degreeName ?? '',
    teamName: data.teamName ?? '',
  };
}

function sanitizePlayer(data = {}) {
  return {
    ...data,
    Name: '',
    Surname: '',
    Country: '',
    Degree: data.Degree ?? '',
    degreeId: data.degreeId ?? null,
    Position: data.Position ?? '',
    Team: data.Team ?? '',
    teamId: data.teamId ?? '',
    Goals: 0,
    Assists: 0,
    Matches: 0,
    Rating: 0,
    userRatings: {},
  };
}

function sanitizeTeam(data = {}) {
  return {
    ...data,
    Name: data.Name ?? '',
    Player1: '',
    Player2: '',
    Player3: '',
    Player4: '',
    Player5: '',
    Player6: '',
    lineup: {
      GK: '',
      LCB: '',
      RCB: '',
      LM: '',
      RM: '',
      CF: '',
    },
    wins: 0,
    losses: 0,
    draws: 0,
    played: 0,
    points: 0,
    goalDiff: 0,
    won: 0,
    lost: 0,
    drawn: 0,
  };
}

function sanitizeMatch(data = {}) {
  return {
    ...data,
    homeTeamName: data.homeTeamName ?? '',
    awayTeamName: data.awayTeamName ?? '',
    homeScore: null,
    awayScore: null,
    goalScorers: [],
    homeStats: { saves: 0, fouls: 0 },
    awayStats: { saves: 0, fouls: 0 },
    status: 'upcoming',
  };
}

async function sanitizeTopLevelCollection(db, name, mapper) {
  const snap = await getDocs(collection(db, name));
  const docs = snap.docs;
  let updated = 0;
  for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
    const chunk = docs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((d) => batch.set(d.ref, mapper(d.data()), { merge: true }));
    await batch.commit();
    updated += chunk.length;
  }
  return updated;
}

async function sanitizeDegreePlayers(db) {
  const degreeRoot = await getDocs(collection(db, 'DegreePlayers'));
  let updated = 0;
  for (const degreeDoc of degreeRoot.docs) {
    const nested = await getDocs(collection(db, 'DegreePlayers', degreeDoc.id, 'Players'));
    const docs = nested.docs;
    for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
      const chunk = docs.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((d) =>
        batch.set(
          doc(db, 'DegreePlayers', degreeDoc.id, 'Players', d.id),
          sanitizePlayer(d.data()),
          { merge: true },
        ),
      );
      await batch.commit();
      updated += chunk.length;
    }
  }
  return updated;
}

async function run() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  console.log('Sanitizing Firestore docs (keeping IDs/fields)...');
  const users = await sanitizeTopLevelCollection(db, 'Users', sanitizeUser);
  const players = await sanitizeTopLevelCollection(db, 'Players', sanitizePlayer);
  const teams = await sanitizeTopLevelCollection(db, 'Teams', sanitizeTeam);
  const matches = await sanitizeTopLevelCollection(db, 'Matches', sanitizeMatch);
  const degreePlayers = await sanitizeDegreePlayers(db);

  console.log(`Users sanitized: ${users}`);
  console.log(`Players sanitized: ${players}`);
  console.log(`Teams sanitized: ${teams}`);
  console.log(`Matches sanitized: ${matches}`);
  console.log(`DegreePlayers sanitized: ${degreePlayers}`);
  console.log('Done. Data values cleared; doc structure preserved.');
}

run().catch((error) => {
  console.error('Failed to sanitize Firestore:', error);
  process.exitCode = 1;
});

