import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Link, useRouter } from 'expo-router';

/** Fork in the signup flow — participant vs viewer before the heavy forms. */
export default function SignupRole() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <Image style={styles.logo} source={require('../../assets/photo.jpg')} />
      <Text style={styles.title}>Create Account</Text>
      <Text style={styles.subtitle}>Choose how you want to register</Text>

      <TouchableOpacity style={styles.button} onPress={() => router.push('/SignupParticipant')}>
        <Text style={styles.buttonText}>Register as Participant</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.button, styles.viewerButton]} onPress={() => router.push('/SignupViewer')}>
        <Text style={styles.buttonText}>Register as Viewer</Text>
      </TouchableOpacity>

      <Link href="/LoginPage" style={styles.link}>
        Already have an account? Log In
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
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
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 24,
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
  viewerButton: {
    backgroundColor: '#FF6B6B',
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
  },
});
