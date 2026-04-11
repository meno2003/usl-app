import { StyleSheet, Text, View, ScrollView, Pressable, Modal, TextInput, Alert, FlatList, ActivityIndicator, Image } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { useState, useEffect, useMemo } from 'react'
import { auth, db } from '../../../FirebaseConfig'
import { collection, addDoc, setDoc, onSnapshot, doc, updateDoc, deleteDoc, getDoc, getDocs, increment, query, where, writeBatch } from 'firebase/firestore'
import { useRouter } from 'expo-router'
import { DEGREES, degreeName } from '../../../lib/degrees'
import { formatPlayerListName, playerInitialsFromRow } from '../../../lib/playerDisplayName'
import { parseGoalLines, matchDateToMs } from '../../../lib/matches'
import { deleteDegreePlayerMirror, resolveDegreeId, upsertDegreePlayer } from '../../../lib/degreePlayers'
import { uploadPlayerProfilePhoto } from '../../../lib/playerPhotoUpload'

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

function parseCanonicalTeamId(teamId) {
  const m = String(teamId || '').match(/^l([1-8])-t([1-8])$/);
  if (!m) return null;
  return { leagueId: Number(m[1]), teamNumber: Number(m[2]) };
}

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

function accumulateFinishedMatchNet(net, homeTeamId, awayTeamId, homeScore, awayScore, sign) {
  const sh = sideStatsFromResult(true, homeScore, awayScore);
  const sa = sideStatsFromResult(false, homeScore, awayScore);
  if (!sh || !sa) return;
  addStatsToNet(net, homeTeamId, sh, sign);
  addStatsToNet(net, awayTeamId, sa, sign);
}

function matchWasFinishedWithScores(m) {
  const st = m?.status || '';
  if (st !== 'finished') return false;
  const hs = Number(m?.homeScore);
  const as = Number(m?.awayScore);
  return Number.isFinite(hs) && Number.isFinite(as);
}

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
  /** Inline team slot picker (nested Modals break on some devices). */
  const [teamPickerOpenSlot, setTeamPickerOpenSlot] = useState(null);
  const [teamPlayerSearch, setTeamPlayerSearch] = useState('');
  const [photoUploadingId, setPhotoUploadingId] = useState(null);


  
  const [stats, setStats] = useState({
    totalPlayers: 0,
    totalTeams: 0,
    totalMatches: 0,
    pendingActions: 0
  });

  // Form states for adding player
  const [playerForm, setPlayerForm] = useState({
    Name: '',
    Surname: '',
    Country: '',
    Position: '',
    /** 1–8, aligned with `DEGREES` / `Teams.leagueId` / `DegreePlayers` */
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
      goalScorersHome: '',
      goalScorersAway: '',
      status: 'finished',
      matchDate: date,
      matchTime: time,
      liveMinute: '',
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
    const q = matchListSearch.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter((m) => {
      const blob = `${m.homeTeamName || ''} ${m.awayTeamName || ''} ${m.leagueName || ''} ${degreeName(m.leagueId)}`.toLowerCase();
      return blob.includes(q);
    });
  }, [matches, matchListSearch]);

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

  /** True if player has a team and it is not the team currently being edited (add team → anyone with teamId is muted). */
  const isPlayerRosteredElsewhere = (p) => {
    const raw = p?.teamId;
    if (raw == null || String(raw).trim() === '') return false;
    if (selectedTeam?.id && String(raw) === String(selectedTeam.id)) return false;
    return true;
  };

  const rosteredTeamNameForPlayer = (p) => {
    const raw = p?.teamId;
    if (raw == null || String(raw).trim() === '') return '';
    const t = teams.find((x) => String(x.id) === String(raw));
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
    if (!playerForm.Name || !playerForm.Surname) {
      Alert.alert('Error', 'Name and Surname are required');
      return;
    }

    const degreeId = playerForm.degreeId != null ? Number(playerForm.degreeId) : null;
    if (!Number.isFinite(degreeId) || degreeId < 1 || degreeId > 8) {
      Alert.alert('Error', 'Please select one of the 8 degrees (same leagues as Manage Teams).');
      return;
    }

    try {
      const payload = {
        Name: playerForm.Name,
        Surname: playerForm.Surname,
        Country: playerForm.Country,
        Position: playerForm.Position,
        degreeId,
        Degree: degreeName(degreeId),
        Rating: Number(playerForm.Rating) || 0,
        Goals: Number(playerForm.Goals) || 0,
        Assists: Number(playerForm.Assists) || 0,
        Matches: Number(playerForm.Matches) || 0,
        createdAt: new Date().toISOString(),
        totalRatingPoints: 0,
        ratingCount: 0,
        userRatings: {}
      };
      const created = await addDoc(collection(db, 'Players'), payload);
      await upsertDegreePlayer(created.id, payload);

      Alert.alert('Success', 'Player added successfully');
      setShowAddPlayerModal(false);
      resetPlayerForm();
    } catch (error) {
      console.error('Error adding player:', error);
      Alert.alert('Error', 'Failed to add player');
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
      Name: player.Name || '',
      Surname: player.Surname || '',
      Country: player.Country || '',
      Position: player.Position || '',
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
      goalScorersHome: '',
      goalScorersAway: '',
      status: 'finished',
      matchDate: date,
      matchTime: time,
      liveMinute: '',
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
      goalScorersHome: goalScorersArrayToText(match.goalScorers, 'home'),
      goalScorersAway: goalScorersArrayToText(match.goalScorers, 'away'),
      status: match.status || 'upcoming',
      matchDate: matchDateStr,
      matchTime: matchTimeStr,
      liveMinute: match.liveMinute != null ? String(match.liveMinute) : '',
    });
    setShowManageMatchesModal(false);
    setShowEditMatchModal(true);
  };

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
        matchDate: iso,
        liveMinute: status === 'live' ? String(matchForm.liveMinute || '').trim() || null : null,
        homeStats: {
          saves: Number(matchForm.homeSaves) || 0,
          fouls: Number(matchForm.homeFouls) || 0,
        },
        awayStats: {
          saves: Number(matchForm.awaySaves) || 0,
          fouls: Number(matchForm.awayFouls) || 0,
        },
        goalScorers,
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
        matchDate: iso,
        liveMinute: status === 'live' ? String(matchForm.liveMinute || '').trim() || null : null,
        homeStats: {
          saves: Number(matchForm.homeSaves) || 0,
          fouls: Number(matchForm.homeFouls) || 0,
        },
        awayStats: {
          saves: Number(matchForm.awaySaves) || 0,
          fouls: Number(matchForm.awayFouls) || 0,
        },
        goalScorers,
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

  const filteredPlayers = players.filter((player) => {
    const hay = `${player.Name || ''} ${player.Surname || ''} ${player.displayName || ''}`.toLowerCase();
    return hay.includes(searchQuery.toLowerCase());
  });

const filteredTeams = teams.filter(team => 
  team.Name?.toLowerCase().includes(searchQuery.toLowerCase())
);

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
        <View style={styles.userBadge}>
          <Text style={styles.userBadgeText}>ADMIN</Text>
        </View>
      </View>

      {/* Stats Overview */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.totalPlayers}</Text>
          <Text style={styles.statLabel}>Players</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.totalTeams}</Text>
          <Text style={styles.statLabel}>Teams</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.totalMatches}</Text>
          <Text style={styles.statLabel}>Matches</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.pendingActions}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
      </View>

      {/* Management Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Management Actions</Text>
        
        <View style={styles.actionsGrid}>
          <Pressable 
            style={[styles.actionCard, styles.addCard]}
            onPress={() => openOnlyModal(setShowAddPlayerModal)}
          >
            <View style={styles.actionIcon}>
              <Text style={styles.actionEmoji}>➕</Text>
            </View>
            <Text style={styles.actionTitle}>Add Player</Text>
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
            <Text style={styles.actionTitle}>Add Team</Text>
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
            <Text style={styles.actionTitle}>Add Match</Text>
            <Text style={styles.actionDescription}>Degree, teams & stats</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => openOnlyModal(setShowManagePlayersModal)}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>✏️</Text>
            </View>
            <Text style={styles.actionTitle}>Manage Players</Text>
            <Text style={styles.actionDescription}>Edit or delete</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => openOnlyModal(setShowManageTeamsModal)}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>✏️</Text>
            </View>
            <Text style={styles.actionTitle}>Manage Teams</Text>
            <Text style={styles.actionDescription}>Edit or delete</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => {
              setMatchListSearch('');
              openOnlyModal(setShowManageMatchesModal);
            }}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>⚽</Text>
            </View>
            <Text style={styles.actionTitle}>Manage Matches</Text>
            <Text style={styles.actionDescription}>Edit scores & status</Text>
          </Pressable>
        </View>
      </View>

      {/* Player Form Modal (Add/Edit) */}
      <Modal
        visible={showAddPlayerModal || showEditPlayerModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          setShowAddPlayerModal(false);
          setShowEditPlayerModal(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>
                {showEditPlayerModal ? 'Edit Player' : 'Add New Player'}
              </Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>First Name *</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Name}
                  onChangeText={(text) => setPlayerForm({...playerForm, Name: text})}
                  placeholder="Enter first name"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Surname *</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Surname}
                  onChangeText={(text) => setPlayerForm({...playerForm, Surname: text})}
                  placeholder="Enter surname"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Country</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Country}
                  onChangeText={(text) => setPlayerForm({...playerForm, Country: text})}
                  placeholder="Enter country"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Position</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Position}
                  onChangeText={(text) => setPlayerForm({...playerForm, Position: text})}
                  placeholder="e.g., Forward, Midfielder"
                />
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
                <View style={[styles.inputGroup, {flex: 1}]}>
                  <Text style={styles.inputLabel}>Rating</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Rating.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Rating: text})}
                    placeholder="0-10"
                    keyboardType="numeric"
                  />
                </View>

                <View style={[styles.inputGroup, {flex: 1, marginLeft: 10}]}>
                  <Text style={styles.inputLabel}>Goals</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Goals.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Goals: text})}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, {flex: 1}]}>
                  <Text style={styles.inputLabel}>Assists</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Assists.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Assists: text})}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                </View>

                <View style={[styles.inputGroup, {flex: 1, marginLeft: 10}]}>
                  <Text style={styles.inputLabel}>Matches</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Matches.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Matches: text})}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.modalButtons}>
                <Pressable 
                  style={styles.cancelButton}
                  onPress={() => {
                    setShowAddPlayerModal(false);
                    setShowEditPlayerModal(false);
                    setSelectedPlayer(null);
                    resetPlayerForm();
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                
                <Pressable 
                  style={styles.submitButton}
                  onPress={showEditPlayerModal ? handleEditPlayer : handleAddPlayer}
                >
                  <Text style={styles.submitButtonText}>
                    {showEditPlayerModal ? 'Update' : 'Add'} Player
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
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
          Player slots use player ids as foreign keys. For League teams, the Firestore document id matches signup (e.g. l3-t2). Rows in gray are on another roster; full-color rows are available.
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
                        const subMain = `${item.Position || 'No position'} • Rating: ${item.Rating || 0}`;
                        const subExtra = muted
                          ? ` · On: ${rosteredTeamNameForPlayer(item)}`
                          : '';
                        return (
                          <Pressable
                            key={item.id}
                            style={[styles.pickerItem, muted && styles.pickerItemRostered]}
                            onPress={() => {
                              setTeamForm((prev) => ({ ...prev, [playerKey]: item.id }));
                              setTeamPickerOpenSlot(null);
                              setTeamPlayerSearch('');
                            }}
                          >
                          <Text style={[styles.pickerItemText, muted && styles.pickerItemTextMuted]}>
                            {formatPlayerListName(item)}
                          </Text>
                            <Text style={[styles.pickerItemSubtext, muted && styles.pickerItemSubtextMuted]}>
                              {subMain}
                              {subExtra}
                            </Text>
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
  onRequestClose={() => setShowManageTeamsModal(false)}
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
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, styles.largeModal]}>
            <Text style={styles.modalTitle}>Manage Matches</Text>
            <Text style={styles.hintMuted}>
              Open a match to update scores, status (upcoming / live / finished), stats, and goal scorers. Team league totals adjust when finished results change.
            </Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search by team or league..."
              value={matchListSearch}
              onChangeText={setMatchListSearch}
            />
            <FlatList
              data={filteredMatchesList}
              keyExtractor={(item) => item.id}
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
                const scoreLine = hasScores
                  ? `${item.homeScore} – ${item.awayScore}${st === 'live' ? ' (in progress)' : ''}`
                  : st === 'live'
                    ? 'Live (no score yet)'
                    : 'Scheduled';
                return (
                  <Pressable
                    style={({ pressed }) => [styles.listItem, pressed && { opacity: 0.85 }]}
                    onPress={() => openEditMatchModal(item)}
                  >
                    <View style={styles.listItemInfo}>
                      <Text style={styles.listItemTitle} numberOfLines={2}>
                        {item.homeTeamName || 'Home'} vs {item.awayTeamName || 'Away'}
                      </Text>
                      <Text style={styles.listItemSubtitle}>
                        {degreeName(item.leagueId)} · {when} · {scoreLine} · {st}
                      </Text>
                    </View>
                    <Text style={styles.editButtonText}>✏️</Text>
                  </Pressable>
                );
              }}
              ListEmptyComponent={<Text style={styles.emptyText}>No matches yet</Text>}
              style={styles.listContainer}
            />
            <Pressable
              style={styles.closeButton}
              onPress={() => {
                setShowManageMatchesModal(false);
                setMatchListSearch('');
              }}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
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

              <Text style={styles.inputLabel}>Status</Text>
              <View style={styles.statusRow}>
                {['finished', 'upcoming', 'live'].map((s) => (
                  <Pressable
                    key={s}
                    style={[styles.statusChip, matchForm.status === s && styles.statusChipActive]}
                    onPress={() => setMatchForm((prev) => ({ ...prev, status: s }))}
                  >
                    <Text style={[styles.statusChipText, matchForm.status === s && styles.statusChipTextActive]}>
                      {s === 'finished' ? 'Finished' : s === 'upcoming' ? 'Upcoming' : 'Live'}
                    </Text>
                  </Pressable>
                ))}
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

              {matchForm.status === 'live' ? (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Match minute (e.g. 67)</Text>
                  <TextInput
                    style={styles.input}
                    value={matchForm.liveMinute}
                    onChangeText={(text) => setMatchForm((prev) => ({ ...prev, liveMinute: text }))}
                    placeholder="Shown on home when live"
                    keyboardType="number-pad"
                  />
                </View>
              ) : null}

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
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  manageIcon: {
    backgroundColor: '#FFF3E0',
  },
  actionEmoji: {
    fontSize: 30,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 5,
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
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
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
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  headerContent: {
    flex: 1,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: '#BDC3C7',
  },
  userBadge: {
    backgroundColor: '#E74C3C',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
  },
  userBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 20,
    paddingTop: 30,
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 15,
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 5,
  },
  statLabel: {
    fontSize: 12,
    color: '#7F8C8D',
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 15,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    width: '48%',
    marginBottom: 15,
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
pickerItemText: {
  fontSize: 16,
  color: '#2C3E50',
},
pickerItemTextMuted: {
  color: '#6B7280',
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