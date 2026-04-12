import { useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { auth, db } from '../FirebaseConfig';
import { submitMatchPlayerRating } from '../lib/matchPlayerRatings';
import { formatPlayerListName } from '../lib/playerDisplayName';

/** Modal opened from match pitch dots: submits a 1–10 player rating stored under `Players.matchRatings`. */
export default function MatchPlayerRatingModal({
  visible,
  onClose,
  matchId,
  player,
  canRate = true,
  onRated,
}) {
  const router = useRouter();
  const [selectedRating, setSelectedRating] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const currentUser = auth.currentUser;

  const name = player
    ? formatPlayerListName({
        Name: player.Name,
        Surname: player.Surname,
        displayName: player.displayName,
      })
    : '';

  const handleSubmit = async () => {
    if (!currentUser) {
      Alert.alert('Login required', 'Please log in to rate players for this match.');
      return;
    }
    if (!matchId || !player?.id) return;
    if (selectedRating === 0) {
      Alert.alert('Select a rating', 'Choose a rating from 1 to 10.');
      return;
    }
    setSubmitting(true);
    try {
      await submitMatchPlayerRating(db, player.id, matchId, currentUser.uid, selectedRating);
      onRated?.();
      onClose();
      setSelectedRating(0);
      Alert.alert('Thanks', 'Your match rating was saved.');
    } catch (e) {
      console.warn(e);
      Alert.alert('Error', 'Could not save rating. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => {
    setSelectedRating(0);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.box}>
          <Text style={styles.title}>Rate for this match</Text>
          <Text style={styles.sub}>{name}</Text>

          {!canRate ? (
            <Text style={styles.hint}>Ratings open once the match is live or finished.</Text>
          ) : !currentUser ? (
            <Text style={styles.hint}>Log in to submit a rating for this match.</Text>
          ) : (
            <>
              <View style={styles.grid}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <Pressable
                    key={num}
                    style={[styles.opt, selectedRating === num && styles.optOn]}
                    onPress={() => setSelectedRating(num)}
                  >
                    <Text style={[styles.optTxt, selectedRating === num && styles.optTxtOn]}>
                      {num}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {selectedRating > 0 && (
                <Text style={styles.pick}>Your rating: {selectedRating}/10</Text>
              )}
            </>
          )}

          <View style={styles.row}>
            <Pressable
              style={styles.link}
              onPress={() => {
                if (!player?.id) return;
                onClose();
                router.push(`/Players/${player.id}`);
              }}
            >
              <Text style={styles.linkTxt}>View profile</Text>
            </Pressable>
          </View>

          <View style={styles.btns}>
            <Pressable style={styles.cancel} onPress={close}>
              <Text style={styles.cancelTxt}>Close</Text>
            </Pressable>
            {canRate && currentUser && (
              <Pressable
                style={[styles.ok, submitting && styles.okOff]}
                onPress={handleSubmit}
                disabled={submitting || selectedRating === 0}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.okTxt}>Submit</Text>
                )}
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  box: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  title: { fontSize: 18, fontWeight: '800', color: '#111827' },
  sub: { fontSize: 14, color: '#6B7280', marginTop: 4, marginBottom: 12 },
  hint: { fontSize: 14, color: '#6B7280', marginBottom: 12 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 8,
  },
  opt: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optOn: { backgroundColor: '#E23F44', borderColor: '#E23F44' },
  optTxt: { fontSize: 16, fontWeight: '700', color: '#374151' },
  optTxtOn: { color: '#fff' },
  pick: { fontSize: 13, color: '#374151', textAlign: 'center', marginBottom: 8 },
  row: { alignItems: 'center', marginBottom: 12 },
  linkTxt: { fontSize: 14, color: '#E23F44', fontWeight: '700' },
  link: { paddingVertical: 4 },
  btns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 4 },
  cancel: { paddingVertical: 10, paddingHorizontal: 16 },
  cancelTxt: { color: '#6B7280', fontWeight: '600' },
  ok: {
    backgroundColor: '#E23F44',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  okOff: { opacity: 0.6 },
  okTxt: { color: '#fff', fontWeight: '700' },
});
