import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEGAL_DOCS_VERSION } from '../../lib/legalDocsVersion';

/** Static policy text; `LEGAL_DOCS_VERSION` must bump when copy changes (consent records store it). */
export default function PrivacyPolicy() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <Pressable onPress={() => router.back()} style={styles.back} hitSlop={12}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator>
        <Text style={styles.title}>Privacy Policy</Text>
        <Text style={styles.meta}>
          University Super League app · Version {LEGAL_DOCS_VERSION} · Last updated April 2026
        </Text>

        <Text style={styles.p}>
          This policy explains how we collect, use, and protect personal information when you use the University
          Super League (USL) mobile application. By registering an account, you acknowledge this policy.
        </Text>

        <Text style={styles.h2}>1. Who we are</Text>
        <Text style={styles.p}>
          The app is operated for the University Super League. Contact details for data-protection questions should be
          provided by your league organisers; you may also reach out through the contact channel published in the app
          or on official USL communications.
        </Text>

        <Text style={styles.h2}>2. Data we collect</Text>
        <Text style={styles.p}>
          We may process: account details (e.g. name, display name, university email address, WhatsApp number where you
          provide it); team and league affiliation; match and performance-related data shown in the app; technical
          identifiers needed to run the service (e.g. user ID linked to your authentication provider); and content you
          submit (e.g. profile information).
        </Text>

        <Text style={styles.h2}>3. How we use your data</Text>
        <Text style={styles.p}>
          We use this information to provide accounts, display fixtures, lineups, and league features; to communicate
          about the league where appropriate; to maintain security and prevent abuse; and to meet legal obligations.
          We do not sell your personal data.
        </Text>

        <Text style={styles.h2}>4. Legal basis (UK)</Text>
        <Text style={styles.p}>
          Where UK GDPR applies, we rely on grounds such as: performance of a contract (providing the service you
          signed up for); legitimate interests (running and improving the league app, security); and consent where we
          ask for it explicitly. You may withdraw consent where processing is consent-based, subject to app functionality.
        </Text>

        <Text style={styles.h2}>5. Storage and processors</Text>
        <Text style={styles.p}>
          Data is stored using trusted infrastructure (for example Google Firebase / cloud services). Data may be
          processed outside your country with appropriate safeguards as required by law. We apply access controls and
          aim to keep data only as long as needed for the purposes above.
        </Text>

        <Text style={styles.h2}>6. Your rights</Text>
        <Text style={styles.p}>
          Subject to applicable law, you may have rights to access, rectify, erase, restrict, or object to certain
          processing, and to data portability. You may also lodge a complaint with a supervisory authority. To exercise
          rights, contact your league organisers or the contact point given in official USL materials.
        </Text>

        <Text style={styles.h2}>7. Children</Text>
        <Text style={styles.p}>
          The service is intended for university participants and viewers as defined by the league. If you believe we
          have collected data from someone not eligible to use the app, please contact us so we can take appropriate
          steps.
        </Text>

        <Text style={styles.h2}>8. Changes</Text>
        <Text style={styles.p}>
          We may update this policy from time to time. Material changes will be reflected in the app and may require a
          new acceptance where appropriate. The version number at the top of this document will change when we do.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  back: {
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  backText: {
    fontSize: 16,
    color: '#E23F44',
    fontWeight: '600',
  },
  scroll: {
    paddingBottom: 40,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
  },
  meta: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 20,
    lineHeight: 18,
  },
  h2: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
    marginTop: 16,
    marginBottom: 8,
  },
  p: {
    fontSize: 15,
    lineHeight: 22,
    color: '#374151',
  },
});
