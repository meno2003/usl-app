import { Stack } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

/** Global stack: auth group first (`(auth)/Start`), then gated dashboard routes under `(Dashboard)`. */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <Stack
        initialRouteName="(auth)/Start"
        screenOptions={{ headerShown: false }}
      />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({

  header: {
    height: 150,
    width: "100%",
    backgroundColor: '#FFF',
    justifyContent:'top',
    borderBottomColor: '#FCE7F3',
    borderBottomWidth: 1,
  elevation: 0,
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  overflow: 'hidden',
  },
    text: {
    fontSize: 35,
    color: 'black', // Visible text
    margin: 20,
    marginTop:40,
   },
      subText:{
   fontSize: 15,
   color:'black',
   margin: 10,
   marginLeft: 30,

  },
    card: {
    backgroundColor: 'transparent',
    width: '50%',
    height: 50,
  },
})