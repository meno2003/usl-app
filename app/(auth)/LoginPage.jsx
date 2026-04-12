import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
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
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth } from '../../FirebaseConfig';

/**
 * Email/password gate: timed splash then form fade-in (same look as participant signup),
 * and `router.replace('/Home')` when Firebase session is active.
 */
const SPLASH_MS = 3000;
const FADE_MS = 550;

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [user, setUser] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const formOpacity = useRef(new Animated.Value(0)).current;
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const router = useRouter();
  const year = new Date().getFullYear();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser ?? null);
      if (currentUser) {
        router.replace('/Home');
      }
    });
    return unsubscribe;
  }, [router]);

  useEffect(() => {
    const splashTimer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(splashOpacity, {
          toValue: 0,
          duration: FADE_MS,
          useNativeDriver: true,
        }),
        Animated.timing(formOpacity, {
          toValue: 1,
          duration: FADE_MS,
          useNativeDriver: true,
        }),
      ]).start(() => setShowSplash(false));
    }, SPLASH_MS);
    return () => clearTimeout(splashTimer);
  }, [formOpacity, splashOpacity]);

  const handleSignIn = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please enter both email and password');
      return;
    }

    setIsLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      console.log('Sign in error:', error);
      handleAuthError(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuthError = (error) => {
    let errorMessage = 'Sign in failed';

    switch (error.code) {
      case 'auth/invalid-email':
        errorMessage = 'Invalid email address';
        break;
      case 'auth/user-not-found':
      case 'auth/invalid-credential':
        errorMessage = 'No account found with these details';
        break;
      case 'auth/wrong-password':
        errorMessage = 'Incorrect password';
        break;
      case 'auth/network-request-failed':
        errorMessage = 'Network error. Please check your connection';
        break;
      case 'auth/too-many-requests':
        errorMessage = 'Too many attempts. Please try again later';
        break;
      default:
        errorMessage = error?.message || 'Unable to sign in right now';
    }

    Alert.alert('Error', errorMessage);
  };

  if (user) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Signing you in...</Text>
        <ActivityIndicator size="large" color="#E23F44" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {showSplash ? (
          <Animated.View style={[styles.splashLayer, { opacity: splashOpacity }]} pointerEvents="none">
            <Image style={styles.splashLogo} source={require('../../assets/photo.jpg')} resizeMode="cover" />
          </Animated.View>
        ) : null}

        <Animated.View style={[styles.flex, { opacity: formOpacity }]}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Image style={styles.headerLogo} source={require('../../assets/photo.jpg')} resizeMode="cover" />

            <Text style={styles.title}>Log in</Text>
            <Text style={styles.subtitle}>Use your account to continue</Text>

            <Text style={styles.fieldLabel}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="you@city.ac.uk"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.fieldLabel}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TouchableOpacity
              style={[styles.button, isLoading && styles.buttonDisabled]}
              onPress={handleSignIn}
              disabled={isLoading}
              activeOpacity={0.88}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Log in</Text>
              )}
            </TouchableOpacity>

            <Link href="/SignupRole" style={styles.link}>
              New to USL? Create an account
            </Link>

            <Link href="/(auth)/Start" style={styles.linkMuted}>
              Back to welcome
            </Link>

            <Text style={styles.footerNote}>USL™ · All rights reserved · © {year}</Text>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#fff',
  },
  flex: {
    flex: 1,
  },
  loadingWrap: {
    flex: 1,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  splashLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  splashLogo: {
    width: 180,
    height: 180,
    borderRadius: 90,
  },
  scrollContent: {
    padding: 20,
    paddingTop: 28,
    paddingBottom: 36,
  },
  headerLogo: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignSelf: 'center',
    marginBottom: 20,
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
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    marginBottom: 14,
    paddingHorizontal: 14,
    backgroundColor: '#F9FAFB',
    fontSize: 16,
    color: '#1F2937',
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
    marginTop: 18,
    color: '#E23F44',
    fontWeight: '600',
    textAlign: 'center',
    fontSize: 15,
  },
  linkMuted: {
    marginTop: 12,
    color: '#6B7280',
    fontWeight: '600',
    textAlign: 'center',
    fontSize: 14,
  },
  footerNote: {
    marginTop: 28,
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 16,
  },
});
