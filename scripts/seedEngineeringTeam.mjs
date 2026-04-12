/**
 * Seeds one Engineering league team (slot 7) with 6 roster players:
 * details + City-style emails, zero match stats (demo / filler).
 *
 * Run: node scripts/seedEngineeringTeam.mjs
 * Re-run safe: merges same document IDs.
 */

import { initializeApp } from 'firebase/app';
import { doc, getFirestore, setDoc } from 'firebase/firestore';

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

const DEGREE_ID = 1;
const DEGREE_NAME = 'Engineering';
const TEAM_SLOT = 7;
const TEAM_ID = `l${DEGREE_ID}-t${TEAM_SLOT}`;
const TEAM_DISPLAY_NAME = `${DEGREE_NAME} Team ${TEAM_SLOT}`;

const ROSTER = [
  {
    id: 'seed_eng_joe_frazer',
    Name: 'Joe',
    Surname: 'Frazer',
    UniversityEmail: 'joefrazer@city.ac.uk',
    Position: 'GK',
  },
  {
    id: 'seed_eng_sarah_chen',
    Name: 'Sarah',
    Surname: 'Chen',
    UniversityEmail: 'sarahchen@city.ac.uk',
    Position: 'LCB',
  },
  {
    id: 'seed_eng_marcus_webb',
    Name: 'Marcus',
    Surname: 'Webb',
    UniversityEmail: 'marcuswebb@city.ac.uk',
    Position: 'RCB',
  },
  {
    id: 'seed_eng_priya_patel',
    Name: 'Priya',
    Surname: 'Patel',
    UniversityEmail: 'priyapatel@city.ac.uk',
    Position: 'LM',
  },
  {
    id: 'seed_eng_oliver_grant',
    Name: 'Oliver',
    Surname: 'Grant',
    UniversityEmail: 'olivergrant@city.ac.uk',
    Position: 'RM',
  },
  {
    id: 'seed_eng_emma_hughes',
    Name: 'Emma',
    Surname: 'Hughes',
    UniversityEmail: 'emmahughes@city.ac.uk',
    Position: 'CF',
  },
];

function playerPayload(row) {
  return {
    Name: row.Name,
    Surname: row.Surname,
    displayName: `${row.Name} ${row.Surname}`,
    Country: 'United Kingdom',
    Position: row.Position,
    Degree: DEGREE_NAME,
    degreeId: DEGREE_ID,
    teamId: TEAM_ID,
    Team: TEAM_DISPLAY_NAME,
    UniversityEmail: row.UniversityEmail,
    Rating: 0,
    Goals: 0,
    Assists: 0,
    Matches: 0,
    YellowCards: 0,
    RedCards: 0,
    totalRatingPoints: 0,
    ratingCount: 0,
    userRatings: {},
    matchRatings: {},
    seedEngineeringDemo: true,
    createdAt: new Date().toISOString(),
  };
}

async function main() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  await setDoc(
    doc(db, 'Teams', TEAM_ID),
    {
      Name: TEAM_DISPLAY_NAME,
      teamId: TEAM_ID,
      leagueId: DEGREE_ID,
      teamNumber: TEAM_SLOT,
      wins: 0,
      losses: 0,
      draws: 0,
      played: 0,
      points: 0,
      goalDiff: 0,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );

  for (const row of ROSTER) {
    const payload = playerPayload(row);
    await setDoc(doc(db, 'Players', row.id), payload, { merge: true });
    await setDoc(
      doc(db, 'DegreePlayers', String(DEGREE_ID), 'Players', row.id),
      {
        ...payload,
        syncedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    console.log(`OK ${row.Name} ${row.Surname} <${row.UniversityEmail}>`);
  }

  console.log(`\nDone. Team ${TEAM_ID} (${TEAM_DISPLAY_NAME}) has ${ROSTER.length} players (stats zeroed).`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
