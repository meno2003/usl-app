import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import { LegalConsentCheckbox } from '../../components/LegalConsentCheckbox';
import { LEGAL_DOCS_VERSION } from '../../lib/legalDocsVersion';

/** Spectator account: `Users` only (no `Players` / team binding). */
export default function SignupViewer() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleCreateViewer = async () => {
    if (!username.trim() || !email.trim() || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }
    if (!acceptedLegal) {
      Alert.alert('Error', 'Please agree to the Privacy Policy and Terms of Service to continue.');
      return;
    }

    setIsLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await setDoc(doc(db, 'Users', cred.user.uid), {
        uid: cred.user.uid,
        email: email.trim().toLowerCase(),
        username: username.trim(),
        role: 'viewer',
        IsAdmin: false,
        createdAt: serverTimestamp(),
        legalConsentVersion: LEGAL_DOCS_VERSION,
        legalConsentAt: serverTimestamp(),
      });
      Alert.alert('Success', 'Viewer account created');
      router.replace('/Teams');
    } catch (error) {
      Alert.alert('Error', error?.message || 'Unable to create account');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Viewer Sign Up</Text>
        <Text style={styles.subtitle}>Create a standard viewer account</Text>

        <TextInput
          style={styles.input}
          placeholder=" Name"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="words"
        />
        <TextInput
          style={styles.input}
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
        />

        <LegalConsentCheckbox value={acceptedLegal} onValueChange={setAcceptedLegal} disabled={isLoading} />

        <TouchableOpacity style={[styles.button, isLoading && styles.buttonDisabled]} onPress={handleCreateViewer} disabled={isLoading}>
          {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Create  Account</Text>}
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
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 6,
    color: '#1F2937',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 20,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    marginBottom: 12,
    paddingHorizontal: 14,
    backgroundColor: '#F9FAFB',
  },
  button: {
    height: 50,
    backgroundColor: '#E23F44',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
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
