import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEGAL_DOCS_VERSION } from '../../lib/legalDocsVersion';

/** Static terms; version tied to signup consent (`LEGAL_DOCS_VERSION`). */
export default function TermsOfService() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <Pressable onPress={() => router.back()} style={styles.back} hitSlop={12}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator>
        <Text style={styles.title}>Terms of Service</Text>
        <Text style={styles.meta}>
          University Super League app · Version {LEGAL_DOCS_VERSION} · Last updated April 2026
        </Text>

        <Text style={styles.p}>
          These terms govern your use of the University Super League (USL) mobile application. By creating an account,
          you agree to them and to our Privacy Policy.
        </Text>

        <Text style={styles.h2}>1. The service</Text>
        <Text style={styles.p}>
          USL provides league information, fixtures, team and player listings, and related features. We may change,
          suspend, or discontinue features with reasonable notice where practicable.
        </Text>

        <Text style={styles.h2}>2. Eligibility and accounts</Text>
        <Text style={styles.p}>
          You must register with accurate information and keep your login credentials confidential. You are responsible
          for activity under your account. League-specific eligibility rules (e.g. university affiliation) apply as
          communicated by organisers.
        </Text>

        <Text style={styles.h2}>3. Acceptable use</Text>
        <Text style={styles.p}>
          You agree not to misuse the app: no unlawful, harassing, or discriminatory conduct; no attempts to break
          security or access others accounts; no scraping or reverse engineering beyond what the law allows; and no
          uploading malicious content. We may suspend or terminate accounts that breach these rules.
        </Text>

        <Text style={styles.h2}>4. Content</Text>
        <Text style={styles.p}>
          League data and branding may be owned by organisers or third parties. You retain rights in content you submit,
          but grant the league and operators a licence to use it to run and promote the service. Ratings and
          user-generated content should be fair and respectful.
        </Text>

        <Text style={styles.h2}>5. Disclaimers</Text>
        <Text style={styles.p}>
          The app is provided &quot;as is&quot; to the extent permitted by law. We do not guarantee uninterrupted or
          error-free operation. Match statistics and displays depend on data entered and may contain errors.
        </Text>

        <Text style={styles.h2}>6. Limitation of liability</Text>
        <Text style={styles.p}>
          To the fullest extent permitted by applicable law, the league and app operators are not liable for indirect or
          consequential losses arising from use of the app. Nothing in these terms excludes liability that cannot
          legally be excluded.
        </Text>

        <Text style={styles.h2}>7. Termination</Text>
        <Text style={styles.p}>
          You may stop using the service at any time. We may terminate or restrict access for breach of these terms,
          legal requirements, or operational reasons, with notice where appropriate.
        </Text>

        <Text style={styles.h2}>8. Changes</Text>
        <Text style={styles.p}>
          We may update these terms. Continued use after changes constitutes acceptance where permitted by law. The
          version number above will be updated for material revisions.
        </Text>

        <Text style={styles.h2}>9. Contact</Text>
        <Text style={styles.p}>
          For questions about these terms, use the official contact route provided by the University Super League or
          your league administrators.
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
