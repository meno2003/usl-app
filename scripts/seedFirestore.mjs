import { initializeApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

// Uses the same Firebase project as your app (from FirebaseConfig.js). d1ea7 = digit 1, not letter l.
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

const DEGREE_LABELS = {
  1: 'Engineering',
  2: 'Mathematics',
  3: 'Computer Science',
  4: 'Business',
  5: 'Accounting',
  6: 'Human Sciences',
  7: 'Creatives',
  8: 'Law',
};

const FIRST_NAMES = [
  'Alex', 'Sam', 'Jordan', 'Taylor', 'Chris', 'Jamie', 'Morgan', 'Riley',
  'Casey', 'Avery', 'Drew', 'Cameron', 'Parker', 'Reese', 'Hayden', 'Quinn',
];
const LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Garcia',
  'Rodriguez', 'Wilson', 'Martinez', 'Anderson', 'Taylor', 'Thomas', 'Moore', 'Jackson',
];
const POSITIONS = ['Forward', 'Midfielder', 'Defender', 'Goalkeeper'];
const TEAM_SLOTS = ['GK', 'LCB', 'RCB', 'LM', 'RM', 'CF'];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeTeamId(leagueId, n) {
  return `l${leagueId}-t${n}`;
}

async function clearExistingSeedData(db) {
  // Only delete docs that this script creates (id prefix l{league}-t{n})
  const teamsSnap = await getDocs(collection(db, 'Teams'));
  const playersSnap = await getDocs(collection(db, 'Players'));
  const degreePlayersRoot = await getDocs(collection(db, 'DegreePlayers'));

  const batch = writeBatch(db);
  let ops = 0;

  for (const d of teamsSnap.docs) {
    if (String(d.id).startsWith('l') && String(d.id).includes('-t')) {
      batch.delete(d.ref);
      ops++;
    }
  }

  for (const d of playersSnap.docs) {
    const data = d.data();
    if (data?.seed === true) {
      batch.delete(d.ref);
      ops++;
    }
  }

  for (const degreeDoc of degreePlayersRoot.docs) {
    const nestedPlayers = await getDocs(collection(db, 'DegreePlayers', degreeDoc.id, 'Players'));
    for (const p of nestedPlayers.docs) {
      const data = p.data();
      if (data?.seed === true) {
        batch.delete(p.ref);
        ops++;
      }
    }
  }

  if (ops > 0) await batch.commit();
}

async function seed() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  console.log('Clearing previous seed data...');
  await clearExistingSeedData(db);

  console.log('Seeding requested test data...');

  const plan = [
    { leagueId: 3, teamCount: 3 }, // Computer Science: 3 teams
    { leagueId: 1, teamCount: 2 }, // Engineering: 2 teams
  ];

  for (const item of plan) {
    const leagueId = item.leagueId;
    for (let teamNum = 1; teamNum <= item.teamCount; teamNum++) {
      const teamId = makeTeamId(leagueId, teamNum);
      const won = randInt(2, 10);
      const drawn = randInt(0, 5);
      const lost = randInt(0, 10);
      const played = won + drawn + lost;
      const points = won * 3 + drawn;
      const goalDiff = randInt(-10, 20);

      await setDoc(doc(db, 'Teams', teamId), {
        Name: `${DEGREE_LABELS[leagueId]} Team ${teamNum}`,
        leagueId,
        played,
        won,
        drawn,
        lost,
        points,
        goalDiff,
        wins: won,
        draws: drawn,
        losses: lost,
        updatedAt: new Date().toISOString(),
      });

      // Seed 6 players per team (GK, LCB, RCB, LM, RM, CF)
      const playersBatch = writeBatch(db);
      for (let i = 0; i < 6; i++) {
        const first = FIRST_NAMES[randInt(0, FIRST_NAMES.length - 1)];
        const last = LAST_NAMES[randInt(0, LAST_NAMES.length - 1)];
        const position = TEAM_SLOTS[i] || POSITIONS[randInt(0, POSITIONS.length - 1)];
        const rating = randInt(60, 95);
        const goals = position === 'CF' ? randInt(0, 12) : randInt(0, 6);
        const assists = position === 'LM' || position === 'RM' ? randInt(0, 10) : randInt(0, 6);
        const matches = randInt(1, 15);

        const playerRef = doc(collection(db, 'Players'));
        const payload = {
          Name: first,
          Surname: last,
          Country: 'ZA',
          Position: position,
          Degree: DEGREE_LABELS[leagueId],
          degreeId: leagueId,
          Rating: rating,
          Goals: goals,
          Assists: assists,
          Matches: matches,
          teamId: teamId,
          // keep legacy field for older UI paths
          Team: `${DEGREE_LABELS[leagueId]} Team ${teamNum}`,
          seed: true,
          createdAt: new Date().toISOString(),
          totalRatingPoints: 0,
          ratingCount: 0,
          userRatings: {},
        };
        playersBatch.set(playerRef, {
          ...payload,
        });
        playersBatch.set(doc(db, 'DegreePlayers', String(leagueId), 'Players', playerRef.id), {
          ...payload,
          syncedAt: new Date().toISOString(),
        });
      }
      await playersBatch.commit();
    }
  }

  console.log('Done. Seed complete: CS(3 teams/18 players), Engineering(2 teams/12 players).');
}

seed().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

