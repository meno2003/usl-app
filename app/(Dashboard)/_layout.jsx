import { Tabs } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { Svg, Path, Circle, Ellipse, Rect } from 'react-native-svg'

// Football icon
const FootballIcon = ({ color, size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth="1.8" fill="none"/>
    <Path d="M12 7 L14.5 10 L13 13.5 L11 13.5 L9.5 10 Z" fill={color}/>
    <Path d="M12 7 L12 4" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    <Path d="M14.5 10 L17.5 9" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    <Path d="M13 13.5 L15 16" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    <Path d="M11 13.5 L9 16" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    <Path d="M9.5 10 L6.5 9" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
  </Svg>
)

// Trophy icon
const TrophyIcon = ({ color, size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 21h8M12 17v4M8 3h8v8a4 4 0 01-8 0V3z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    <Path d="M8 5H5a2 2 0 000 4h3M16 5h3a2 2 0 010 4h-3" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    <Path d="M9 21h6" stroke={color} strokeWidth="1.8" strokeLinecap="round"/>
  </Svg>
)

// Shirt icon
const ShirtIcon = ({ color, size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 7l4-4 2 2a3 3 0 006 0l2-2 4 4-3 2v10H6V9L3 7z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </Svg>
)

// Triangle / warning icon for Admin
const AdminIcon = ({ color, size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3L22 20H2L12 3z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    <Path d="M12 10v4" stroke={color} strokeWidth="1.8" strokeLinecap="round"/>
    <Circle cx="12" cy="17" r="0.8" fill={color}/>
  </Svg>
)

export default function RootLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#E23F44',
        tabBarInactiveTintColor: '#9CA3AF',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#F0F0F0',
          borderTopWidth: 1,
          height: 70,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="Home"
        options={{
          headerShown: false,
          tabBarLabel: 'Home',
          tabBarIcon: ({ color }) => <FootballIcon color={color} size={24} />,
        }}
      />

      <Tabs.Screen
        name="Teams"
        options={{
          headerShown: false,
          tabBarLabel: 'Leagues',
          tabBarIcon: ({ color }) => <TrophyIcon color={color} size={24} />,
        }}
      />

      <Tabs.Screen
        name="PlayerList"
        options={{
          headerShown: false,
          tabBarLabel: 'Players',
          tabBarIcon: ({ color }) => <ShirtIcon color={color} size={24} />,
        }}
      />

      <Tabs.Screen
        name="(Admin)/Dashboard"
        options={{
          headerShown: false,
          tabBarLabel: 'Admin',
          tabBarIcon: ({ color }) => <AdminIcon color={color} size={24} />,
        }}
      />
    </Tabs>
  )
}

const styles = StyleSheet.create({})