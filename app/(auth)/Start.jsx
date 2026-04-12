import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * First screen after app open — same visual language as Create Account (SignupRole).
 */
export default function Start() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <Image style={styles.logo} source={require('../../assets/photo.jpg')} resizeMode="cover" />

        <Text style={styles.title}>University Super League</Text>
        <Text style={styles.subtitle}>T first university-wide football league</Text>

        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          onPress={() => router.push('/LoginPage')}
        >
          <Text style={styles.buttonText}>Log in</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.button, styles.buttonSecondary, pressed && styles.buttonPressed]}
          onPress={() => router.push('/SignupRole')}
        >
          <Text style={[styles.buttonText, styles.buttonTextSecondary]}>Create account</Text>
        </Pressable>

        <Text style={styles.footer}>USL™ · All rights reserved</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  logo: {
    width: 180,
    height: 180,
    borderRadius: 90,
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 28,
    textAlign: 'center',
  },
  button: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#E23F44',
    borderRadius: 12,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  buttonSecondary: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#E23F44',
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  buttonTextSecondary: {
    color: '#E23F44',
  },
  footer: {
    marginTop: 28,
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '600',
  },
});
