import {Stack, Tabs, Slot} from 'expo-router'
import { StyleSheet, Text, View, Image, Pressable, SafeAreaView} from 'react-native'
import Logo from '../../assets/Temp-logo.png'
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import TeamList from './Teams/index'
import QualiList from './Teams/QualiList'
import Home from './Home'
import PlayerList from './PlayerList'

const TopTabs = createMaterialTopTabNavigator();


export default function RootLayout  ()  {
    return (
             <Tabs>
       <Tabs.Screen name='Home'  
  options={{
            header: () => (
          <View style ={{
             height: 130,
             width: "100%",
             backgroundColor: '#FFF',
             justifyContent:'center',
             borderBottomColor: '#FCE7F3',
             borderBottomWidth: 1  

          }} >
             <Image style={styles.Logo} source={Logo}  />   
       </View> ),
       headerShown:true,
          }} />


       <Tabs.Screen name='Teams'  options={{
/*        header: () => (
        <View style ={{
              height: 150,
              width: "100%",
              backgroundColor: '#FFF',
              justifyContent:'center',
              borderBottomColor: '#FCE7F3',
              borderBottomWidth: 1,
              elevation: 0,
              shadowColor: 'transparent',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0,
              shadowRadius: 0,
              overflow: 'hidden',
                      }}>
               <Text style={styles.text}> Teams</Text>


<View style={{ flexDirection: 'row', width: '100%' }}>
 
              <Pressable 
               style={({pressed}) => [
               styles.card,
               pressed && { backgroundColor: 'rgba(0,0,0,0.1)' }
               ]}
               onPress={() => console.log('pressed')}
               >
               <Text style={styles.subText}>League Teams</Text>
               </Pressable>       
               
                             <Pressable 
               style={({pressed}) => [
               styles.card2,
               pressed && { backgroundColor: 'rgba(0,0,0,0.1)' }
               ]}
               onPress={() => console.log('pressed')}
               >
               <Text style={styles.subText}>Qualifier Teams</Text>
               </Pressable>    
               
               
               
                 </View>
                    
                    </View>

                    ),  */
                    headerShown:false,
                 }}
 />

       <Tabs.Screen name='PlayerList' 
 options={{
/*        header: () => (
        <View style ={{
              height: 130,
              width: "100%",
              backgroundColor: '#FFF',
              justifyContent:'center',
              borderBottomColor: '#FCE7F3',
              borderBottomWidth: 1,
              elevation: 0,
              shadowColor: 'transparent',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0,
              shadowRadius: 0,
              overflow: 'hidden',
                      }}>
               <Text style={styles.text}> Players</Text> 
         </View>
                    )*/
                   headerShown:false,
                 }} />

       </Tabs>






    )
}

function TeamsNavigator() {
  return (
 <View style={{flex:1}}>
        <View style ={{              //header
              height: 120,
              width: "100%",
              backgroundColor: '#FFF',
              justifyContent:'center',
              elevation: 0,
              shadowColor: 'transparent',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0,
              shadowRadius: 0,
              overflow: 'hidden',
                      }}>
               <Text style={styles.text}> Teams</Text>
          </View>

    <TopTabs.Navigator
      initialRouteName="League"
      screenOptions={{
        tabBarIndicatorStyle: { backgroundColor: 'red' },
        tabBarStyle: { backgroundColor: 'white' },
      }}
    >
      <TopTabs.Screen name="League" component={TeamList} />
      <TopTabs.Screen name="Qualifier" component={QualiList} />
    </TopTabs.Navigator>

    <Slot />
    </View>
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
    fontSize: 30,
    color: 'black', // Visible text
    margin: 20,
    marginTop:40,
    fontFamily: 'san francisco',
    fontWeight: '500',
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
    card2: {
    backgroundColor: 'transparent',
    width: '50%',
    height: 50,
    },
    Logo: {
    resizeMode:"contain",
    width: 200,
    height: 100,
    marginBottom: 10,
    margin: 20,
  },
})