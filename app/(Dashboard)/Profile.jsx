import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { auth, db } from '../../FirebaseConfig'
import { doc, getDoc, setDoc } from 'firebase/firestore'

/**
 * Participant profile editor (viewer accounts see a slimmer form). Loads `Users/{uid}` for account
 * fields and `Players/{uid}` when the Firebase uid doubles as the player document id.
 */
export default function ProfileScreen() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uid, setUid] = useState('')
  const [userRole, setUserRole] = useState('viewer')
  const [form, setForm] = useState({
    username: '',
    displayName: '',
    whatsapp: '',
    email: '',
    degreeName: '',
    teamName: '',
    country: '',
  })
  const [stats, setStats] = useState({
    rating: 0,
    goals: 0,
    assists: 0,
    matches: 0,
    position: '',
  })

  useEffect(() => {
    let alive = true
    const load = async () => {
      const currentUser = auth.currentUser
      if (!currentUser) {
        if (alive) setLoading(false)
        return
      }
      setUid(currentUser.uid)
      try {
        const userSnap = await getDoc(doc(db, 'Users', currentUser.uid))
        const userData = userSnap.exists() ? userSnap.data() : {}
        const role = userData?.role || 'viewer'
        if (!alive) return
        setUserRole(role)
        setForm({
          username: userData?.username || '',
          displayName: userData?.displayName || '',
          whatsapp: userData?.whatsapp || '',
          email: userData?.email || currentUser.email || '',
          degreeName: userData?.degreeName || '',
          teamName: userData?.teamName || '',
          country: userData?.country || '',
        })

        const playerSnap = await getDoc(doc(db, 'Players', currentUser.uid))
        if (playerSnap.exists()) {
          const p = playerSnap.data()
          if (!alive) return
          setStats({
            rating: Number(p?.Rating) || 0,
            goals: Number(p?.Goals) || 0,
            assists: Number(p?.Assists) || 0,
            matches: Number(p?.Matches) || 0,
            position: p?.Position || '',
          })
        }
      } catch (error) {
        console.error('Failed loading profile', error)
        Alert.alert('Error', 'Failed to load profile')
      } finally {
        if (alive) setLoading(false)
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [])

  const isViewer = useMemo(() => userRole === 'viewer', [userRole])
  const isParticipant = useMemo(() => userRole === 'participant', [userRole])

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#E23F44" />
      </View>
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>My Profile</Text>
      <Text style={styles.subtitle}>Role: {userRole}</Text>

      {isParticipant && (
        <>
          <Text style={styles.label}>Display name</Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value={form.displayName || '—'}
            editable={false}
          />
        </>
      )}

      <Text style={styles.label}>{isParticipant ? 'Full name' : 'Username'}</Text>
      <TextInput style={[styles.input, styles.disabledInput]} value={form.username} editable={false} />

      <Text style={styles.label}>Email</Text>
      <TextInput style={[styles.input, styles.disabledInput]} value={form.email} editable={false} />

      {isParticipant && (
        <>
          <Text style={styles.label}>WhatsApp</Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value={form.whatsapp || '—'}
            editable={false}
          />

          <Text style={styles.label}>Degree</Text>
          <TextInput style={[styles.input, styles.disabledInput]} value={form.degreeName} editable={false} />

          <Text style={styles.label}>Team</Text>
          <TextInput style={[styles.input, styles.disabledInput]} value={form.teamName} editable={false} />
        </>
      )}

      {isParticipant && (
        <View style={styles.statsCard}>
          <Text style={styles.statsTitle}>My Stats</Text>
          <Text style={styles.statLine}>Position: {stats.position || 'N/A'}</Text>
          <Text style={styles.statLine}>Rating: {stats.rating}</Text>
          <Text style={styles.statLine}>Goals: {stats.goals}</Text>
          <Text style={styles.statLine}>Assists: {stats.assists}</Text>
          <Text style={styles.statLine}>Matches: {stats.matches}</Text>
        </View>
      )}

      {isViewer && (
        <View style={styles.statsCard}>
          <Text style={styles.statsTitle}>Viewer Account</Text>
          <Text style={styles.statLine}>Viewers only see their registration details.</Text>
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  content: { padding: 20, paddingBottom: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  title: { fontSize: 28, fontWeight: '700', color: '#1F2937', marginBottom: 6, marginTop: 8 },
  subtitle: { fontSize: 14, color: '#6B7280', marginBottom: 20 },
  label: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 6, marginTop: 6 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  disabledInput: { backgroundColor: '#F3F4F6', color: '#6B7280' },
  statsCard: {
    marginTop: 14,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECECEC',
  },
  statsTitle: { fontSize: 16, fontWeight: '700', color: '#1F2937', marginBottom: 6 },
  statLine: { fontSize: 14, color: '#4B5563', marginBottom: 2 },
})

