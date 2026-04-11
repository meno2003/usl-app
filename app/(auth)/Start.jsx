import { StyleSheet, Text, View, Image } from 'react-native';
import Logo from '../../assets/photo.jpg'
import { Link } from 'expo-router'

export default function Start() {
  return (
    <View style={styles.container}>
        <View style={styles.content}>
        <Image style={styles.Logo} source={Logo} />
              <View style={styles.card}>
      <Link style={styles.text} href="/LoginPage">Log In </Link>
      </View>
      <View style={styles.card}>
      <Link style={styles.text} href="/SignupRole">Create Account</Link>
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, // Ensure full screen height
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff', // White background
  },
  text: {
    fontSize: 20,
    color: 'white', // Visible text
  },
  Logo: {
    width: 250,
    height: 250,
    marginBottom: 50,
  },
  content: {
    alignItems: 'center',
    gap: 100,
  },
  card: {
    backgroundColor: '#E23F44',
    padding: 12,
    borderRadius: 5,
    boxShadow:'4px 4px rgba(0,0,0,0.1)',
    borderRadius: 15,
  }
});
