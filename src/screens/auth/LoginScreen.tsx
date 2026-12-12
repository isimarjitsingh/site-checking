import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/backend';
import { FocusStatusBar } from '../../components/FocusStatusBar';
import { Button } from '../../components/ui';
import { useApp } from '../../store/AppContext';
import { colors, radius, shadow, spacing, type } from '../../theme';


export default function LoginScreen() {
  const { signIn } = useApp();
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const submit = async () => {
    setError(null);
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Enter the 10-digit mobile number registered with the site office.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setLoading(true);
    try {
      await signIn(phone, password);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not sign in. Try again.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };


  return (
    <View style={styles.root}>
      <FocusStatusBar style="light" />
      <LinearGradient
        colors={[colors.navy, '#122A4D', colors.navySoft]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.decorA} />
      <View style={styles.decorB} />

      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.brand}>
              <View style={styles.logo}>
                <MaterialCommunityIcons name="hard-hat" size={28} color={colors.navy} />
              </View>
              <Text style={styles.brandName}>Site Execution</Text>
              <Text style={styles.brandTag}>
                Attendance, progress and materials — verified on site.
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Sign in</Text>
              <Text style={styles.cardSub}>Use the mobile number created by your site admin.</Text>

              <Text style={styles.label}>Mobile number</Text>
              <View style={styles.inputWrap}>
                <Text style={styles.prefix}>+91</Text>
                <View style={styles.prefixDivider} />
                <TextInput
                  value={phone}
                  onChangeText={(v) => {
                    setPhone(v.replace(/[^\d]/g, '').slice(0, 10));
                    setError(null);
                  }}
                  placeholder="98765 43210"
                  placeholderTextColor={colors.ink3}
                  keyboardType="number-pad"
                  maxLength={10}
                  style={styles.input}
                  accessibilityLabel="Mobile number"
                />
              </View>

              <Text style={[styles.label, { marginTop: spacing.lg }]}>Password</Text>
              <View style={styles.inputWrap}>
                <MaterialCommunityIcons
                  name="lock-outline"
                  size={18}
                  color={colors.ink3}
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  value={password}
                  onChangeText={(v) => {
                    setPassword(v);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  placeholderTextColor={colors.ink3}
                  secureTextEntry
                  autoCapitalize="none"
                  style={styles.input}
                  onSubmitEditing={submit}
                  accessibilityLabel="Password"
                />
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <MaterialCommunityIcons
                    name="alert-circle-outline"
                    size={16}
                    color={colors.danger}
                  />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <View style={{ marginTop: spacing.xl }}>
                <Button
                  label="Sign in"
                  onPress={submit}
                  loading={loading}
                  size="lg"
                  icon={loading ? undefined : 'login'}
                />
              </View>


            </View>

            <View style={styles.footer}>
              <MaterialCommunityIcons name="shield-check-outline" size={13} color="#7D90AC" />
              <Text style={styles.footerText}>
                v0.1 · Demo build · Data is served by the site API
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {loading ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
  },
  decorA: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(245,165,36,0.10)',
  },
  decorB: {
    position: 'absolute',
    top: 130,
    left: -110,
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  brand: { marginTop: spacing.xxl, marginBottom: spacing.xxl },
  logo: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    ...shadow.floating,
  },
  brandName: {
    ...type.display,
    color: colors.inkInverse,
    fontSize: 28,
    letterSpacing: -0.6,
  },
  brandTag: {
    ...type.body,
    color: '#A9BBD3',
    marginTop: 6,
    maxWidth: 300,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadow.floating,
  },
  cardTitle: { ...type.h1, color: colors.ink },
  cardSub: { ...type.small, color: colors.ink3, marginTop: 4, marginBottom: spacing.xl },
  label: { ...type.smallStrong, color: colors.ink2, marginBottom: 7 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
  },
  prefix: { ...type.bodyStrong, color: colors.ink2 },
  prefixDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: colors.lineStrong,
    marginHorizontal: 10,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink, fontWeight: '600', letterSpacing: 0.5 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.dangerSoft,
    padding: 10,
    borderRadius: radius.sm,
    marginTop: spacing.lg,
  },
  errorText: { ...type.small, color: colors.danger, flex: 1, fontWeight: '600' },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.xxl,
  },
  footerText: { ...type.small, color: '#7D90AC', fontSize: 11, textAlign: 'center' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
