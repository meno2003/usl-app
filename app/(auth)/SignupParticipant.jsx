import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../../FirebaseConfig';
import { ensureParticipantLeagueRecords } from '../../lib/ensureParticipantLeagueRecords';
import { LegalConsentCheckbox } from '../../components/LegalConsentCheckbox';
import { LEGAL_DOCS_VERSION } from '../../lib/legalDocsVersion';

const DEGREES = [
  { id: 1, name: 'Engineering' },
  { id: 2, name: 'Mathematics' },
  { id: 3, name: 'Computer Science' },
  { id: 4, name: 'Business' },
  { id: 5, name: 'Accounting' },
  { id: 6, name: 'Human Sciences' },
  { id: 7, name: 'Creatives' },
  { id: 8, name: 'Law' },
];

/** Eight slots per faculty; document id for the team becomes `l{degreeId}-t{teamNumber}`. */
const TEAM_OPTIONS = Array.from({ length: 8 }, (_, index) => ({
  teamNumber: index + 1,
  label: `Team ${index + 1}`,
}));

/** Participant signup: writes `Users`, then `ensureParticipantLeagueRecords` seeds `Teams` + `Players`. */
export default function SignupParticipant() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedDegree, setSelectedDegree] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const selectedDegreeName = useMemo(
    () => DEGREES.find((degree) => degree.id === selectedDegree)?.name ?? '',
    [selectedDegree]
  );

  const buildTeamId = (degreeId, teamNumber) => `l${degreeId}-t${teamNumber}`;

  const handleCreateParticipant = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedFull = fullName.trim();
    const trimmedDisplay = displayName.trim();
    const trimmedWa = whatsapp.trim();

    if (!trimmedFull || !trimmedDisplay || !trimmedWa || !normalizedEmail || !password || !selectedDegree || !selectedTeam) {
      Alert.alert('Error', 'Please complete all participant fields');
      return;
    }
    if (!normalizedEmail.endsWith('@city.ac.uk')) {
      Alert.alert('Error', 'Participant email must end with @city.ac.uk');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'Account password must be at least 6 characters');
      return;
    }
    if (trimmedWa.length < 8) {
      Alert.alert('Error', 'Enter a valid WhatsApp number (include country code, e.g. +44…)');
      return;
    }
    if (!acceptedLegal) {
      Alert.alert('Error', 'Please agree to the Privacy Policy and Terms of Service to continue.');
      return;
    }

    setIsLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      const teamId = buildTeamId(selectedDegree, selectedTeam);
      const teamDisplayName = `${selectedDegreeName} Team ${selectedTeam}`;

      await setDoc(doc(db, 'Users', cred.user.uid), {
        uid: cred.user.uid,
        email: normalizedEmail,
        username: trimmedFull,
        displayName: trimmedDisplay,
        whatsapp: trimmedWa,
        role: 'participant',
        degreeId: selectedDegree,
        degreeName: selectedDegreeName,
        teamNumber: selectedTeam,
        teamId,
        teamName: teamDisplayName,
        IsAdmin: false,
        createdAt: serverTimestamp(),
        legalConsentVersion: LEGAL_DOCS_VERSION,
        legalConsentAt: serverTimestamp(),
      });

      await ensureParticipantLeagueRecords({
        uid: cred.user.uid,
        username: trimmedFull,
        displayName: trimmedDisplay,
        degreeId: selectedDegree,
        degreeName: selectedDegreeName,
        teamNumber: selectedTeam,
        teamId,
        teamName: teamDisplayName,
      });

      Alert.alert('Success', 'Participant account created');
      router.replace('/Teams');
    } catch (error) {
      Alert.alert('Error', error?.message || 'Unable to create participant account');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Participant Sign Up</Text>
        <Text style={styles.subtitle}>Use your university email and select your degree/team</Text>

        <Text style={styles.fieldLabel}>Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Legal name (used for official player records)"
          value={fullName}
          onChangeText={setFullName}
          autoCapitalize="words"
        />

        <Text style={styles.fieldLabel}>Display name</Text>
        <Text style={styles.fieldHint}>Shown on the app dashboard and lineups (e.g. nickname)</Text>
        <TextInput
          style={styles.input}
          placeholder="How you want to appear in the app"
          value={displayName}
          onChangeText={setDisplayName}
          autoCapitalize="words"
        />

        <Text style={styles.fieldLabel}>University email</Text>
        <TextInput
          style={styles.input}
          placeholder="@city.ac.uk"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Text style={styles.fieldLabel}>Account password</Text>
        <Text style={styles.fieldHint}>
          Create a password only for this app — not your university email password.
        </Text>
        <TextInput
          style={styles.input}
          placeholder="At least 6 characters"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
        />

        <Text style={styles.fieldLabel}>WhatsApp number</Text>
        <Text style={styles.fieldHint}>For scheduling and team group chats (include country code)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. +447700900123"
          value={whatsapp}
          onChangeText={setWhatsapp}
          keyboardType="phone-pad"
        />

        <Text style={styles.sectionTitle}>Choose Degree</Text>
        <View style={styles.chipWrap}>
          {DEGREES.map((degree) => (
            <Pressable
              key={degree.id}
              style={[styles.chip, selectedDegree === degree.id && styles.chipSelected]}
              onPress={() => setSelectedDegree(degree.id)}
            >
              <Text style={[styles.chipText, selectedDegree === degree.id && styles.chipTextSelected]}>
                {degree.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Choose Team</Text>
        <View style={styles.chipWrap}>
          {TEAM_OPTIONS.map((team) => (
            <Pressable
              key={team.teamNumber}
              style={[styles.chip, selectedTeam === team.teamNumber && styles.chipSelected]}
              onPress={() => setSelectedTeam(team.teamNumber)}
            >
              <Text style={[styles.chipText, selectedTeam === team.teamNumber && styles.chipTextSelected]}>
                {team.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <LegalConsentCheckbox value={acceptedLegal} onValueChange={setAcceptedLegal} disabled={isLoading} />

        <TouchableOpacity
          style={[styles.button, isLoading && styles.buttonDisabled]}
          onPress={handleCreateParticipant}
          disabled={isLoading}
        >
          {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Create Participant Account</Text>}
        </TouchableOpacity>

        <Link href="/SignupRole" style={styles.link}>
          Back to registration options
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollContent: {
    padding: 20,
    paddingTop: 40,
    paddingBottom: 36,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 20,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
  },
  fieldHint: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 6,
    lineHeight: 16,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    marginBottom: 14,
    paddingHorizontal: 14,
    backgroundColor: '#F9FAFB',
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 8,
    color: '#374151',
    fontWeight: '700',
    fontSize: 14,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  chipSelected: {
    borderColor: '#E23F44',
    backgroundColor: '#FEE2E2',
  },
  chipText: {
    color: '#4B5563',
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: '#B91C1C',
  },
  button: {
    marginTop: 8,
    height: 50,
    borderRadius: 10,
    backgroundColor: '#E23F44',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  link: {
    marginTop: 16,
    color: '#E23F44',
    fontWeight: '600',
    textAlign: 'center',
  },
});
