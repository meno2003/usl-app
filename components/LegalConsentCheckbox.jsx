import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

/**
 * Required consent for registration: Privacy Policy + Terms of Service.
 * @param {{ adminMode?: boolean }} props — adminMode: wording for in-person registration by staff.
 */
export function LegalConsentCheckbox({ value, onValueChange, disabled, adminMode }) {
  const router = useRouter();
  const intro = adminMode
    ? 'I confirm the participant has been given access to and agrees to the '
    : 'I have read and agree to the ';

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          style={[styles.box, value && styles.boxOn, disabled && styles.boxDisabled]}
          onPress={() => !disabled && onValueChange(!value)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
          disabled={disabled}
        >
          <Text style={[styles.tick, !value && styles.tickHidden]}>✓</Text>
        </Pressable>
        <View style={styles.textCol}>
          <Text style={styles.lead}>
            {intro}
            <Text
              style={styles.link}
              onPress={() => router.push('/PrivacyPolicy')}
              accessibilityRole="link"
            >
              Privacy Policy
            </Text>
            {' '}and{' '}
            <Text
              style={styles.link}
              onPress={() => router.push('/TermsOfService')}
              accessibilityRole="link"
            >
              Terms of Service
            </Text>
            .
          </Text>
          <Text style={styles.required}>
            {adminMode ? 'Required before creating this account.' : 'Required to create an account.'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 4,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#9CA3AF',
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  boxOn: {
    borderColor: '#E23F44',
    backgroundColor: '#FEE2E2',
  },
  boxDisabled: {
    opacity: 0.55,
  },
  tick: {
    fontSize: 14,
    fontWeight: '800',
    color: '#B91C1C',
  },
  tickHidden: {
    opacity: 0,
  },
  textCol: {
    flex: 1,
  },
  lead: {
    fontSize: 14,
    lineHeight: 20,
    color: '#374151',
  },
  link: {
    color: '#E23F44',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  required: {
    marginTop: 6,
    fontSize: 12,
    color: '#6B7280',
  },
});
