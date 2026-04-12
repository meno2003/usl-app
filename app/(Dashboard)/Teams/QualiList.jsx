import { StyleSheet, ScrollView, Spacer, Text, View, TextInput, Image, Button, TouchableOpacity, TouchableHighlight, Pressable, Animated, useAnimatedValue, FlatList } from 'react-native'
import { useRef, useState,  } from 'react';

/** Scratch UI for animated team cards — kept for experimentation, not linked from production tabs. */



const TeamCard = ({teamName}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const [isPressed, setIsPressed] = useState(false);

  const handlePressIn = () => {
    setIsPressed(true);
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    setTimeout(() => {
      setIsPressed(false);
    }, 80);
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  return (
    <TouchableOpacity
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      activeOpacity={1}
      style={[
        styles.card,
        { backgroundColor: isPressed ? '#d1d5db' : '#FFF' },
      ]}
    >
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Text style={styles.subText}>{teamName}</Text>
      </Animated.View>
    </TouchableOpacity>
  );
};

const yourDataArray = [
  { id: 1, name: 'Cobalt' },
  { id: 2, name: 'Carbon' },
  { id: 3, name: 'Leaf' },
  { id: 4, name: 'rt' },
  { id: 5, name: 'ness' },
  { id: 6, name: 'mics' },
];

const LeagueNames = [
  { name: 'Mat'},
  { name: 'CompS'},
  { name: 'Law'},
  { name: 'Art'},
  { name: 'Business'},
  { name: 'Engineering'},
];

const Teams =() => {
  const handlePressIn = () => {
    setIsPressed(true);
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    setTimeout(() => {
      setIsPressed(false);
    }, 80);
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };


  
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const [isPressed, setIsPressed] = useState(false);


    return (
        <View style={styles.container}>


           <View style={styles.TeamList}>
<FlatList
  data={yourDataArray}
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => (
    <Pressable
      onPress={() => console.log('Pressed', item.name)}
      style={({ pressed }) => [
        {
          minHeight:65,
          padding: 15,
          borderWidth:1,
          borderColor:'#FDF2F8',
          marginVertical: 5,
          marginHorizontal: 10,
          borderRadius: 8,
          backgroundColor: pressed ? '#f5f5f5' : '#FFFFFF',

        },
      ]}
    >
      <Text style={{ fontSize: 16 }}>{item.name}</Text>
    </Pressable>
  )}
/>

           </View> 
         </View>

    )
}
export default Teams 


const styles = StyleSheet.create({
  container: {
    flex: 1, 
    justifyContent: 'top',
    alignItems: 'center',
    backgroundColor: '#FDF2F8',
  },
  text: {
    fontSize: 35,
    color: 'black', 
    margin: 20,
    marginTop:40,
  },
  subText:{
   fontSize: 15,
   color:'black',
   margin: 10,
   marginLeft: 30,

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
    darc: {
    backgroundColor: 'transparent',
    width: '50%',
    height: 50,
  },
  card: {
    backgroundColor: 'transparent',
    width: '100%',
    height: '60%',
    borderRadius: 10,
  },

  touchableCard: {
  width: '50%',
  height: 50,
  borderRadius: 10,
},
    press: {
    backgroundColor: '#D3D3D3',
  },
  bar: {
    backgroundColor: 'black',
    width: '50%',
    height: 10,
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

  TeamList: {
    height: '90%',
    width: '80%',
    backgroundColor:'#FFF',
    borderRadius: 20,  
    margin: 30,
  },

   Teams: {
    height: '15%',
    width: '100%',
    backgroundColor:'white',
    borderRadius: 20,  

  },
  TeamText:{
   fontSize: 15,
   color:'black',
   margin: 10,
   marginLeft: 10,

  },
  NavBar: {
    height: '20%',
    width: '100%',
    backgroundColor:'white',
    border:10,
  },
  butt: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    elevation: 0,
    shadowOpacity: 0,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
}); ``