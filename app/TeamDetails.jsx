import { StyleSheet, Text, View, TextInput, Image, Stack } from 'react-native'
import Logo from '../assets/Temp-logo.png'

/** Early layout placeholder — live team screens live under `app/(Dashboard)/Teams/[teamID].jsx`. */
const Home =() => {
    return (
        <View style={styles.container}>
           <View style={styles.match1}></View>
           <View style={styles.matchF}></View>  
           <View style={styles.matchF}></View>  
            
         </View>
    )
}
export default Home 
const styles = StyleSheet.create({
  container: {
    flex: 1, 
    justifyContent: 'top',
    alignItems: 'center',
    backgroundColor: '#FDF2F8', 
  },
  text: {
    fontSize: 20,
    color: 'white',
  },
  Logo: {
    resizeMode:"contain",
    width: 200,
    height: 100,
    marginBottom: 50,
    margin: 20,
  },
  content: {
    alignItems: 'center',
    gap: 100,
  },
  card: {
    backgroundColor: '#E23F44',
    padding: 12,
    marginBottom: 100,
    borderRadius: 5,
    boxShadow:'4px 4px rgba(0,0,0,0.1)',
    borderRadius: 15,
  },
  box: {
    height: 50,
    width: 300,
    margin: 20,
  },
    input: {
    height: 40,
    width: '80%',
    borderColor: 'gray',
    borderWidth: 1,
    paddingHorizontal: 10,
    borderRadius: 5,
  },
  header: {
    height: 130,
    width: "100%",
    backgroundColor: '#FFF',
    justifyContent:'top',
    borderBottomColor: '#FCE7F3',
    borderBottomWidth: 1
  },

  match1: {
    height: '35%',
    width: '80%',
    backgroundColor:'#FFF',
    borderRadius: 20,  
    margin: 30,
  },

  matchF: {
    height: '15%',
    width: '80%',
    backgroundColor:'#FFF',
    borderRadius: 20,  
    marginBottom: 30,
  }

});
