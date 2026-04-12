import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Modal,
  TextInput,
  Alert,
  FlatList,
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Switch,
  Dimensions,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { useState, useEffect, useMemo } from 'react'
import { auth, db, signupHelperAuth } from '../../../FirebaseConfig'
import { createUserWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth'
import { collection, addDoc, setDoc, onSnapshot, doc, updateDoc, deleteDoc, getDoc, getDocs, increment, query, where, writeBatch, serverTimestamp } from 'firebase/firestore'
import { useRouter } from 'expo-router'
import { DEGREES, degreeName } from '../../../lib/degrees'
import { formatPlayerListName, playerInitialsFromRow } from '../../../lib/playerDisplayName'
import { parseGoalLines, matchDateToMs } from '../../../lib/matches'
import { isFinishedMatchStatus, isMatchFeatured } from '../../../lib/matchStatus'
import { deleteDegreePlayerMirror, resolveDegreeId, upsertDegreePlayer } from '../../../lib/degreePlayers'
import { uploadPlayerProfilePhoto } from '../../../lib/playerPhotoUpload'
import { ensureParticipantLeagueRecords } from '../../../lib/ensureParticipantLeagueRecords'
import { LegalConsentCheckbox } from '../../../components/LegalConsentCheckbox'
import { LEGAL_DOCS_VERSION } from '../../../lib/legalDocsVersion'
import {
  PLAYER_POSITION_OPTIONS,
  isValidPlayerPosition,
  normalizePositionToBucket,
} from '../../../lib/playerPositions'

/**
 * Admin surface for the league operator: CRUD on Firestore `Players`, `Teams`, and `Matches`,
 * optional in-app participant registration, and profile photo uploads. Helpers below this block
 * understand canonical team ids (`l{1-8}-t{1-8}`), convert goal metadata to/from text fields,
 * and adjust cached W/D/L standing deltas when match results are written or revised.
 */

const TEAM_SLOTS = [
  { key: 'Player1', label: 'GK' },
  { key: 'Player2', label: 'LCB' },
  { key: 'Player3', label: 'RCB' },
  { key: 'Player4', label: 'LM' },
  { key: 'Player5', label: 'RM' },
  { key: 'Player6', label: 'CF' },
];

/** Same pattern as participant signup: document id `l{degree}-t{slot}`. */
const SIGNUP_TEAM_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8];

/** Returns `{ leagueId, teamNumber }` when `teamId` matches signup format `l3-t2`; otherwise null. */
function parseCanonicalTeamId(teamId) {
  const m = String(teamId || '').match(/^l([1-8])-t([1-8])$/);
  if (!m) return null;
  return { leagueId: Number(m[1]), teamNumber: Number(m[2]) };
}

/** Serialises structured goal rows (from `parseGoalLines`) into the multiline textarea format used in forms. */
function goalScorersArrayToText(arr, side) {
  if (!Array.isArray(arr)) return '';
  return arr
    .filter((g) => g && g.side === side)
    .map((g) => {
      const name = String(g.playerName || '').trim();
      const min = g.minute != null && g.minute !== '' ? String(g.minute) : '';
      return min ? `${name} (${min})` : name;
    })
    .filter(Boolean)
    .join('\n');
}

/** One finished game’s contribution toward standings: played count, W/L/D, and goal difference for a single side. */
function sideStatsFromResult(isHome, hs, as) {
  const h = Number(hs);
  const a = Number(as);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return null;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let goalDiff;
  if (isHome) {
    goalDiff = h - a;
    if (h > a) wins = 1;
    else if (h < a) losses = 1;
    else draws = 1;
  } else {
    goalDiff = a - h;
    if (a > h) wins = 1;
    else if (a < h) losses = 1;
    else draws = 1;
  }
  return { played: 1, wins, losses, draws, goalDiff };
}

/** Adds or subtracts (`sign` ±1) a team’s incremental stats into the in-memory standings map. */
function addStatsToNet(net, teamId, stats, sign) {
  if (!teamId || !stats) return;
  const id = String(teamId);
  const cur = net.get(id) || { played: 0, wins: 0, losses: 0, draws: 0, goalDiff: 0 };
  cur.played += sign * stats.played;
  cur.wins += sign * stats.wins;
  cur.losses += sign * stats.losses;
  cur.draws += sign * stats.draws;
  cur.goalDiff += sign * stats.goalDiff;
  net.set(id, cur);
}

/** Applies both clubs’ deltas for one result line (home and away perspectives). */
function accumulateFinishedMatchNet(net, homeTeamId, awayTeamId, homeScore, awayScore, sign) {
  const sh = sideStatsFromResult(true, homeScore, awayScore);
  const sa = sideStatsFromResult(false, homeScore, awayScore);
  if (!sh || !sa) return;
  addStatsToNet(net, homeTeamId, sh, sign);
  addStatsToNet(net, awayTeamId, sa, sign);
}

/** Fixed height so inner column + flex list never clip the filter chips when the list is long. */
const MANAGE_MATCHES_MODAL_HEIGHT = Math.round(
  Math.min(Dimensions.get('window').height * 0.88, 720),
);

/** True when the match should affect standings: final-ish status and numeric scores present. */
function matchWasFinishedWithScores(m) {
  const st = m?.status || '';
  const finishedLike = st === 'finished' || st === 'featured' || st === 'live';
  if (!finishedLike) return false;
  const hs = Number(m?.homeScore);
  const as = Number(m?.awayScore);
  return Number.isFinite(hs) && Number.isFinite(as);
}

/** Root component: tab-less scroll UI plus many modals (each gated so only one blocks interaction at a time). */
const AdminDashboard = () => {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('overview');
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [showManagePlayersModal, setShowManagePlayersModal] = useState(false);
  const [showManageTeamsModal, setShowManageTeamsModal] = useState(false);
  const [showEditPlayerModal, setShowEditPlayerModal] = useState(false);
  const [showEditTeamModal, setShowEditTeamModal] = useState(false);
  const [showAddMatchModal, setShowAddMatchModal] = useState(false);
  const [showManageMatchesModal, setShowManageMatchesModal] = useState(false);
  const [showEditMatchModal, setShowEditMatchModal] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [matchListSearch, setMatchListSearch] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  /** `null` = all degrees (per modal). */
  const [managePlayersDegreeFilter, setManagePlayersDegreeFilter] = useState(null);
  const [manageTeamsDegreeFilter, setManageTeamsDegreeFilter] = useState(null);
  const [manageMatchesDegreeFilter, setManageMatchesDegreeFilter] = useState(null);
  /** `null` = all statuses (per Manage Matches modal). */
  const [manageMatchesStatusFilter, setManageMatchesStatusFilter] = useState(null);
  /** Inline team slot picker (nested Modals break on some devices). */
  const [teamPickerOpenSlot, setTeamPickerOpenSlot] = useState(null);
  const [teamPlayerSearch, setTeamPlayerSearch] = useState('');
  const [photoUploadingId, setPhotoUploadingId] = useState(null);
  const [addPlayerSubmitting, setAddPlayerSubmitting] = useState(false);
  const [addPlayerLegalConsent, setAddPlayerLegalConsent] = useState(false);

  
  const [stats, setStats] = useState({
    totalPlayers: 0,
    totalTeams: 0,
    totalMatches: 0,
    pendingActions: 0
  });

  const [playerForm, setPlayerForm] = useState({
    fullName: '',
    displayName: '',
    email: '',
    password: '',
    whatsapp: '',
    teamNumber: null,
    Name: '',
    Surname: '',
    Country: '',
    Position: '',
    degreeId: null,
    Rating: 0,
    Goals: 0,
    Assists: 0,
    Matches: 0
  });

// Form states for adding team
const [teamForm, setTeamForm] = useState({
  Name: '',
  leagueId: 1,
  /** 1–8; required for new League teams (matches signup “Team N”). */
  teamNumber: null,
  Player1: '',
  Player2: '',
  Player3: '',
  Player4: '',
  Player5: '',
  Player6: '',
  Type: 'League'
});

  const closeAllModals = () => {
    setShowAddPlayerModal(false);
    setShowEditPlayerModal(false);
    setShowAddTeamModal(false);
    setShowEditTeamModal(false);
    setShowManagePlayersModal(false);
    setShowManageTeamsModal(false);
    setShowManageMatchesModal(false);
    setShowAddMatchModal(false);
    setShowEditMatchModal(false);
    setSelectedMatch(null);
    setTeamPickerOpenSlot(null);
    setTeamPlayerSearch('');
  };

  const openOnlyModal = (setter) => {
    closeAllModals();
    setter(true);
  };

  const defaultMatchDate = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  };

  const [matchForm, setMatchForm] = useState(() => {
    const { date, time } = defaultMatchDate();
    return {
      leagueId: 3,
      homeTeamId: '',
      awayTeamId: '',
      homeScore: '0',
      awayScore: '0',
      homeSaves: '0',
      awaySaves: '0',
      homeFouls: '0',
      awayFouls: '0',
      homeShots: '0',
      awayShots: '0',
      homeShotsOnTarget: '0',
      awayShotsOnTarget: '0',
      homePossession: '0',
      awayPossession: '0',
      homePasses: '0',
      awayPasses: '0',
      homeYellowCards: '0',
      awayYellowCards: '0',
      homeRedCards: '0',
      awayRedCards: '0',
      goalScorersHome: '',
      goalScorersAway: '',
      status: 'finished',
      featured: false,
      matchDate: date,
      matchTime: time,
      liveMinute: '',
      notesTitle: '',
      description: '',
      youtubeUrl: '',
    };
  });

  const teamsInSelectedLeague = useMemo(() => {
    const lid = Number(matchForm.leagueId);
    return teams.filter((t) => Number(t.leagueId) === lid);
  }, [teams, matchForm.leagueId]);

  /** Pickers: same degree, or already on this team (edit), so assignments stay consistent. */
  const playersForTeamPicker = useMemo(() => {
    const lid = Number(teamForm.leagueId);
    const editingTeamId = selectedTeam?.id;
    return players.filter((p) => {
      if (editingTeamId && String(p.teamId || '') === String(editingTeamId)) return true;
      const pid = resolveDegreeId(p.degreeId ?? p.Degree);
      if (pid == null) return false;
      return Number(pid) === lid;
    });
  }, [players, teamForm.leagueId, selectedTeam?.id]);

  const playersById = useMemo(
    () =>
      players.reduce((acc, p) => {
        acc[p.id] = p;
        return acc;
      }, {}),
    [players],
  );

  /** Edit flow: `l{degree}-t{slot}` teams cannot move degree/slot without a new document. */
  const canonicalTeamEdit = useMemo(() => {
    if (!showEditTeamModal || !selectedTeam?.id) return null;
    return parseCanonicalTeamId(selectedTeam.id);
  }, [showEditTeamModal, selectedTeam?.id]);

  const filteredMatchesList = useMemo(() => {
    let list = matches;
    if (manageMatchesDegreeFilter != null) {
      list = list.filter((m) => Number(m.leagueId) === manageMatchesDegreeFilter);
    }
    if (manageMatchesStatusFilter != null) {
      list = list.filter((m) => {
        const st = m.status || 'upcoming';
        if (manageMatchesStatusFilter === 'upcoming') {
          return st === 'upcoming' && !isMatchFeatured(m);
        }
        if (manageMatchesStatusFilter === 'finished') {
          return isFinishedMatchStatus(st) || isMatchFeatured(m);
        }
        return true;
      });
    }
    const q = matchListSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => {
      const blob = `${m.homeTeamName || ''} ${m.awayTeamName || ''} ${m.leagueName || ''} ${degreeName(m.leagueId)}`.toLowerCase();
      return blob.includes(q);
    });
  }, [matches, matchListSearch, manageMatchesDegreeFilter, manageMatchesStatusFilter]);

  const filteredTeams = useMemo(() => {
    return teams.filter((team) => {
      if (!String(team.Name || '').toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (manageTeamsDegreeFilter != null) {
        const lid = Number(team.leagueId);
        if (!Number.isFinite(lid) || lid !== manageTeamsDegreeFilter) return false;
      }
      return true;
    });
  }, [teams, searchQuery, manageTeamsDegreeFilter]);

  const resolvePlayerIdFromLegacyValue = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (playersById[raw]) return raw;
    const match = players.find(
      (p) => `${String(p.Name || '').trim()} ${String(p.Surname || '').trim()}`.trim() === raw,
    );
    return match?.id || '';
  };

  const getPlayerDisplayName = (playerId) => {
    const row = playersById[String(playerId || '')];
    return formatPlayerListName(row);
  };

  /** Non-null only when `teamId` matches a real `Teams` doc (missing/orphan ids → free agent in UI). */
  const resolvePlayerTeamId = (p) => {
    const raw = p?.teamId;
    if (raw == null || String(raw).trim() === '') return null;
    const ok = teams.some((x) => String(x.id) === String(raw));
    return ok ? String(raw).trim() : null;
  };

  /** True if player is rostered on a different team than the one being edited (gray row). */
  const isPlayerRosteredElsewhere = (p) => {
    const tid = resolvePlayerTeamId(p);
    if (!tid) return false;
    if (selectedTeam?.id && tid === String(selectedTeam.id)) return false;
    return true;
  };

  const rosteredTeamNameForPlayer = (p) => {
    const tid = resolvePlayerTeamId(p);
    if (!tid) return '';
    const t = teams.find((x) => String(x.id) === tid);
    return String(t?.Name || '').trim() || 'Another team';
  };

  useEffect(() => {
    checkAdminStatus();
    const unsubStats = fetchStats();
    const unsubPlayers = fetchPlayers();
    const unsubTeams = fetchTeams();
    const unsubMatches = fetchMatches();
    return () => {
      unsubStats?.();
      unsubPlayers?.();
      unsubTeams?.();
      unsubMatches?.();
    };
  }, []);

  const handleAdminLogout = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.error('Admin logout:', e);
    }
    router.replace('/(auth)/LoginPage');
  };

  const checkAdminStatus = async () => {
    const currentUser = auth.currentUser;
    
    if (!currentUser) {
      Alert.alert('Access Denied', 'Please login to access admin panel');
      router.replace('/');
      return;
    }

    try {
      const userDoc = await getDoc(doc(db, 'Users', currentUser.uid));
      if (userDoc.exists() && userDoc.data().IsAdmin === true) {
        setIsAdmin(true);
      } else {
        Alert.alert('Access Denied', 'You do not have admin privileges');
        router.back();
      }
    } catch (error) {
      console.error('Error checking admin status:', error);
      // For development only - remove in production!
      setIsAdmin(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = () => {
    const playersUnsubscribe = onSnapshot(collection(db, 'Players'), (snapshot) => {
      setStats(prev => ({ ...prev, totalPlayers: snapshot.size }));
    });

    const teamsUnsubscribe = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      setStats(prev => ({ ...prev, totalTeams: snapshot.size }));
    });

    return () => {
      playersUnsubscribe();
      teamsUnsubscribe();
    };
  };

  const fetchPlayers = () => {
    const unsubscribe = onSnapshot(collection(db, 'Players'), (snapshot) => {
      const playerData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setPlayers(playerData);
    });
    return unsubscribe;
  };

  const fetchTeams = () => {
    const unsubscribe = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      const teamData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setTeams(teamData);
    });
    return unsubscribe;
  };

  const fetchMatches = () => {
    const unsubscribe = onSnapshot(collection(db, 'Matches'), (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      rows.sort((a, b) => matchDateToMs(b.matchDate) - matchDateToMs(a.matchDate));
      setMatches(rows);
      setStats((prev) => ({ ...prev, totalMatches: rows.length }));
    });
    return unsubscribe;
  };

  const handleAddPlayer = async () => {
    const normalizedEmail = playerForm.email.trim().toLowerCase();
    const trimmedFull = playerForm.fullName.trim();
    const trimmedDisplay = playerForm.displayName.trim();
    const trimmedWa = playerForm.whatsapp.trim();
    const selectedDegree = playerForm.degreeId;
    const selectedTeam = playerForm.teamNumber;

    if (!trimmedFull || !trimmedDisplay || !trimmedWa || !normalizedEmail || !playerForm.password || !selectedDegree || !selectedTeam) {
      Alert.alert('Error', 'Please complete all account fields (legal name, display name, email, password, WhatsApp, degree, and team).');
      return;
    }
    if (!normalizedEmail.endsWith('@city.ac.uk')) {
      Alert.alert('Error', 'Participant email must end with @city.ac.uk');
      return;
    }
    if (playerForm.password.length < 6) {
      Alert.alert('Error', 'Account password must be at least 6 characters');
      return;
    }
    if (trimmedWa.length < 8) {
      Alert.alert('Error', 'Enter a valid WhatsApp number (include country code, e.g. +44…)');
      return;
    }
    if (!addPlayerLegalConsent) {
      Alert.alert(
        'Error',
        'Confirm that the participant has agreed to the Privacy Policy and Terms of Service (tick the box).',
      );
      return;
    }
    if (!isValidPlayerPosition(playerForm.Position)) {
      Alert.alert(
        'Error',
        'Please select a position: Goalkeeper, Defense, Midfield, or Attack.',
      );
      return;
    }

    const degreeId = Number(selectedDegree);
    if (!Number.isFinite(degreeId) || degreeId < 1 || degreeId > 8) {
      Alert.alert('Error', 'Please select a degree.');
      return;
    }

    const selectedDegreeName = degreeName(degreeId);
    const teamId = `l${degreeId}-t${selectedTeam}`;
    const teamDisplayName = `${selectedDegreeName} Team ${selectedTeam}`;

    setAddPlayerSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(signupHelperAuth, normalizedEmail, playerForm.password);
      try {
        await setDoc(doc(db, 'Users', cred.user.uid), {
          uid: cred.user.uid,
          email: normalizedEmail,
          username: trimmedFull,
          displayName: trimmedDisplay,
          whatsapp: trimmedWa,
          role: 'participant',
          degreeId,
          degreeName: selectedDegreeName,
          teamNumber: selectedTeam,
          teamId,
          teamName: teamDisplayName,
          IsAdmin: false,
          createdAt: serverTimestamp(),
          registeredInPersonByAdmin: true,
          legalConsentVersion: LEGAL_DOCS_VERSION,
          legalConsentAt: serverTimestamp(),
          legalConsentRecordedByAdmin: true,
        });

        await ensureParticipantLeagueRecords({
          uid: cred.user.uid,
          username: trimmedFull,
          displayName: trimmedDisplay,
          degreeId,
          degreeName: selectedDegreeName,
          teamNumber: selectedTeam,
          teamId,
          teamName: teamDisplayName,
        });

        const pos = String(playerForm.Position || '').trim();
        const extra = {
          Country: playerForm.Country || '',
          Position: pos,
          Rating: Number(playerForm.Rating) || 0,
          Goals: Number(playerForm.Goals) || 0,
          Assists: Number(playerForm.Assists) || 0,
          Matches: Number(playerForm.Matches) || 0,
          Team: teamDisplayName,
        };
        await updateDoc(doc(db, 'Players', cred.user.uid), extra);
        const pSnap = await getDoc(doc(db, 'Players', cred.user.uid));
        if (pSnap.exists()) {
          await upsertDegreePlayer(cred.user.uid, { id: cred.user.uid, ...pSnap.data() });
        }
      } finally {
        await firebaseSignOut(signupHelperAuth);
      }

      Alert.alert('Success', 'Participant account created. They can sign in with this email and password.');
      setShowAddPlayerModal(false);
      resetPlayerForm();
    } catch (error) {
      console.error('Error creating participant account:', error);
      Alert.alert('Error', error?.message || 'Failed to create account');
    } finally {
      setAddPlayerSubmitting(false);
    }
  };

  const handleEditPlayer = async () => {
    if (!playerForm.Name || !playerForm.Surname) {
      Alert.alert('Error', 'Name and Surname are required');
      return;
    }

    const newDegreeId = playerForm.degreeId != null ? Number(playerForm.degreeId) : null;
    if (!Number.isFinite(newDegreeId) || newDegreeId < 1 || newDegreeId > 8) {
      Alert.alert('Error', 'Please select one of the 8 degrees (same leagues as Manage Teams).');
      return;
    }
    if (!isValidPlayerPosition(playerForm.Position)) {
      Alert.alert(
        'Error',
        'Please select a position: Goalkeeper, Defense, Midfield, or Attack.',
      );
      return;
    }

    try {
      const oldDegreeId = resolveDegreeId(selectedPlayer?.degreeId ?? selectedPlayer?.Degree);
      const payload = {
        Name: playerForm.Name,
        Surname: playerForm.Surname,
        Country: playerForm.Country,
        Position: playerForm.Position,
        Degree: degreeName(newDegreeId),
        degreeId: newDegreeId,
        Rating: Number(playerForm.Rating) || 0,
        Goals: Number(playerForm.Goals) || 0,
        Assists: Number(playerForm.Assists) || 0,
        Matches: Number(playerForm.Matches) || 0,
        updatedAt: new Date().toISOString()
      };
      await updateDoc(doc(db, 'Players', selectedPlayer.id), payload);
      await upsertDegreePlayer(selectedPlayer.id, payload);
      if (oldDegreeId && newDegreeId && oldDegreeId !== newDegreeId) {
        await deleteDegreePlayerMirror(selectedPlayer.id, oldDegreeId);
      }

      Alert.alert('Success', 'Player updated successfully');
      setShowEditPlayerModal(false);
      setSelectedPlayer(null);
      resetPlayerForm();
    } catch (error) {
      console.error('Error updating player:', error);
      Alert.alert('Error', 'Failed to update player');
    }
  };

  const handleDeletePlayer = (player) => {
    Alert.alert(
      'Delete Player',
      `Are you sure you want to delete ${player.Name} ${player.Surname}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'Players', player.id));
              const degreeId = resolveDegreeId(player?.degreeId ?? player?.Degree);
              await deleteDegreePlayerMirror(player.id, degreeId);
              Alert.alert('Success', 'Player deleted successfully');
            } catch (error) {
              console.error('Error deleting player:', error);
              Alert.alert('Error', 'Failed to delete player');
            }
          }
        }
      ]
    );
  };

  const handlePickedPlayerPhoto = async (player, uri, source) => {
    setPhotoUploadingId(player.id);
    try {
      await uploadPlayerProfilePhoto(player.id, uri, {
        fixFrontCameraMirror: source === 'camera',
      });
      Alert.alert('Success', 'Player photo saved');
    } catch (error) {
      Alert.alert(
        'Upload failed',
        error?.message ||
          'Enable Firebase Storage and allow authenticated uploads to path players/{playerId}/.',
      );
    } finally {
      setPhotoUploadingId(null);
    }
  };

  const pickPlayerPhoto = async (player, source) => {
    try {
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission needed', 'Allow camera access to take a player photo.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });
        if (res.canceled || !res.assets?.[0]?.uri) return;
        await handlePickedPlayerPhoto(player, res.assets[0].uri, 'camera');
        return;
      }
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Allow photo library access to upload a player photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      await handlePickedPlayerPhoto(player, res.assets[0].uri, 'library');
    } catch (error) {
      console.error('pickPlayerPhoto', error);
      Alert.alert('Error', error?.message || 'Could not pick image');
    }
  };

  const promptPlayerPhoto = (player) => {
    Alert.alert(`Photo: ${player.Name} ${player.Surname}`, 'Choose how to add the picture', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take photo', onPress: () => pickPlayerPhoto(player, 'camera') },
      { text: 'Upload photo', onPress: () => pickPlayerPhoto(player, 'library') },
    ]);
  };

  /** Participant `Users` docs store `teamId` + display `teamName` — keep in sync when admin renames a team. */
  const syncUsersTeamNameForTeam = async (teamId, teamName) => {
    if (!teamId || !String(teamName || '').trim()) return;
    try {
      const snap = await getDocs(query(collection(db, 'Users'), where('teamId', '==', String(teamId))));
      if (snap.empty) return;
      const batch = writeBatch(db);
      snap.forEach((d) => {
        batch.update(d.ref, { teamName: String(teamName).trim(), updatedAt: new Date().toISOString() });
      });
      await batch.commit();
    } catch (e) {
      console.warn('syncUsersTeamNameForTeam', e);
    }
  };

const handleAddTeam = async () => {
  if (!teamForm.Name) {
    Alert.alert('Error', 'Team name is required');
    return;
  }

  const lid = Number(teamForm.leagueId) || 1;

  if (teamForm.Type === 'League') {
    const tn = Number(teamForm.teamNumber);
    if (teamForm.teamNumber == null || Number.isNaN(tn) || tn < 1 || tn > 8) {
      Alert.alert('Error', 'Select a team slot (Team 1–8). It must match the option players choose at signup.');
      return;
    }
    try {
      const teamDocId = `l${lid}-t${tn}`;
      const existing = await getDoc(doc(db, 'Teams', teamDocId));
      if (existing.exists()) {
        Alert.alert(
          'Error',
          'That degree already has a team in this slot. Pick another slot or edit the existing team.',
        );
        return;
      }
    } catch (e) {
      console.error('handleAddTeam slot check', e);
      Alert.alert('Error', 'Could not verify team slot. Try again.');
      return;
    }
  }

  // Check for duplicate players (IDs)
  const filledPlayers = [teamForm.Player1, teamForm.Player2, teamForm.Player3, teamForm.Player4, teamForm.Player5, teamForm.Player6]
    .filter(player => player && String(player).trim() !== '');
  
  const uniquePlayers = [...new Set(filledPlayers)];
  
  if (filledPlayers.length !== uniquePlayers.length) {
    Alert.alert('Error', 'Cannot select the same player multiple times');
    return;
  }

  const payloadBase = {
    Name: teamForm.Name,
    leagueId: lid,
    Player1: teamForm.Player1 || '',
    Player2: teamForm.Player2 || '',
    Player3: teamForm.Player3 || '',
    Player4: teamForm.Player4 || '',
    Player5: teamForm.Player5 || '',
    Player6: teamForm.Player6 || '',
    Type: teamForm.Type,
    createdAt: new Date().toISOString(),
    wins: 0,
    losses: 0,
    draws: 0,
    played: 0,
    goalDiff: 0,
    lineup: {
      GK: teamForm.Player1 || '',
      LCB: teamForm.Player2 || '',
      RCB: teamForm.Player3 || '',
      LM: teamForm.Player4 || '',
      RM: teamForm.Player5 || '',
      CF: teamForm.Player6 || '',
    },
  };

  try {
    let teamRefId;

    if (teamForm.Type === 'League') {
      const tn = Number(teamForm.teamNumber);
      const teamDocId = `l${lid}-t${tn}`;
      await setDoc(doc(db, 'Teams', teamDocId), {
        ...payloadBase,
        teamNumber: tn,
        teamId: teamDocId,
      });
      teamRefId = teamDocId;
    } else {
      const teamRef = await addDoc(collection(db, 'Teams'), {
        ...payloadBase,
        teamNumber: null,
      });
      await updateDoc(teamRef, { teamId: teamRef.id });
      teamRefId = teamRef.id;
    }

    const selectedById = TEAM_SLOTS
      .map((slot) => ({
        slot: slot.label,
        playerId: String(teamForm[slot.key] || '').trim(),
      }))
      .filter((x) => x.playerId.length > 0);

    if (selectedById.length > 0) {
      const batch = writeBatch(db);
      const selectedRows = [];
      selectedById.forEach(({ slot, playerId }) => {
        const match = playersById[playerId];
        if (!match) return;
        selectedRows.push({ row: match, slot });
        batch.update(doc(db, 'Players', match.id), {
          teamId: teamRefId,
          Position: slot,
          updatedAt: new Date().toISOString(),
        });
      });
      await batch.commit();
      for (const item of selectedRows) {
        await upsertDegreePlayer(item.row.id, {
          ...item.row,
          teamId: teamRefId,
          Position: item.slot,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    Alert.alert('Success', 'Team added successfully');
    setShowAddTeamModal(false);
    setTeamPickerOpenSlot(null);
    setTeamPlayerSearch('');
    resetTeamForm();
  } catch (error) {
    console.error('Error adding team:', error);
    Alert.alert('Error', 'Failed to add team');
  }
};

const handleEditTeam = async () => {
  if (!teamForm.Name) {
    Alert.alert('Error', 'Team name is required');
    return;
  }

  // Check for duplicate players (IDs)
  const filledPlayers = [teamForm.Player1, teamForm.Player2, teamForm.Player3, teamForm.Player4, teamForm.Player5, teamForm.Player6]
    .filter(player => player && String(player).trim() !== '');
  const uniquePlayers = [...new Set(filledPlayers)];
  if (filledPlayers.length !== uniquePlayers.length) {
    Alert.alert('Error', 'Cannot select the same player multiple times');
    return;
  }


  try {
    const parsedId = parseCanonicalTeamId(selectedTeam.id);
    const leagueIdForSave = parsedId ? parsedId.leagueId : Number(teamForm.leagueId) || 1;
    const teamNumberForSave = parsedId
      ? parsedId.teamNumber
      : teamForm.Type === 'League' && teamForm.teamNumber != null
        ? Number(teamForm.teamNumber)
        : null;

    await updateDoc(doc(db, 'Teams', selectedTeam.id), {
      Name: teamForm.Name,
      teamId: selectedTeam.id,
      leagueId: leagueIdForSave,
      teamNumber: teamNumberForSave,
      Player1: teamForm.Player1 || '',
      Player2: teamForm.Player2 || '',
      Player3: teamForm.Player3 || '',
      Player4: teamForm.Player4 || '',
      Player5: teamForm.Player5 || '',
      Player6: teamForm.Player6 || '',
      Type: teamForm.Type,
      updatedAt: new Date().toISOString(),
      lineup: {
        GK: teamForm.Player1 || '',
        LCB: teamForm.Player2 || '',
        RCB: teamForm.Player3 || '',
        LM: teamForm.Player4 || '',
        RM: teamForm.Player5 || '',
        CF: teamForm.Player6 || '',
      },
    });

    await syncUsersTeamNameForTeam(selectedTeam.id, teamForm.Name);

    const selectedById = TEAM_SLOTS
      .map((slot) => ({
        slot: slot.label,
        playerId: String(teamForm[slot.key] || '').trim(),
      }))
      .filter((x) => x.playerId.length > 0);
    const selectedIds = new Set();

    const batch = writeBatch(db);
    const selectedRows = [];
    selectedById.forEach(({ slot, playerId }) => {
      const match = playersById[playerId];
      if (!match) return;
      selectedIds.add(match.id);
      selectedRows.push({ row: match, slot });
      batch.update(doc(db, 'Players', match.id), {
        teamId: selectedTeam.id,
        Position: slot,
        updatedAt: new Date().toISOString(),
      });
    });

    // Remove players no longer selected from this team assignment.
    players
      .filter((p) => String(p.teamId || '') === String(selectedTeam.id))
      .forEach((p) => {
        if (selectedIds.has(p.id)) return;
        selectedRows.push({ row: p, slot: null });
        batch.update(doc(db, 'Players', p.id), {
          teamId: '',
          updatedAt: new Date().toISOString(),
        });
      });
    await batch.commit();
    for (const item of selectedRows) {
      await upsertDegreePlayer(item.row.id, {
        ...item.row,
        teamId: item.slot ? selectedTeam.id : '',
        Position: item.slot || item.row.Position || '',
        updatedAt: new Date().toISOString(),
      });
    }

    Alert.alert('Success', 'Team updated successfully');
    setShowEditTeamModal(false);
    setTeamPickerOpenSlot(null);
    setTeamPlayerSearch('');
    setSelectedTeam(null);
    resetTeamForm();
  } catch (error) {
    console.error('Error updating team:', error);
    Alert.alert('Error', 'Failed to update team');
  }
};

  const handleDeleteTeam = (team) => {
    Alert.alert(
      'Delete Team',
      `Are you sure you want to delete ${team.Name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'Teams', team.id));
              Alert.alert('Success', 'Team deleted successfully');
            } catch (error) {
              console.error('Error deleting team:', error);
              Alert.alert('Error', 'Failed to delete team');
            }
          }
        }
      ]
    );
  };

  const openEditPlayerModal = (player) => {
    setSelectedPlayer(player);
    const did = resolveDegreeId(player.degreeId ?? player.Degree);
    setPlayerForm({
      fullName: '',
      displayName: '',
      email: '',
      password: '',
      whatsapp: '',
      teamNumber: null,
      Name: player.Name || '',
      Surname: player.Surname || '',
      Country: player.Country || '',
      Position: normalizePositionToBucket(player.Position) || '',
      degreeId: did != null && did >= 1 && did <= 8 ? did : null,
      Rating: player.Rating || 0,
      Goals: player.Goals || 0,
      Assists: player.Assists || 0,
      Matches: player.Matches || 0
    });
    setShowEditPlayerModal(true);
  };

const openEditTeamModal = (team) => {
  setTeamPickerOpenSlot(null);
  setTeamPlayerSearch('');
  const lineup = team?.lineup || {};
  const p1 = resolvePlayerIdFromLegacyValue(lineup.GK ?? team.Player1);
  const p2 = resolvePlayerIdFromLegacyValue(lineup.LCB ?? team.Player2);
  const p3 = resolvePlayerIdFromLegacyValue(lineup.RCB ?? team.Player3);
  const p4 = resolvePlayerIdFromLegacyValue(lineup.LM ?? team.Player4);
  const p5 = resolvePlayerIdFromLegacyValue(lineup.RM ?? team.Player5);
  const p6 = resolvePlayerIdFromLegacyValue(lineup.CF ?? team.Player6);
  const parsed = parseCanonicalTeamId(team.id);
  setSelectedTeam(team);
  setTeamForm({
    Name: team.Name || '',
    leagueId: parsed ? parsed.leagueId : team.leagueId != null ? Number(team.leagueId) : 1,
    teamNumber: parsed ? parsed.teamNumber : team.teamNumber != null ? Number(team.teamNumber) : null,
    Player1: p1,
    Player2: p2,
    Player3: p3,
    Player4: p4,
    Player5: p5,
    Player6: p6,
    Type: team.Type || 'League'
  });
  setShowEditTeamModal(true);
};

  const resetPlayerForm = () => {
    setPlayerForm({
      fullName: '',
      displayName: '',
      email: '',
      password: '',
      whatsapp: '',
      teamNumber: null,
      Name: '',
      Surname: '',
      Country: '',
      Position: '',
      degreeId: null,
      Rating: 0,
      Goals: 0,
      Assists: 0,
      Matches: 0
    });
    setAddPlayerLegalConsent(false);
    setAddPlayerSubmitting(false);
  };

const resetTeamForm = () => {
  setTeamForm({
    Name: '',
    leagueId: 1,
    teamNumber: null,
    Player1: '',
    Player2: '',
    Player3: '',
    Player4: '',
    Player5: '',
    Player6: '',
    Type: 'League'
  });
};

  const resetMatchForm = () => {
    const { date, time } = defaultMatchDate();
    setMatchForm({
      leagueId: 3,
      homeTeamId: '',
      awayTeamId: '',
      homeScore: '0',
      awayScore: '0',
      homeSaves: '0',
      awaySaves: '0',
      homeFouls: '0',
      awayFouls: '0',
      homeShots: '0',
      awayShots: '0',
      homeShotsOnTarget: '0',
      awayShotsOnTarget: '0',
      homePossession: '0',
      awayPossession: '0',
      homePasses: '0',
      awayPasses: '0',
      homeYellowCards: '0',
      awayYellowCards: '0',
      homeRedCards: '0',
      awayRedCards: '0',
      goalScorersHome: '',
      goalScorersAway: '',
      status: 'finished',
      featured: false,
      matchDate: date,
      matchTime: time,
      liveMinute: '',
      notesTitle: '',
      description: '',
      youtubeUrl: '',
    });
  };

  const openEditMatchModal = (match) => {
    setMatchListSearch('');
    const ms = matchDateToMs(match.matchDate);
    let matchDateStr = '';
    let matchTimeStr = '12:00';
    if (ms) {
      const d = new Date(ms);
      matchDateStr = d.toISOString().slice(0, 10);
      matchTimeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    setSelectedMatch(match);
    setMatchForm({
      leagueId: Number(match.leagueId) || 1,
      homeTeamId: match.homeTeamId || '',
      awayTeamId: match.awayTeamId || '',
      homeScore: match.homeScore != null && match.homeScore !== '' ? String(match.homeScore) : '',
      awayScore: match.awayScore != null && match.awayScore !== '' ? String(match.awayScore) : '',
      homeSaves: String(match.homeStats?.saves ?? '0'),
      awaySaves: String(match.awayStats?.saves ?? '0'),
      homeFouls: String(match.homeStats?.fouls ?? '0'),
      awayFouls: String(match.awayStats?.fouls ?? '0'),
      homeShots: String(match.homeStats?.shots ?? '0'),
      awayShots: String(match.awayStats?.shots ?? '0'),
      homeShotsOnTarget: String(match.homeStats?.shotsOnTarget ?? '0'),
      awayShotsOnTarget: String(match.awayStats?.shotsOnTarget ?? '0'),
      homePossession: String(match.homeStats?.possession ?? '0'),
      awayPossession: String(match.awayStats?.possession ?? '0'),
      homePasses: String(match.homeStats?.passes ?? '0'),
      awayPasses: String(match.awayStats?.passes ?? '0'),
      homeYellowCards: String(match.homeStats?.yellowCards ?? '0'),
      awayYellowCards: String(match.awayStats?.yellowCards ?? '0'),
      homeRedCards: String(match.homeStats?.redCards ?? '0'),
      awayRedCards: String(match.awayStats?.redCards ?? '0'),
      goalScorersHome: goalScorersArrayToText(match.goalScorers, 'home'),
      goalScorersAway: goalScorersArrayToText(match.goalScorers, 'away'),
      ...(() => {
        const raw = match.status === 'live' ? 'featured' : match.status || 'upcoming';
        if (raw === 'upcoming') {
          return { status: 'upcoming', featured: match.featured === true };
        }
        if (raw === 'featured' || raw === 'live') {
          return { status: 'finished', featured: true };
        }
        return { status: 'finished', featured: match.featured === true };
      })(),
      matchDate: matchDateStr,
      matchTime: matchTimeStr,
      liveMinute: match.liveMinute != null ? String(match.liveMinute) : '',
      notesTitle: match.notesTitle != null ? String(match.notesTitle) : '',
      description: match.description != null ? String(match.description) : '',
      youtubeUrl: match.youtubeUrl != null ? String(match.youtubeUrl) : '',
    });
    setShowManageMatchesModal(false);
    setShowEditMatchModal(true);
  };

  const matchFormToTeamStatsPayload = (mf) => ({
    homeStats: {
      saves: Number(mf.homeSaves) || 0,
      fouls: Number(mf.homeFouls) || 0,
      shots: Number(mf.homeShots) || 0,
      shotsOnTarget: Number(mf.homeShotsOnTarget) || 0,
      possession: Number(mf.homePossession) || 0,
      passes: Number(mf.homePasses) || 0,
      yellowCards: Number(mf.homeYellowCards) || 0,
      redCards: Number(mf.homeRedCards) || 0,
    },
    awayStats: {
      saves: Number(mf.awaySaves) || 0,
      fouls: Number(mf.awayFouls) || 0,
      shots: Number(mf.awayShots) || 0,
      shotsOnTarget: Number(mf.awayShotsOnTarget) || 0,
      possession: Number(mf.awayPossession) || 0,
      passes: Number(mf.awayPasses) || 0,
      yellowCards: Number(mf.awayYellowCards) || 0,
      redCards: Number(mf.awayRedCards) || 0,
    },
  });

  const handleAddMatch = async () => {
    const lid = Number(matchForm.leagueId);
    if (!matchForm.matchDate?.trim()) {
      Alert.alert('Error', 'Enter a match date');
      return;
    }
    if (!matchForm.homeTeamId || !matchForm.awayTeamId) {
      Alert.alert('Error', 'Select home and away teams');
      return;
    }
    if (matchForm.homeTeamId === matchForm.awayTeamId) {
      Alert.alert('Error', 'Home and away teams must be different');
      return;
    }

    const home = teams.find((t) => t.id === matchForm.homeTeamId);
    const away = teams.find((t) => t.id === matchForm.awayTeamId);
    if (!home || !away) {
      Alert.alert('Error', 'Could not load team data');
      return;
    }
    if (Number(home.leagueId) !== lid || Number(away.leagueId) !== lid) {
      Alert.alert(
        'Error',
        'Both teams must belong to the selected degree. Edit each team in Manage Teams and set the correct degree, or pick two teams from the list below.',
      );
      return;
    }

    const hs = parseInt(String(matchForm.homeScore), 10);
    const as = parseInt(String(matchForm.awayScore), 10);
    const status = matchForm.status;
    const featured = Boolean(matchForm.featured);

    if (status === 'finished' && (Number.isNaN(hs) || Number.isNaN(as))) {
      Alert.alert('Error', 'Enter numeric scores for finished matches');
      return;
    }

    const homeScoreVal =
      status === 'upcoming' ? null : Number.isNaN(hs) ? null : hs;
    const awayScoreVal =
      status === 'upcoming' ? null : Number.isNaN(as) ? null : as;

    const clock = matchForm.matchTime && matchForm.matchTime.includes(':') ? matchForm.matchTime : '12:00';
    const kickoff = new Date(`${matchForm.matchDate}T${clock}:00`);
    if (Number.isNaN(kickoff.getTime())) {
      Alert.alert('Error', 'Invalid date or time');
      return;
    }
    const iso = kickoff.toISOString();

    const goalScorers = [
      ...parseGoalLines(matchForm.goalScorersHome, 'home'),
      ...parseGoalLines(matchForm.goalScorersAway, 'away'),
    ];
    const { homeStats, awayStats } = matchFormToTeamStatsPayload(matchForm);

    try {
      await addDoc(collection(db, 'Matches'), {
        leagueId: lid,
        leagueName: degreeName(lid),
        homeTeamId: matchForm.homeTeamId,
        awayTeamId: matchForm.awayTeamId,
        homeTeamName: home.Name || 'Home',
        awayTeamName: away.Name || 'Away',
        homeScore: homeScoreVal,
        awayScore: awayScoreVal,
        status,
        featured,
        matchDate: iso,
        liveMinute:
          featured && status === 'finished'
            ? String(matchForm.liveMinute || '').trim() || null
            : null,
        homeStats,
        awayStats,
        goalScorers,
        notesTitle: String(matchForm.notesTitle ?? '').trim(),
        description: String(matchForm.description ?? '').trim(),
        youtubeUrl: String(matchForm.youtubeUrl ?? '').trim(),
        createdAt: new Date().toISOString(),
      });

      if (status === 'finished' && homeScoreVal != null && awayScoreVal != null) {
        const batch = writeBatch(db);
        const homeRef = doc(db, 'Teams', matchForm.homeTeamId);
        const awayRef = doc(db, 'Teams', matchForm.awayTeamId);
        const hw = homeScoreVal > awayScoreVal ? 1 : 0;
        const hl = homeScoreVal < awayScoreVal ? 1 : 0;
        const hd = homeScoreVal === awayScoreVal ? 1 : 0;
        const aw = awayScoreVal > homeScoreVal ? 1 : 0;
        const al = awayScoreVal < homeScoreVal ? 1 : 0;
        const ad = homeScoreVal === awayScoreVal ? 1 : 0;
        batch.update(homeRef, {
          played: increment(1),
          wins: increment(hw),
          losses: increment(hl),
          draws: increment(hd),
          goalDiff: increment(homeScoreVal - awayScoreVal),
        });
        batch.update(awayRef, {
          played: increment(1),
          wins: increment(aw),
          losses: increment(al),
          draws: increment(ad),
          goalDiff: increment(awayScoreVal - homeScoreVal),
        });
        await batch.commit();
      }

      Alert.alert('Success', 'Match saved');
      setShowAddMatchModal(false);
      resetMatchForm();
    } catch (error) {
      console.error('Error adding match:', error);
      Alert.alert('Error', 'Failed to save match');
    }
  };

  const handleEditMatch = async () => {
    if (!selectedMatch?.id) {
      Alert.alert('Error', 'No match selected');
      return;
    }

    const lid = Number(matchForm.leagueId);
    if (!matchForm.matchDate?.trim()) {
      Alert.alert('Error', 'Enter a match date');
      return;
    }
    if (!matchForm.homeTeamId || !matchForm.awayTeamId) {
      Alert.alert('Error', 'Select home and away teams');
      return;
    }
    if (matchForm.homeTeamId === matchForm.awayTeamId) {
      Alert.alert('Error', 'Home and away teams must be different');
      return;
    }

    const home = teams.find((t) => t.id === matchForm.homeTeamId);
    const away = teams.find((t) => t.id === matchForm.awayTeamId);
    if (!home || !away) {
      Alert.alert('Error', 'Could not load team data');
      return;
    }
    if (Number(home.leagueId) !== lid || Number(away.leagueId) !== lid) {
      Alert.alert(
        'Error',
        'Both teams must belong to the selected degree. Edit each team in Manage Teams if needed.',
      );
      return;
    }

    const hs = parseInt(String(matchForm.homeScore), 10);
    const as = parseInt(String(matchForm.awayScore), 10);
    const status = matchForm.status;
    const featured = Boolean(matchForm.featured);

    if (status === 'finished' && (Number.isNaN(hs) || Number.isNaN(as))) {
      Alert.alert('Error', 'Enter numeric scores for finished matches');
      return;
    }

    const homeScoreVal =
      status === 'upcoming' ? null : Number.isNaN(hs) ? null : hs;
    const awayScoreVal =
      status === 'upcoming' ? null : Number.isNaN(as) ? null : as;

    const clock = matchForm.matchTime && matchForm.matchTime.includes(':') ? matchForm.matchTime : '12:00';
    const kickoff = new Date(`${matchForm.matchDate}T${clock}:00`);
    if (Number.isNaN(kickoff.getTime())) {
      Alert.alert('Error', 'Invalid date or time');
      return;
    }
    const iso = kickoff.toISOString();

    const goalScorers = [
      ...parseGoalLines(matchForm.goalScorersHome, 'home'),
      ...parseGoalLines(matchForm.goalScorersAway, 'away'),
    ];

    const old = selectedMatch;

    try {
      const net = new Map();
      if (matchWasFinishedWithScores(old)) {
        accumulateFinishedMatchNet(
          net,
          old.homeTeamId,
          old.awayTeamId,
          old.homeScore,
          old.awayScore,
          -1,
        );
      }
      if (status === 'finished' && homeScoreVal != null && awayScoreVal != null) {
        accumulateFinishedMatchNet(net, matchForm.homeTeamId, matchForm.awayTeamId, homeScoreVal, awayScoreVal, 1);
      }

      const batch = writeBatch(db);

      net.forEach((delta, teamId) => {
        if (
          delta.played === 0 &&
          delta.wins === 0 &&
          delta.losses === 0 &&
          delta.draws === 0 &&
          delta.goalDiff === 0
        ) {
          return;
        }
        batch.update(doc(db, 'Teams', teamId), {
          played: increment(delta.played),
          wins: increment(delta.wins),
          losses: increment(delta.losses),
          draws: increment(delta.draws),
          goalDiff: increment(delta.goalDiff),
        });
      });

      const { homeStats, awayStats } = matchFormToTeamStatsPayload(matchForm);

      batch.update(doc(db, 'Matches', selectedMatch.id), {
        leagueId: lid,
        leagueName: degreeName(lid),
        homeTeamId: matchForm.homeTeamId,
        awayTeamId: matchForm.awayTeamId,
        homeTeamName: home.Name || 'Home',
        awayTeamName: away.Name || 'Away',
        homeScore: homeScoreVal,
        awayScore: awayScoreVal,
        status,
        featured,
        matchDate: iso,
        liveMinute:
          featured && status === 'finished'
            ? String(matchForm.liveMinute || '').trim() || null
            : null,
        homeStats,
        awayStats,
        goalScorers,
        notesTitle: String(matchForm.notesTitle ?? '').trim(),
        description: String(matchForm.description ?? '').trim(),
        youtubeUrl: String(matchForm.youtubeUrl ?? '').trim(),
        updatedAt: new Date().toISOString(),
      });

      await batch.commit();

      Alert.alert('Success', 'Match updated');
      setShowEditMatchModal(false);
      setSelectedMatch(null);
      resetMatchForm();
    } catch (error) {
      console.error('Error updating match:', error);
      Alert.alert('Error', 'Failed to update match');
    }
  };

  const handleDeleteMatch = (match) => {
    const home = match.homeTeamName || 'Home';
    const away = match.awayTeamName || 'Away';
    Alert.alert(
      'Delete match',
      `Remove ${home} vs ${away}? This cannot be undone. If this match was finished, team league totals (played, wins, etc.) will be corrected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const batch = writeBatch(db);
              if (matchWasFinishedWithScores(match)) {
                const net = new Map();
                accumulateFinishedMatchNet(
                  net,
                  match.homeTeamId,
                  match.awayTeamId,
                  match.homeScore,
                  match.awayScore,
                  -1,
                );
                net.forEach((delta, teamId) => {
                  if (
                    delta.played === 0 &&
                    delta.wins === 0 &&
                    delta.losses === 0 &&
                    delta.draws === 0 &&
                    delta.goalDiff === 0
                  ) {
                    return;
                  }
                  batch.update(doc(db, 'Teams', teamId), {
                    played: increment(delta.played),
                    wins: increment(delta.wins),
                    losses: increment(delta.losses),
                    draws: increment(delta.draws),
                    goalDiff: increment(delta.goalDiff),
                  });
                });
              }
              batch.delete(doc(db, 'Matches', match.id));
              await batch.commit();
              if (selectedMatch?.id === match.id) {
                setShowEditMatchModal(false);
                setSelectedMatch(null);
                resetMatchForm();
              }
              Alert.alert('Success', 'Match deleted');
            } catch (error) {
              console.error('Error deleting match:', error);
              Alert.alert('Error', 'Failed to delete match');
            }
          },
        },
      ],
    );
  };

  const filteredPlayers = players.filter((player) => {
    const hay = `${player.Name || ''} ${player.Surname || ''} ${player.displayName || ''}`.toLowerCase();
    if (!hay.includes(searchQuery.toLowerCase())) return false;
    if (managePlayersDegreeFilter != null) {
      const did = resolveDegreeId(player.degreeId ?? player.Degree);
      if (did !== managePlayersDegreeFilter) return false;
    }
    return true;
  });

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Checking admin access...</Text>
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorText}>Access Denied</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.title}>Admin Dashboard</Text>
          <Text style={styles.subtitle}>Manage your sports app</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable
            onPress={handleAdminLogout}
            style={({ pressed }) => [styles.logoutButton, pressed && styles.logoutButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel="Log out"
          >
            <Text style={styles.logoutButtonText}>Log out</Text>
          </Pressable>
          <View style={styles.userBadge}>
            <Text style={styles.userBadgeText}>ADMIN</Text>
          </View>
        </View>
      </View>

      {/* Stats Overview */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <View style={styles.statNumberWrap}>
            <Text style={styles.statNumber} numberOfLines={1} adjustsFontSizeToFit>
              {stats.totalPlayers}
            </Text>
          </View>
          <Text style={styles.statLabel} numberOfLines={1}>
            Players
          </Text>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statNumberWrap}>
            <Text style={styles.statNumber} numberOfLines={1} adjustsFontSizeToFit>
              {stats.totalTeams}
            </Text>
          </View>
          <Text style={styles.statLabel} numberOfLines={1}>
            Teams
          </Text>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statNumberWrap}>
            <Text style={styles.statNumber} numberOfLines={1} adjustsFontSizeToFit>
              {stats.totalMatches}
            </Text>
          </View>
          <Text style={styles.statLabel} numberOfLines={1}>
            Matches
          </Text>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statNumberWrap}>
            <Text style={styles.statNumber} numberOfLines={1} adjustsFontSizeToFit>
              {stats.pendingActions}
            </Text>
          </View>
          <Text style={styles.statLabel} numberOfLines={1}>
            Pending
          </Text>
        </View>
      </View>

      {/* Management Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Management Actions</Text>
        
        <View style={styles.actionsGrid}>
          <Pressable 
            style={[styles.actionCard, styles.addCard]}
            onPress={() => {
              resetPlayerForm();
              openOnlyModal(setShowAddPlayerModal);
            }}
          >
            <View style={styles.actionIcon}>
              <Text style={styles.actionEmoji}>➕</Text>
            </View>
            <Text style={styles.actionTitle} numberOfLines={2}>
              Add Player
            </Text>
            <Text style={styles.actionDescription}>Register new player</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.addCard]}
            onPress={() => {
              setSelectedTeam(null);
              resetTeamForm();
              setTeamPickerOpenSlot(null);
              setTeamPlayerSearch('');
              openOnlyModal(setShowAddTeamModal);
            }}
          >
            <View style={styles.actionIcon}>
              <Text style={styles.actionEmoji}>➕</Text>
            </View>
            <Text style={styles.actionTitle} numberOfLines={2}>
              Add Team
            </Text>
            <Text style={styles.actionDescription}>Create new team</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.addCard]}
            onPress={() => {
              setSelectedMatch(null);
              resetMatchForm();
              openOnlyModal(setShowAddMatchModal);
            }}
          >
            <View style={styles.actionIcon}>
              <Text style={styles.actionEmoji}>⚽</Text>
            </View>
            <Text style={styles.actionTitle} numberOfLines={2}>
              Add Match
            </Text>
            <Text style={styles.actionDescription}>Degree, teams & stats</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => openOnlyModal(setShowManagePlayersModal)}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>✏️</Text>
            </View>
            <Text style={styles.actionTitle} numberOfLines={2}>
              Manage Players
            </Text>
            <Text style={styles.actionDescription}>Edit or delete</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => openOnlyModal(setShowManageTeamsModal)}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>✏️</Text>
            </View>
            <Text style={styles.actionTitle} numberOfLines={2}>
              Manage Teams
            </Text>
            <Text style={styles.actionDescription}>Edit or delete</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => {
              setMatchListSearch('');
              setManageMatchesStatusFilter(null);
              openOnlyModal(setShowManageMatchesModal);
            }}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>⚽</Text>
            </View>
            <Text style={styles.actionTitle} numberOfLines={2}>
              Manage Matches
            </Text>
            <Text style={styles.actionDescription}>Edit scores & status</Text>
          </Pressable>
        </View>
      </View>

      {/* Player Form Modal: Add = in-person participant account; Edit = roster only */}
      <Modal
        visible={showAddPlayerModal || showEditPlayerModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          setShowAddPlayerModal(false);
          setShowEditPlayerModal(false);
          setAddPlayerSubmitting(false);
          setAddPlayerLegalConsent(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, !showEditPlayerModal && styles.largeModal]}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {showEditPlayerModal ? (
                <>
                  <Text style={styles.modalTitle}>Edit Player</Text>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>First Name *</Text>
                    <TextInput
                      style={styles.input}
                      value={playerForm.Name}
                      onChangeText={(text) => setPlayerForm({ ...playerForm, Name: text })}
                      placeholder="Enter first name"
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Surname *</Text>
                    <TextInput
                      style={styles.input}
                      value={playerForm.Surname}
                      onChangeText={(text) => setPlayerForm({ ...playerForm, Surname: text })}
                      placeholder="Enter surname"
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Country</Text>
                    <TextInput
                      style={styles.input}
                      value={playerForm.Country}
                      onChangeText={(text) => setPlayerForm({ ...playerForm, Country: text })}
                      placeholder="Enter country"
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Position *</Text>
                    <Text style={styles.inputHint}>
                      Choose one: Goalkeeper, Defense, Midfield, or Attack.
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.degreeChipRow}>
                      {PLAYER_POSITION_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          style={[
                            styles.degreeChip,
                            playerForm.Position === opt.value && styles.degreeChipActive,
                          ]}
                          onPress={() => setPlayerForm({ ...playerForm, Position: opt.value })}
                        >
                          <Text
                            style={[
                              styles.degreeChipText,
                              playerForm.Position === opt.value && styles.degreeChipTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Degree / league *</Text>
                    <Text style={styles.inputHint}>
                      Must match a team league so this player appears when you assign squads.
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.degreeChipRow}>
                      {DEGREES.map((d) => (
                        <Pressable
                          key={d.id}
                          style={[styles.degreeChip, Number(playerForm.degreeId) === d.id && styles.degreeChipActive]}
                          onPress={() => setPlayerForm({ ...playerForm, degreeId: d.id })}
                        >
                          <Text
                            style={[styles.degreeChipText, Number(playerForm.degreeId) === d.id && styles.degreeChipTextActive]}
                            numberOfLines={1}
                          >
                            {d.emoji} {d.name}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>

                  <View style={styles.inputRow}>
                    <View style={[styles.inputGroup, { flex: 1 }]}>
                      <Text style={styles.inputLabel}>Rating</Text>
                      <TextInput
                        style={styles.input}
                        value={String(playerForm.Rating ?? '')}
                        onChangeText={(text) => setPlayerForm({ ...playerForm, Rating: text })}
                        placeholder="0-10"
                        keyboardType="numeric"
                      />
                    </View>

                    <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                      <Text style={styles.inputLabel}>Goals</Text>
                      <TextInput
                        style={styles.input}
                        value={String(playerForm.Goals ?? '')}
                        onChangeText={(text) => setPlayerForm({ ...playerForm, Goals: text })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={styles.inputRow}>
                    <View style={[styles.inputGroup, { flex: 1 }]}>
                      <Text style={styles.inputLabel}>Assists</Text>
                      <TextInput
                        style={styles.input}
                        value={String(playerForm.Assists ?? '')}
                        onChangeText={(text) => setPlayerForm({ ...playerForm, Assists: text })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>

                    <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                      <Text style={styles.inputLabel}>Matches</Text>
                      <TextInput
                        style={styles.input}
                        value={String(playerForm.Matches ?? '')}
                        onChangeText={(text) => setPlayerForm({ ...playerForm, Matches: text })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.modalTitle}>Register participant (in person)</Text>
                  <Text style={styles.signupModalSubtitle}>
                    Same fields as the app sign-up flow: creates their login, user profile, team link, and player record.
                  </Text>

                  <Text style={styles.signupFieldLabel}>Full name</Text>
                  <TextInput
                    style={styles.signupInput}
                    placeholder="Legal name (used for official player records)"
                    value={playerForm.fullName}
                    onChangeText={(t) => setPlayerForm({ ...playerForm, fullName: t })}
                    autoCapitalize="words"
                  />

                  <Text style={styles.signupFieldLabel}>Display name</Text>
                  <Text style={styles.signupFieldHint}>Shown on the app dashboard and lineups (e.g. nickname)</Text>
                  <TextInput
                    style={styles.signupInput}
                    placeholder="How they appear in the app"
                    value={playerForm.displayName}
                    onChangeText={(t) => setPlayerForm({ ...playerForm, displayName: t })}
                    autoCapitalize="words"
                  />

                  <Text style={styles.signupFieldLabel}>University email</Text>
                  <TextInput
                    style={styles.signupInput}
                    placeholder="@city.ac.uk"
                    value={playerForm.email}
                    onChangeText={(t) => setPlayerForm({ ...playerForm, email: t })}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />

                  <Text style={styles.signupFieldLabel}>Account password</Text>
                  <Text style={styles.signupFieldHint}>
                    They use this only for this app — not their university email password.
                  </Text>
                  <TextInput
                    style={styles.signupInput}
                    placeholder="At least 6 characters"
                    value={playerForm.password}
                    onChangeText={(t) => setPlayerForm({ ...playerForm, password: t })}
                    secureTextEntry
                    autoCapitalize="none"
                  />

                  <Text style={styles.signupFieldLabel}>WhatsApp number</Text>
                  <Text style={styles.signupFieldHint}>Include country code (e.g. +44…)</Text>
                  <TextInput
                    style={styles.signupInput}
                    placeholder="e.g. +447700900123"
                    value={playerForm.whatsapp}
                    onChangeText={(t) => setPlayerForm({ ...playerForm, whatsapp: t })}
                    keyboardType="phone-pad"
                  />

                  <Text style={styles.signupSectionTitle}>Choose degree</Text>
                  <View style={styles.signupChipWrap}>
                    {DEGREES.map((degree) => (
                      <Pressable
                        key={degree.id}
                        style={[styles.signupChip, playerForm.degreeId === degree.id && styles.signupChipSelected]}
                        onPress={() => setPlayerForm({ ...playerForm, degreeId: degree.id })}
                      >
                        <Text
                          style={[styles.signupChipText, playerForm.degreeId === degree.id && styles.signupChipTextSelected]}
                        >
                          {degree.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.signupSectionTitle}>Choose team</Text>
                  <View style={styles.signupChipWrap}>
                    {SIGNUP_TEAM_SLOTS.map((n) => (
                      <Pressable
                        key={n}
                        style={[styles.signupChip, playerForm.teamNumber === n && styles.signupChipSelected]}
                        onPress={() => setPlayerForm({ ...playerForm, teamNumber: n })}
                      >
                        <Text style={[styles.signupChipText, playerForm.teamNumber === n && styles.signupChipTextSelected]}>
                          Team {n}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.signupSectionTitle}>League record (optional)</Text>
                  <Text style={styles.signupFieldHint}>Defaults are fine; adjust if you already have stats.</Text>

                  <Text style={styles.signupFieldLabel}>Country</Text>
                  <TextInput
                    style={styles.signupInput}
                    value={playerForm.Country}
                    onChangeText={(t) => setPlayerForm({ ...playerForm, Country: t })}
                    placeholder="e.g. ZA"
                  />

                  <Text style={styles.signupFieldLabel}>Position *</Text>
                  <Text style={styles.signupFieldHint}>
                    Goalkeeper, Defense, Midfield, or Attack.
                  </Text>
                  <View style={styles.signupChipWrap}>
                    {PLAYER_POSITION_OPTIONS.map((opt) => (
                      <Pressable
                        key={opt.value}
                        style={[
                          styles.signupChip,
                          playerForm.Position === opt.value && styles.signupChipSelected,
                        ]}
                        onPress={() => setPlayerForm({ ...playerForm, Position: opt.value })}
                      >
                        <Text
                          style={[
                            styles.signupChipText,
                            playerForm.Position === opt.value && styles.signupChipTextSelected,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.inputRow}>
                    <View style={[styles.inputGroup, { flex: 1 }]}>
                      <Text style={styles.signupFieldLabel}>Rating</Text>
                      <TextInput
                        style={styles.signupInput}
                        value={String(playerForm.Rating ?? '')}
                        onChangeText={(t) => setPlayerForm({ ...playerForm, Rating: t })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                      <Text style={styles.signupFieldLabel}>Goals</Text>
                      <TextInput
                        style={styles.signupInput}
                        value={String(playerForm.Goals ?? '')}
                        onChangeText={(t) => setPlayerForm({ ...playerForm, Goals: t })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={styles.inputRow}>
                    <View style={[styles.inputGroup, { flex: 1 }]}>
                      <Text style={styles.signupFieldLabel}>Assists</Text>
                      <TextInput
                        style={styles.signupInput}
                        value={String(playerForm.Assists ?? '')}
                        onChangeText={(t) => setPlayerForm({ ...playerForm, Assists: t })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                      <Text style={styles.signupFieldLabel}>Matches</Text>
                      <TextInput
                        style={styles.signupInput}
                        value={String(playerForm.Matches ?? '')}
                        onChangeText={(t) => setPlayerForm({ ...playerForm, Matches: t })}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <LegalConsentCheckbox
                    value={addPlayerLegalConsent}
                    onValueChange={setAddPlayerLegalConsent}
                    disabled={addPlayerSubmitting}
                    adminMode
                  />
                </>
              )}

              <View style={styles.modalButtons}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={() => {
                    setShowAddPlayerModal(false);
                    setShowEditPlayerModal(false);
                    setSelectedPlayer(null);
                    setAddPlayerSubmitting(false);
                    resetPlayerForm();
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>

                <Pressable
                  style={[styles.submitButton, showAddPlayerModal && addPlayerSubmitting && styles.submitButtonDisabled]}
                  onPress={showEditPlayerModal ? handleEditPlayer : handleAddPlayer}
                  disabled={Boolean(showAddPlayerModal && addPlayerSubmitting)}
                >
                  {showAddPlayerModal && addPlayerSubmitting ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.submitButtonText}>
                      {showEditPlayerModal ? 'Update player' : 'Create participant account'}
                    </Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Team Form Modal (Add/Edit) */}
<Modal
  visible={showAddTeamModal || showEditTeamModal}
  transparent={true}
  animationType="slide"
  onRequestClose={() => {
    setShowAddTeamModal(false);
    setShowEditTeamModal(false);
    setTeamPickerOpenSlot(null);
    setTeamPlayerSearch('');
  }}
>
  <View style={styles.modalOverlay}>
    <View style={styles.modalContent}>
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
        <Text style={styles.modalTitle}>
          {showEditTeamModal ? 'Edit Team' : 'Add New Team'}
        </Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Team Name *</Text>
          <TextInput
            style={styles.input}
            value={teamForm.Name}
            onChangeText={(text) => setTeamForm({...teamForm, Name: text})}
            placeholder="Enter team name"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Team Type</Text>
          <View style={styles.typeSelector}>
            <Pressable
              style={[styles.typeOption, teamForm.Type === 'League' && styles.typeOptionActive]}
              onPress={() => setTeamForm({ ...teamForm, Type: 'League' })}
            >
              <Text style={[styles.typeOptionText, teamForm.Type === 'League' && styles.typeOptionTextActive]}>
                League
              </Text>
            </Pressable>
            <Pressable
              style={[styles.typeOption, teamForm.Type === 'Qualifier' && styles.typeOptionActive]}
              onPress={() => setTeamForm({ ...teamForm, Type: 'Qualifier', teamNumber: null })}
            >
              <Text style={[styles.typeOptionText, teamForm.Type === 'Qualifier' && styles.typeOptionTextActive]}>
                Qualifier
              </Text>
            </Pressable>
          </View>
          {teamForm.Type === 'Qualifier' ? (
            <Text style={styles.fieldMicroHint}>
              Qualifier teams use an auto-generated id and are not tied to the eight signup slots.
            </Text>
          ) : null}
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Degree / league *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.degreeChipRow}>
            {DEGREES.map((d) => (
              <Pressable
                key={d.id}
                disabled={!!canonicalTeamEdit}
                style={[
                  styles.degreeChip,
                  Number(teamForm.leagueId) === d.id && styles.degreeChipActive,
                  canonicalTeamEdit && styles.degreeChipDisabled,
                ]}
                onPress={() => {
                  if (canonicalTeamEdit) return;
                  setTeamForm({ ...teamForm, leagueId: d.id });
                }}
              >
                <Text style={[styles.degreeChipText, Number(teamForm.leagueId) === d.id && styles.degreeChipTextActive]} numberOfLines={1}>
                  {d.emoji} {d.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {canonicalTeamEdit ? (
            <Text style={styles.canonicalSlotNote}>
              Degree and signup slot are fixed for this team (document id {selectedTeam?.id}).
            </Text>
          ) : null}
        </View>

        {teamForm.Type === 'League' ? (
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Team slot * (matches signup)</Text>
            <Text style={styles.fieldMicroHint}>
              Same as “Team 1” … “Team 8” on participant registration for this degree.
            </Text>
            {canonicalTeamEdit ? (
              <Text style={styles.canonicalSlotEmphasis}>Team {canonicalTeamEdit.teamNumber}</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.degreeChipRow}>
                {SIGNUP_TEAM_SLOTS.map((n) => (
                  <Pressable
                    key={n}
                    style={[styles.degreeChip, teamForm.teamNumber === n && styles.degreeChipActive]}
                    onPress={() => setTeamForm({ ...teamForm, teamNumber: n })}
                  >
                    <Text
                      style={[styles.degreeChipText, teamForm.teamNumber === n && styles.degreeChipTextActive]}
                      numberOfLines={1}
                    >
                      Team {n}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        ) : null}

        <Text style={styles.teamPickerHint}>
          Player slots use player ids as foreign keys. For League teams, the Firestore document id matches signup (e.g. l3-t2). Gray rows are on another team. Players with no team show in full color with a red “Free agent” label.
        </Text>

        {/* Player Selection Slots (inline list — avoids nested Modal bugs) */}
        {TEAM_SLOTS.map((slot) => {
          const playerKey = slot.key;
          const isOpen = teamPickerOpenSlot === playerKey;
          const idsUsedElsewhere = TEAM_SLOTS.filter((s) => s.key !== playerKey)
            .map((s) => teamForm[s.key])
            .filter(Boolean);
          const listData = playersForTeamPicker
            .filter((p) => !idsUsedElsewhere.includes(p.id) || p.id === teamForm[playerKey])
            .filter((player) => {
              const hay = `${player.Name || ''} ${player.Surname || ''} ${player.displayName || ''}`.toLowerCase();
              return hay.includes(teamPlayerSearch.toLowerCase());
            });

          return (
            <View key={playerKey} style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Select {slot.label} (Optional)
              </Text>
              <Pressable
                style={styles.playerSelector}
                onPress={() => {
                  setTeamPickerOpenSlot(isOpen ? null : playerKey);
                  setTeamPlayerSearch('');
                }}
              >
                <Text style={styles.playerSelectorText}>
                  {getPlayerDisplayName(teamForm[playerKey]) || `Select ${slot.label}`}
                </Text>
                <Text style={styles.dropdownArrow}>{isOpen ? '▲' : '▼'}</Text>
              </Pressable>

              {teamForm[playerKey] ? (
                <Pressable
                  style={styles.clearPlayerButton}
                  onPress={() => setTeamForm({ ...teamForm, [playerKey]: '' })}
                >
                  <Text style={styles.clearPlayerText}>Clear</Text>
                </Pressable>
              ) : null}

              {isOpen ? (
                <View style={styles.inlinePickerWrap}>
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search players..."
                    value={teamPlayerSearch}
                    onChangeText={setTeamPlayerSearch}
                  />
                  <ScrollView
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    style={styles.inlinePickerList}
                  >
                    {listData.length === 0 ? (
                      <Text style={styles.emptyPickerText}>
                        No players for this degree. Add players with the correct degree, or use participant signups.
                      </Text>
                    ) : (
                      listData.map((item) => {
                        const muted = isPlayerRosteredElsewhere(item);
                        const freeAgent = !resolvePlayerTeamId(item);
                        const subMain = `${item.Position || 'No position'} • Rating: ${item.Rating || 0}`;
                        const subExtra = muted
                          ? ` · On: ${rosteredTeamNameForPlayer(item)}`
                          : '';
                        return (
                          <Pressable
                            key={item.id}
                            style={[
                              styles.pickerItem,
                              muted && styles.pickerItemRostered,
                              freeAgent && styles.pickerItemFreeAgent,
                            ]}
                            onPress={() => {
                              setTeamForm((prev) => ({ ...prev, [playerKey]: item.id }));
                              setTeamPickerOpenSlot(null);
                              setTeamPlayerSearch('');
                            }}
                          >
                          <Text
                            style={[
                              styles.pickerItemText,
                              muted && styles.pickerItemTextMuted,
                              freeAgent && styles.pickerItemTextFreeAgent,
                            ]}
                          >
                            {formatPlayerListName(item)}
                          </Text>
                            <Text style={[styles.pickerItemSubtext, muted && styles.pickerItemSubtextMuted]}>
                              {subMain}
                              {subExtra}
                            </Text>
                            {freeAgent ? (
                              <Text style={styles.pickerFreeAgentLabel}>Free agent</Text>
                            ) : null}
                          </Pressable>
                        );
                      })
                    )}
                  </ScrollView>
                </View>
              ) : null}
            </View>
          );
        })}

        <View style={styles.modalButtons}>
          <Pressable 
            style={styles.cancelButton}
            onPress={() => {
              setShowAddTeamModal(false);
              setShowEditTeamModal(false);
              setTeamPickerOpenSlot(null);
              setTeamPlayerSearch('');
              setSelectedTeam(null);
              resetTeamForm();
            }}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </Pressable>
          
          <Pressable 
            style={styles.submitButton}
            onPress={showEditTeamModal ? handleEditTeam : handleAddTeam}
          >
            <Text style={styles.submitButtonText}>
              {showEditTeamModal ? 'Update' : 'Add'} Team
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  </View>
</Modal>

      {/* Manage Players Modal */}
      <Modal
        visible={showManagePlayersModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowManagePlayersModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, styles.largeModal]}>
            <Text style={styles.modalTitle}>Manage Players</Text>
            
            <TextInput
              style={styles.searchInput}
              placeholder="Search players..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            <Text style={styles.managePlayersFilterLabel}>Degree</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.degreeChipRow}
            >
              <Pressable
                style={[
                  styles.degreeChip,
                  managePlayersDegreeFilter === null && styles.degreeChipActive,
                ]}
                onPress={() => setManagePlayersDegreeFilter(null)}
              >
                <Text
                  style={[
                    styles.degreeChipText,
                    managePlayersDegreeFilter === null && styles.degreeChipTextActive,
                  ]}
                >
                  All
                </Text>
              </Pressable>
              {DEGREES.map((d) => (
                <Pressable
                  key={d.id}
                  style={[
                    styles.degreeChip,
                    managePlayersDegreeFilter === d.id && styles.degreeChipActive,
                  ]}
                  onPress={() => setManagePlayersDegreeFilter(d.id)}
                >
                  <Text
                    style={[
                      styles.degreeChipText,
                      managePlayersDegreeFilter === d.id && styles.degreeChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {d.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <FlatList
              data={filteredPlayers}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <View style={styles.listItem}>
                  {item.photoURL ? (
                    <Image source={{ uri: item.photoURL }} style={styles.playerRowThumb} />
                  ) : (
                    <View style={styles.playerRowThumbPlaceholder}>
                      <Text style={styles.playerRowThumbText}>
                        {playerInitialsFromRow(item)}
                      </Text>
                    </View>
                  )}
                  <View style={styles.listItemInfo}>
                    <Text style={styles.listItemTitle}>
                      {formatPlayerListName(item)}
                    </Text>
                    <Text style={styles.listItemSubtitle}>
                      {item.Position || 'No position'} • Rating: {item.Rating || 0}
                    </Text>
                  </View>
                  <View style={styles.listItemActions}>
                    <Pressable
                      style={styles.photoButton}
                      onPress={() => promptPlayerPhoto(item)}
                      disabled={photoUploadingId === item.id}
                    >
                      {photoUploadingId === item.id ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Text style={styles.photoButtonText}>📷</Text>
                      )}
                    </Pressable>
                    <Pressable
                      style={styles.editButton}
                      onPress={() => {
                        setShowManagePlayersModal(false);
                        openEditPlayerModal(item);
                      }}
                    >
                      <Text style={styles.editButtonText}>✏️</Text>
                    </Pressable>
                    <Pressable
                      style={styles.deleteButton}
                      onPress={() => handleDeletePlayer(item)}
                    >
                      <Text style={styles.deleteButtonText}>🗑️</Text>
                    </Pressable>
                  </View>
                </View>
              )}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No players found</Text>
              }
              style={styles.listContainer}
            />

            <Pressable 
              style={styles.closeButton}
              onPress={() => {
                setShowManagePlayersModal(false);
                setSearchQuery('');
                setManagePlayersDegreeFilter(null);
              }}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Manage Teams Modal */}

    {/* Manage Teams Modal - Debug Version */}
{/* Manage Teams Modal - Working Version */}
<Modal
  visible={showManageTeamsModal}
  transparent={true}
  animationType="slide"
  onRequestClose={() => {
    setShowManageTeamsModal(false);
    setManageTeamsDegreeFilter(null);
  }}
>
  <View style={styles.modalOverlay}>
    <View style={[styles.modalContent, styles.largeModal]}>
      <Text style={styles.modalTitle}>Manage Teams</Text>
      
      <TextInput
        style={styles.searchInput}
        placeholder="Search teams..."
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      <Text style={styles.managePlayersFilterLabel}>Degree</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.degreeChipRow}>
        <Pressable
          style={[styles.degreeChip, manageTeamsDegreeFilter === null && styles.degreeChipActive]}
          onPress={() => setManageTeamsDegreeFilter(null)}
        >
          <Text
            style={[styles.degreeChipText, manageTeamsDegreeFilter === null && styles.degreeChipTextActive]}
          >
            All
          </Text>
        </Pressable>
        {DEGREES.map((d) => (
          <Pressable
            key={d.id}
            style={[styles.degreeChip, manageTeamsDegreeFilter === d.id && styles.degreeChipActive]}
            onPress={() => setManageTeamsDegreeFilter(d.id)}
          >
            <Text
              style={[styles.degreeChipText, manageTeamsDegreeFilter === d.id && styles.degreeChipTextActive]}
              numberOfLines={1}
            >
              {d.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <FlatList
        data={filteredTeams}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const canonical = parseCanonicalTeamId(item.id);
          const slotNum =
            canonical?.teamNumber ??
            (item.teamNumber != null && item.teamNumber !== '' ? Number(item.teamNumber) : null);
          return (
          <View style={styles.listItem}>
            <View style={styles.listItemInfo}>
              <Text style={styles.listItemTitle}>{String(item.Name || 'Unnamed Team')}</Text>
              <Text style={styles.listItemSubtitle}>
                {slotNum != null && !Number.isNaN(slotNum) ? (
                  <Text style={{ color: '#E23F44', fontWeight: '700', fontSize: 13 }}>Team {slotNum} · </Text>
                ) : null}
                {(getPlayerDisplayName(item?.lineup?.GK || item.Player1) || 'No GK')} · {(getPlayerDisplayName(item?.lineup?.CF || item.Player6) || 'No CF')}
              </Text>
            </View>
            <View style={styles.listItemActions}>
              <Pressable
                style={styles.editButton}
                onPress={() => {
                  setShowManageTeamsModal(false);
                  openEditTeamModal(item);
                }}
              >
                <Text style={styles.editButtonText}>✏️</Text>
              </Pressable>
              <Pressable
                style={styles.deleteButton}
                onPress={() => handleDeleteTeam(item)}
              >
                <Text style={styles.deleteButtonText}>🗑️</Text>
              </Pressable>
            </View>
          </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No teams found</Text>
        }
        style={styles.listContainer}
      />

      <Pressable 
        style={styles.closeButton}
        onPress={() => {
          setShowManageTeamsModal(false);
          setSearchQuery('');
          setManageTeamsDegreeFilter(null);
        }}
      >
        <Text style={styles.closeButtonText}>Close</Text>
      </Pressable>
    </View>
  </View>
</Modal>

      <Modal
        visible={showManageMatchesModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowManageMatchesModal(false);
          setMatchListSearch('');
          setManageMatchesDegreeFilter(null);
          setManageMatchesStatusFilter(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              styles.largeModal,
              styles.manageMatchesModalShell,
              { height: MANAGE_MATCHES_MODAL_HEIGHT },
            ]}
          >
            <View style={styles.manageMatchesModalHeader}>
              <Text style={styles.modalTitle}>Manage Matches</Text>
              <Text style={styles.hintMuted}>
                Tap a match to edit. Use the trash icon to delete — finished matches will roll back team league totals.
              </Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Search by team or league..."
                value={matchListSearch}
                onChangeText={setMatchListSearch}
              />

              <Text style={styles.managePlayersFilterLabel}>Degree</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.manageMatchesChipScroll}
                contentContainerStyle={styles.degreeChipRow}
              >
                <Pressable
                  style={[styles.degreeChip, manageMatchesDegreeFilter === null && styles.degreeChipActive]}
                  onPress={() => setManageMatchesDegreeFilter(null)}
                >
                  <Text
                    style={[styles.degreeChipText, manageMatchesDegreeFilter === null && styles.degreeChipTextActive]}
                  >
                    All
                  </Text>
                </Pressable>
                {DEGREES.map((d) => (
                  <Pressable
                    key={d.id}
                    style={[styles.degreeChip, manageMatchesDegreeFilter === d.id && styles.degreeChipActive]}
                    onPress={() => setManageMatchesDegreeFilter(d.id)}
                  >
                    <Text
                      style={[styles.degreeChipText, manageMatchesDegreeFilter === d.id && styles.degreeChipTextActive]}
                      numberOfLines={1}
                    >
                      {d.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.managePlayersFilterLabel}>Status</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.manageMatchesChipScroll}
                contentContainerStyle={styles.degreeChipRow}
              >
                <Pressable
                  style={[styles.degreeChip, manageMatchesStatusFilter === null && styles.degreeChipActive]}
                  onPress={() => setManageMatchesStatusFilter(null)}
                >
                  <Text
                    style={[styles.degreeChipText, manageMatchesStatusFilter === null && styles.degreeChipTextActive]}
                  >
                    All
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.degreeChip, manageMatchesStatusFilter === 'upcoming' && styles.degreeChipActive]}
                  onPress={() => setManageMatchesStatusFilter('upcoming')}
                >
                  <Text
                    style={[styles.degreeChipText, manageMatchesStatusFilter === 'upcoming' && styles.degreeChipTextActive]}
                  >
                    Upcoming
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.degreeChip, manageMatchesStatusFilter === 'finished' && styles.degreeChipActive]}
                  onPress={() => setManageMatchesStatusFilter('finished')}
                >
                  <Text
                    style={[styles.degreeChipText, manageMatchesStatusFilter === 'finished' && styles.degreeChipTextActive]}
                  >
                    Finished
                  </Text>
                </Pressable>
              </ScrollView>
            </View>

            <FlatList
              data={filteredMatchesList}
              keyExtractor={(item) => item.id}
              style={styles.manageMatchesList}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const ms = matchDateToMs(item.matchDate);
                const when = ms
                  ? new Date(ms).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })
                  : '—';
                const st = item.status || 'upcoming';
                const hasScores =
                  item.homeScore != null &&
                  item.awayScore != null &&
                  !Number.isNaN(Number(item.homeScore)) &&
                  !Number.isNaN(Number(item.awayScore));
                const scoreLine = hasScores ? `${item.homeScore} – ${item.awayScore}` : st === 'upcoming' ? 'Scheduled' : '—';
                const life = st === 'upcoming' && !isMatchFeatured(item) ? 'Upcoming' : 'Finished';
                const onHome = isMatchFeatured(item) ? ' · On home' : '';
                return (
                  <View style={styles.listItem}>
                    <Pressable
                      style={({ pressed }) => [styles.listItemPressable, pressed && { opacity: 0.88 }]}
                      onPress={() => openEditMatchModal(item)}
                    >
                      <View style={styles.listItemInfo}>
                        <Text style={styles.listItemTitle} numberOfLines={2}>
                          {item.homeTeamName || 'Home'} vs {item.awayTeamName || 'Away'}
                        </Text>
                        <Text style={styles.listItemSubtitle}>
                          {degreeName(item.leagueId)} · {when} · {scoreLine} · {life}
                          {onHome}
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.listItemActions}>
                      <Pressable
                        style={styles.deleteButton}
                        onPress={() => handleDeleteMatch(item)}
                        accessibilityLabel="Delete match"
                      >
                        <Text style={styles.deleteButtonText}>🗑️</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              }}
              ListEmptyComponent={<Text style={styles.emptyText}>No matches yet</Text>}
            />
            <View style={styles.manageMatchesModalFooter}>
              <Pressable
                style={styles.closeButton}
                onPress={() => {
                  setShowManageMatchesModal(false);
                  setMatchListSearch('');
                  setManageMatchesDegreeFilter(null);
                  setManageMatchesStatusFilter(null);
                }}
              >
                <Text style={styles.closeButtonText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showAddMatchModal || showEditMatchModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowAddMatchModal(false);
          setShowEditMatchModal(false);
          setSelectedMatch(null);
          resetMatchForm();
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, styles.largeModal]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>{showEditMatchModal ? 'Edit Match' : 'Add Match'}</Text>

              <Text style={styles.inputLabel}>Degree</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.degreeChipRow}>
                {DEGREES.map((d) => (
                  <Pressable
                    key={d.id}
                    style={[styles.degreeChip, Number(matchForm.leagueId) === d.id && styles.degreeChipActive]}
                    onPress={() =>
                      setMatchForm((prev) => ({
                        ...prev,
                        leagueId: d.id,
                        homeTeamId: '',
                        awayTeamId: '',
                      }))
                    }
                  >
                    <Text
                      style={[styles.degreeChipText, Number(matchForm.leagueId) === d.id && styles.degreeChipTextActive]}
                      numberOfLines={1}
                    >
                      {d.emoji} {d.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.inputLabel}>Home team</Text>
              <View style={styles.teamPickList}>
                {teamsInSelectedLeague.length === 0 ? (
                  <Text style={styles.hintMuted}>
                    {`No teams for this degree. Set each team's degree in Add Team or Manage Teams (Computer Science = 3).`}
                  </Text>
                ) : (
                  teamsInSelectedLeague.map((t) => (
                    <Pressable
                      key={`h-${t.id}`}
                      style={[styles.teamPickRow, matchForm.homeTeamId === t.id && styles.teamPickRowActive]}
                      onPress={() => setMatchForm((prev) => ({ ...prev, homeTeamId: t.id }))}
                    >
                      <Text style={styles.teamPickText}>{t.Name || 'Unnamed'}</Text>
                    </Pressable>
                  ))
                )}
              </View>

              <Text style={styles.inputLabel}>Away team</Text>
              <View style={styles.teamPickList}>
                {teamsInSelectedLeague.length === 0 ? null : (
                  teamsInSelectedLeague.map((t) => (
                    <Pressable
                      key={`a-${t.id}`}
                      style={[styles.teamPickRow, matchForm.awayTeamId === t.id && styles.teamPickRowActive]}
                      onPress={() => setMatchForm((prev) => ({ ...prev, awayTeamId: t.id }))}
                    >
                      <Text style={styles.teamPickText}>{t.Name || 'Unnamed'}</Text>
                    </Pressable>
                  ))
                )}
              </View>

              <Text style={styles.inputLabel}>Match</Text>
              <View style={styles.statusRow}>
                {['upcoming', 'finished'].map((s) => (
                  <Pressable
                    key={s}
                    style={[styles.statusChip, matchForm.status === s && styles.statusChipActive]}
                    onPress={() => setMatchForm((prev) => ({ ...prev, status: s }))}
                  >
                    <Text style={[styles.statusChipText, matchForm.status === s && styles.statusChipTextActive]}>
                      {s === 'finished' ? 'Finished' : 'Upcoming'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.featuredToggleRow}>
                <View style={styles.featuredToggleTextCol}>
                  <Text style={styles.inputLabel}>Show on home (Featured)</Text>
                  <Text style={styles.inputHint}>
                    Pin this match on the app home screen. You can turn this on for Finished or Upcoming — pick status
                    above.
                  </Text>
                </View>
                <Switch
                  value={Boolean(matchForm.featured)}
                  onValueChange={(v) => setMatchForm((prev) => ({ ...prev, featured: v }))}
                  trackColor={{ false: '#D1D5DB', true: '#FCA5A5' }}
                  thumbColor={matchForm.featured ? '#E23F44' : '#F3F4F6'}
                />
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home goals</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeScore}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeScore: text }))}
                    keyboardType="number-pad"
                    placeholder="0"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away goals</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayScore}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayScore: text }))}
                    keyboardType="number-pad"
                    placeholder="0"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home saves</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeSaves}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeSaves: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away saves</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awaySaves}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awaySaves: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home fouls</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeFouls}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeFouls: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away fouls</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayFouls}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayFouls: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Team stats (optional)</Text>
              <Text style={styles.hintMuted}>
                Shown on the match screen under squads. Possession is a percentage (e.g. 54 vs 46). Fewer fouls and
                cards are highlighted as better.
              </Text>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home shots</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeShots}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeShots: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away shots</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayShots}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayShots: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home shots on target</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeShotsOnTarget}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeShotsOnTarget: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away shots on target</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayShotsOnTarget}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayShotsOnTarget: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home possession %</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homePossession}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homePossession: text }))}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away possession %</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayPossession}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayPossession: text }))}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home passes</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homePasses}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homePasses: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away passes</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayPasses}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayPasses: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home yellow cards</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeYellowCards}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeYellowCards: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away yellow cards</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayYellowCards}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayYellowCards: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Home red cards</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.homeRedCards}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, homeRedCards: text }))}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Away red cards</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.awayRedCards}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, awayRedCards: text }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Goal scorers (home) — one per line, optional minute: Name (23)</Text>
                <TextInput
                  style={[styles.input, styles.multiline]}
                  multiline
                  value={matchForm.goalScorersHome}
                  onChangeText={(text) => setMatchForm((prev) => ({ ...prev, goalScorersHome: text }))}
                  placeholder={'Jamie Smith (12)\nAlex Lee (67)'}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Goal scorers (away)</Text>
                <TextInput
                  style={[styles.input, styles.multiline]}
                  multiline
                  value={matchForm.goalScorersAway}
                  onChangeText={(text) => setMatchForm((prev) => ({ ...prev, goalScorersAway: text }))}
                  placeholder={'Sam Jones (54)'}
                />
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.matchDate}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, matchDate: text }))}
                    placeholder="2026-04-09"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 10 }]}>
                  <Text style={styles.inputLabel}>Time (24h)</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.matchTime}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, matchTime: text }))}
                    placeholder="15:30"
                  />
                </View>
              </View>

              {matchForm.featured && matchForm.status === 'finished' ? (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Match minute (e.g. 67)</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.liveMinute}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, liveMinute: text }))}
                    placeholder="Shown on home for featured finished matches"
                    keyboardType="number-pad"
                  />
                </View>
              ) : null}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  YouTube URL (optional) — home screen highlight for this match when it is featured
                </Text>
                <Text style={styles.inputHint}>
                  Paste a full link (youtube.com or youtu.be) or an 11-character video id. Update when you feature a
                  different match.
                </Text>
                <TextInput
                  style={styles.input}
                  value={matchForm.youtubeUrl}
                  onChangeText={(text) => setMatchForm((prev) => ({ ...prev, youtubeUrl: text }))}
                  placeholder="https://www.youtube.com/watch?v=…"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Match notes title (optional)</Text>
                <Text style={styles.inputHint}>
                  Shown as the heading on the match screen and home (featured). If empty, the default heading Match
                  notes is used when there is a description.
                </Text>
                <TextInput
                  style={styles.input}
                  value={matchForm.notesTitle}
                  onChangeText={(text) => setMatchForm((prev) => ({ ...prev, notesTitle: text }))}
                  placeholder="e.g. Turning point in the second half"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Match notes — short description (optional)</Text>
                <Text style={styles.inputHint}>Shown under the title on the match screen and on the home feed.</Text>
                <TextInput
                  style={[styles.input, styles.multiline, { minHeight: 100 }]}
                  multiline
                  value={matchForm.description}
                  onChangeText={(text) => setMatchForm((prev) => ({ ...prev, description: text }))}
                  placeholder="e.g. End-to-end first half; turning point after the red card; winner in stoppage time."
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.modalButtons}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={() => {
                    setShowAddMatchModal(false);
                    setShowEditMatchModal(false);
                    setSelectedMatch(null);
                    resetMatchForm();
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={styles.submitButton}
                  onPress={showEditMatchModal ? handleEditMatch : handleAddMatch}
                >
                  <Text style={styles.submitButtonText}>
                    {showEditMatchModal ? 'Update match' : 'Save match'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

export default AdminDashboard;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  addCard: {
    borderWidth: 2,
    borderColor: '#E8F5E9',
  },
  manageCard: {
    borderWidth: 2,
    borderColor: '#FFF3E0',
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  manageIcon: {
    backgroundColor: '#FFF3E0',
  },
  actionEmoji: {
    fontSize: 22,
  },
  actionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 4,
    textAlign: 'center',
    width: '100%',
  },
  actionDescription: {
    fontSize: 12,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 25,
    width: '90%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  largeModal: {
    maxHeight: '90%',
    maxWidth: 500,
  },
  manageMatchesModalShell: {
    flexDirection: 'column',
  },
  manageMatchesModalHeader: {
    flexShrink: 0,
  },
  /** Horizontal chip rows must not collapse when FlatList flexes (fixes clipped filter UI). */
  manageMatchesChipScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  manageMatchesList: {
    flex: 1,
    minHeight: 0,
  },
  manageMatchesModalFooter: {
    flexShrink: 0,
    paddingTop: 4,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 20,
    textAlign: 'center',
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#F8F9FA',
    marginBottom: 15,
  },
  managePlayersFilterLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  listContainer: {
    maxHeight: 400,
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  playerRowThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 10,
    backgroundColor: '#E5E7EB',
  },
  playerRowThumbPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 10,
    backgroundColor: '#3498DB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playerRowThumbText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  listItemPressable: {
    flex: 1,
    minWidth: 0,
  },
  listItemInfo: {
    flex: 1,
  },
  listItemTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 4,
  },
  listItemSubtitle: {
    fontSize: 14,
    color: '#7F8C8D',
  },
  listItemActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  photoButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#27AE60',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoButtonText: {
    fontSize: 18,
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#3498DB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editButtonText: {
    fontSize: 18,
  },
  deleteButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#E74C3C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 18,
  },
  emptyText: {
    textAlign: 'center',
    color: '#7F8C8D',
    fontSize: 16,
    marginVertical: 20,
  },
  inputGroup: {
    marginBottom: 15,
  },
  inputRow: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  inputLabel: {
    fontSize: 14,
    color: '#7F8C8D',
    marginBottom: 5,
  },
  inputHint: {
    fontSize: 12,
    color: '#95A5A6',
    marginBottom: 8,
    lineHeight: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#F8F9FA',
  },
  typeSelector: {
    flexDirection: 'row',
    gap: 10,
  },
  typeOption: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    alignItems: 'center',
  },
  typeOptionActive: {
    backgroundColor: '#E23F44',
    borderColor: '#E23F44',
  },
  typeOptionText: {
    fontSize: 14,
    color: '#7F8C8D',
    fontWeight: '600',
  },
  typeOptionTextActive: {
    color: 'white',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  cancelButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginRight: 10,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  submitButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    backgroundColor: '#E23F44',
    marginLeft: 10,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
  signupModalSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
    lineHeight: 20,
  },
  signupFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
  },
  signupFieldHint: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 6,
    lineHeight: 16,
  },
  signupInput: {
    height: 50,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    marginBottom: 14,
    paddingHorizontal: 14,
    backgroundColor: '#F9FAFB',
    fontSize: 15,
    color: '#111827',
  },
  signupSectionTitle: {
    marginTop: 8,
    marginBottom: 8,
    color: '#374151',
    fontWeight: '700',
    fontSize: 14,
  },
  signupChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  signupChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  signupChipSelected: {
    borderColor: '#E23F44',
    backgroundColor: '#FEE2E2',
  },
  signupChipText: {
    color: '#4B5563',
    fontSize: 13,
    fontWeight: '600',
  },
  signupChipTextSelected: {
    color: '#B91C1C',
  },
  closeButton: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  loadingText: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  errorText: {
    fontSize: 18,
    color: '#E74C3C',
    fontWeight: '600',
  },
  header: {
    backgroundColor: '#2C3E50',
    paddingTop: 56,
    paddingHorizontal: 16,
    paddingBottom: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerContent: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 8,
    maxWidth: '44%',
  },
  logoutButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  logoutButtonPressed: {
    opacity: 0.88,
  },
  logoutButtonText: {
    color: '#ECF0F1',
    fontSize: 13,
    fontWeight: '600',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#BDC3C7',
  },
  userBadge: {
    backgroundColor: '#E74C3C',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  userBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingTop: 20,
    paddingBottom: 8,
    justifyContent: 'space-between',
    gap: 6,
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginHorizontal: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statNumberWrap: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 6,
    minWidth: 36,
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#E23F44',
  },
  statLabel: {
    fontSize: 11,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 12,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionCard: {
    backgroundColor: 'white',
    borderRadius: 14,
    padding: 14,
    width: '48%',
    maxWidth: '48%',
    minWidth: 0,
    marginBottom: 12,
    alignItems: 'center',
  },
  dropdownContainer: {
  maxHeight: 150,
  borderWidth: 1,
  borderColor: '#E0E0E0',
  borderRadius: 10,
  backgroundColor: '#F8F9FA',
},
playerOption: {
  padding: 12,
  borderBottomWidth: 1,
  borderBottomColor: '#E0E0E0',
},
playerOptionSelected: {
  backgroundColor: '#E23F44',
},
playerOptionText: {
  fontSize: 16,
  color: '#2C3E50',
},
playerOptionTextSelected: {
  color: 'white',
  fontWeight: '600',
},
playerSelector: {
  borderWidth: 1,
  borderColor: '#E0E0E0',
  borderRadius: 10,
  paddingHorizontal: 15,
  paddingVertical: 12,
  backgroundColor: '#F8F9FA',
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
},
playerSelectorText: {
  fontSize: 16,
  color: '#2C3E50',
},
dropdownArrow: {
  fontSize: 12,
  color: '#7F8C8D',
},
pickerOverlay: {
  flex: 1,
  backgroundColor: 'rgba(0, 0, 0, 0.5)',
  justifyContent: 'center',
  alignItems: 'center',
},
pickerContainer: {
  backgroundColor: 'white',
  borderRadius: 15,
  width: '80%',
  maxHeight: '60%',
  padding: 20,
},
pickerTitle: {
  fontSize: 18,
  fontWeight: 'bold',
  color: '#2C3E50',
  marginBottom: 15,
  textAlign: 'center',
},
pickerItem: {
  paddingVertical: 15,
  paddingHorizontal: 10,
  borderBottomWidth: 1,
  borderBottomColor: '#F0F0F0',
},
pickerItemRostered: {
  backgroundColor: '#EEF0F2',
  opacity: 0.92,
},
pickerItemFreeAgent: {
  backgroundColor: '#FFFFFF',
  borderLeftWidth: 3,
  borderLeftColor: '#DC2626',
  opacity: 1,
},
pickerItemText: {
  fontSize: 16,
  color: '#2C3E50',
},
pickerItemTextMuted: {
  color: '#6B7280',
},
pickerItemTextFreeAgent: {
  color: '#0F172A',
  fontWeight: '700',
},
pickerFreeAgentLabel: {
  marginTop: 6,
  fontSize: 13,
  fontWeight: '700',
  color: '#DC2626',
  letterSpacing: 0.2,
},
pickerCancelButton: {
  marginTop: 15,
  padding: 12,
  backgroundColor: '#E74C3C',
  borderRadius: 8,
  alignItems: 'center',
},
pickerCancelText: {
  color: 'white',
  fontSize: 16,
  fontWeight: '600',
},
pickerItemSubtext: {
  fontSize: 14,
  color: '#7F8C8D',
  marginTop: 2,
},
pickerItemSubtextMuted: {
  color: '#94A3B8',
},
emptyPickerText: {
  textAlign: 'center',
  color: '#7F8C8D',
  fontSize: 16,
  padding: 20,
},
clearPlayerButton: {
  marginTop: 5,
  alignSelf: 'flex-end',
  paddingHorizontal: 8,
  paddingVertical: 4,
  backgroundColor: '#E74C3C',
  borderRadius: 4,
},
clearPlayerText: {
  color: 'white',
  fontSize: 12,
},
  degreeChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    marginBottom: 8,
  },
  degreeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: '#F8F9FA',
    marginRight: 8,
  },
  degreeChipActive: {
    backgroundColor: '#E23F44',
    borderColor: '#E23F44',
  },
  degreeChipText: {
    fontSize: 13,
    color: '#7F8C8D',
    fontWeight: '600',
    maxWidth: 200,
  },
  degreeChipTextActive: {
    color: 'white',
  },
  degreeChipDisabled: {
    opacity: 0.55,
  },
  fieldMicroHint: {
    fontSize: 12,
    color: '#95A5A6',
    marginTop: 6,
    lineHeight: 16,
  },
  canonicalSlotNote: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 8,
    lineHeight: 16,
  },
  canonicalSlotEmphasis: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E23F44',
    marginTop: 6,
  },
  teamPickList: {
    marginBottom: 12,
    maxHeight: 140,
  },
  teamPickRow: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginBottom: 8,
    backgroundColor: '#F8F9FA',
  },
  teamPickRowActive: {
    borderColor: '#E23F44',
    backgroundColor: '#FFF5F5',
  },
  teamPickText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2C3E50',
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  featuredToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    paddingVertical: 4,
  },
  featuredToggleTextCol: {
    flex: 1,
    minWidth: 0,
  },
  statusChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: '#F8F9FA',
  },
  statusChipActive: {
    backgroundColor: '#E23F44',
    borderColor: '#E23F44',
  },
  statusChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#7F8C8D',
  },
  statusChipTextActive: {
    color: 'white',
  },
  multiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  hintMuted: {
    fontSize: 13,
    color: '#95A5A6',
    marginBottom: 8,
    lineHeight: 18,
  },
  teamPickerHint: {
    fontSize: 12,
    color: '#95A5A6',
    marginBottom: 12,
    lineHeight: 16,
  },
  inlinePickerWrap: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FAFAFA',
  },
  inlinePickerList: {
    maxHeight: 200,
  },
  
});