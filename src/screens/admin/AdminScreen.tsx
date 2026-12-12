import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as api from '../../api/backend';
import type { Site, User } from '../../api/types';
import {
  AppBar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { shortPhone, titleCase } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Admin'>;

const ROLES: User['role'][] = ['supervisor', 'engineer', 'staff', 'admin'];

export default function AdminScreen({ navigation }: Props) {
  const { user, snapshot, refresh } = useApp();
  const [sites, setSites] = React.useState<Site[]>([]);
  const [busy, setBusy] = React.useState(false);

  // Site form
  const [siteName, setSiteName] = React.useState('');
  const [siteCode, setSiteCode] = React.useState('');
  const [lat, setLat] = React.useState('');
  const [lng, setLng] = React.useState('');
  const [radius, setRadius] = React.useState('250');
  const [tz, setTz] = React.useState('Asia/Kolkata');

  // User form
  const [uName, setUName] = React.useState('');
  const [uPhone, setUPhone] = React.useState('');
  const [uPass, setUPass] = React.useState('');
  const [uRole, setURole] = React.useState<User['role']>('staff');

  // Template form
  const [tName, setTName] = React.useState('');
  const [tType, setTType] = React.useState('quality');
  const [tItems, setTItems] = React.useState('');

  const loadSites = React.useCallback(async () => {
    try {
      setSites(await api.listSites());
    } catch {
      // non-admin or offline — the restricted card below covers it
    }
  }, []);

  React.useEffect(() => {
    if (user?.role === 'admin') void loadSites();
  }, [user, loadSites]);

  if (user?.role !== 'admin') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AppBar title="Site admin" onBack={() => navigation.goBack()} />
        <Screen edges={[]}>
          <Text style={[type.body, { color: colors.ink3, marginTop: spacing.xl }]}>
            Only the project admin can manage sites, users and checklist templates.
          </Text>
        </Screen>
      </View>
    );
  }

  const createSite = async () => {
    const latitude = Number(lat);
    const longitude = Number(lng);
    const radiusM = Number(radius);
    if (!siteName.trim() || !siteCode.trim()) {
      Alert.alert('Site name and code are required');
      return;
    }
    if (Number.isNaN(latitude) || Number.isNaN(longitude) || Number.isNaN(radiusM)) {
      Alert.alert('Coordinates and radius must be numbers');
      return;
    }
    setBusy(true);
    try {
      await api.createSite({
        name: siteName.trim(),
        code: siteCode.trim(),
        latitude,
        longitude,
        radiusM,
        timezone: tz.trim() || 'Asia/Kolkata',
      });
      setSiteName('');
      setSiteCode('');
      setLat('');
      setLng('');
      await loadSites();
      Alert.alert('Site created', 'Assign users to it from the form below (site codes must be unique).');
    } catch (e) {
      Alert.alert('Could not create site', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const createUser = async () => {
    if (!uName.trim() || uPhone.replace(/\D/g, '').length < 10 || uPass.length < 6) {
      Alert.alert('Enter name, a 10-digit phone and a 6+ character password');
      return;
    }
    setBusy(true);
    try {
      await api.createUser({
        name: uName.trim(),
        phone: uPhone.replace(/\D/g, ''),
        password: uPass,
        role: uRole,
      });
      setUName('');
      setUPhone('');
      setUPass('');
      await refresh();
      Alert.alert('User created', 'They can sign in with their phone number and the password you set.');
    } catch (e) {
      Alert.alert('Could not create user', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const createTemplate = async () => {
    const items = tItems.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!tName.trim() || items.length === 0) {
      Alert.alert('Template name and at least one check are required (one per line)');
      return;
    }
    setBusy(true);
    try {
      await api.createTemplate({ name: tName.trim(), type: tType.trim() || 'quality', items });
      setTName('');
      setTItems('');
      await refresh();
      Alert.alert('Template created', 'It is available under Documents → Checklists.');
    } catch (e) {
      Alert.alert('Could not create template', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const deactivate = (target: User) => {
    Alert.alert(`Deactivate ${target.name}?`, 'They will no longer be able to sign in.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Deactivate',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deactivateUser(target.id);
            await refresh();
          } catch (e) {
            Alert.alert('Could not deactivate', e instanceof Error ? e.message : 'Try again.');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title="Site admin"
        subtitle="Sites · team · checklist templates"
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        <SectionHeader title="Sites" style={{ marginTop: spacing.md }} />
        <Card>
          {sites.length === 0 ? (
            <Text style={[type.small, { color: colors.ink3 }]}>No sites loaded yet.</Text>
          ) : (
            sites.map((s) => (
              <View key={s.id} style={styles.listRow}>
                <MaterialCommunityIcons name="office-building-marker-outline" size={18} color={colors.ink3} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.bodyStrong, { color: colors.ink }]}>{s.name}</Text>
                  <Text style={[type.small, { color: colors.ink3 }]}>
                    {s.code} · {s.radiusM} m · {s.timezone}
                    {s.id === snapshot?.site.id ? ' · your site' : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>

        <SectionHeader title="New site" />
        <Input label="Site name" required value={siteName} onChangeText={setSiteName} placeholder="Metro Depot — Phase 2" />
        <Input label="Code" required value={siteCode} onChangeText={setSiteCode} placeholder="METRO-2" autoCapitalize="characters" />
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Input label="Latitude" required value={lat} onChangeText={setLat} placeholder="30.704649" keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Input label="Longitude" required value={lng} onChangeText={setLng} placeholder="76.717873" keyboardType="decimal-pad" />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Input label="Geofence radius (m)" value={radius} onChangeText={setRadius} keyboardType="number-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Input label="Timezone" value={tz} onChangeText={setTz} placeholder="Asia/Kolkata" autoCapitalize="none" />
          </View>
        </View>
        <Button label="Create site" icon="office-building-plus-outline" loading={busy} onPress={() => void createSite()} />

        <SectionHeader title="Team — this site" />
        <Card>
          {(snapshot?.users ?? []).map((u) => (
            <View key={u.id} style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyStrong, { color: u.active ? colors.ink : colors.ink3 }]}>
                  {u.name}
                  {!u.active ? ' (inactive)' : ''}
                </Text>
                <Text style={[type.small, { color: colors.ink3 }]}>
                  {shortPhone(u.phone)} · {titleCase(u.role)}
                </Text>
              </View>
              <Badge label={titleCase(u.role).toUpperCase()} tone="neutral" />
              {u.active && u.id !== user.id ? (
                <Button
                  label="Deactivate"
                  size="sm"
                  variant="outline"
                  full={false}
                  icon="account-off-outline"
                  onPress={() => deactivate(u)}
                />
              ) : null}
            </View>
          ))}
        </Card>

        <SectionHeader title="New team member" />
        <Input label="Name" required value={uName} onChangeText={setUName} placeholder="Full name" />
        <Input label="Mobile number" required value={uPhone} onChangeText={(v) => setUPhone(v.replace(/[^\d]/g, '').slice(0, 10))} keyboardType="number-pad" placeholder="98XXX XXXXX" />
        <Input label="Temporary password" required value={uPass} onChangeText={setUPass} secure autoCapitalize="none" placeholder="At least 6 characters" />
        <Text style={styles.unitLabel}>Role (assigned to your site)</Text>
        <View style={styles.chipWrap}>
          {ROLES.map((r) => (
            <Chip key={r} label={titleCase(r)} selected={uRole === r} onPress={() => setURole(r)} />
          ))}
        </View>
        <View style={{ marginTop: spacing.lg }}>
          <Button label="Create user" icon="account-plus-outline" loading={busy} onPress={() => void createUser()} />
        </View>

        <SectionHeader title="Checklist templates" />
        <Card>
          {(snapshot?.templates ?? []).map((t) => (
            <View key={t.id} style={styles.listRow}>
              <MaterialCommunityIcons name="clipboard-check-outline" size={18} color={colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyStrong, { color: colors.ink }]}>{t.name}</Text>
                <Text style={[type.small, { color: colors.ink3 }]}>
                  {t.items.length} checks · {t.type}
                </Text>
              </View>
            </View>
          ))}
        </Card>

        <SectionHeader title="New template" />
        <Input label="Template name" required value={tName} onChangeText={setTName} placeholder="Slab pour checklist" />
        <Input label="Type" value={tType} onChangeText={setTType} placeholder="quality" autoCapitalize="none" />
        <Input
          label="Checks (one per line)"
          required
          value={tItems}
          onChangeText={setTItems}
          placeholder={'Reinforcement checked\nCover blocks placed\nPour card signed'}
          multiline
        />
        <Button label="Create template" icon="clipboard-plus-outline" loading={busy} onPress={() => void createTemplate()} />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  twoCol: { flexDirection: 'row', gap: spacing.md },
  unitLabel: { ...type.smallStrong, color: colors.ink2, marginBottom: 7 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
