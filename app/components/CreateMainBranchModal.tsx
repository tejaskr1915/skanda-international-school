import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import api from '../services/api';
import { getCitiesForState, INDIA_STATES_AND_UTS } from '../constants/indiaStatesCities';
import { FloatingSelect } from './FloatingSelect';
import { PasswordInput } from './PasswordInput';

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreated: (branch: any) => void | Promise<void>;
}

const initialForm = {
  name: '',
  code: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  state: '',
  otherCity: '',
  pincode: '',
  adminName: '',
  adminEmail: '',
  adminPhone: '',
  adminPassword: ''
};

const webInputReset = { outlineStyle: 'none' } as any;

export const CreateMainBranchModal: React.FC<Props> = ({ visible, onClose, onCreated }) => {
  const [form, setForm] = useState(initialForm);
  const [addAdmin, setAddAdmin] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const updateForm = (key: keyof typeof initialForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const close = () => {
    if (saving) return;
    setForm(initialForm);
    setAddAdmin(false);
    setError('');
    onClose();
  };

  const submit = async () => {
    setError('');
    const name = form.name.trim();
    const code = form.code.replace(/\s+/g, '').toUpperCase();
    const phone = form.phone.replace(/\D/g, '');
    const email = form.email.trim().toLowerCase();
    const pincode = form.pincode.replace(/\D/g, '');
    const city = form.city === 'Other' ? form.otherCity.trim() : form.city;

    if (name.length < 2) {
      setError('Enter a main branch name with at least 2 characters.');
      return;
    }
    if (!/^[A-Z0-9-]+$/.test(code)) {
      setError('Branch code can contain only letters, numbers, and hyphens.');
      return;
    }
    if (!form.state) {
      setError('Select a state first.');
      return;
    }
    if (!city) {
      setError(form.city === 'Other' ? 'Enter a city.' : 'Select a city.');
      return;
    }
    if (pincode && !/^\d{6}$/.test(pincode)) {
      setError('Pincode must contain 6 digits.');
      return;
    }
    if (addAdmin) {
      const adminPhone = form.adminPhone.replace(/\D/g, '');
      if (form.adminName.trim().length < 2) {
        setError('Enter the admin name.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail.trim())) {
        setError('Enter a valid admin email address.');
        return;
      }
      if (!/^[6-9]\d{9}$/.test(adminPhone) || /^(\d)\1{9}$/.test(adminPhone)) {
        setError('Enter a valid 10-digit Indian admin mobile number.');
        return;
      }
      if (form.adminPassword.length < 8) {
        setError('Admin password must contain at least 8 characters.');
        return;
      }
    }

    const payload = {
      name,
      code,
      phone,
      email,
      address: form.address.trim(),
      city,
      state: form.state.trim(),
      pincode,
      ...(addAdmin
        ? {
            branchAdmin: {
              fullName: form.adminName.trim(),
              email: form.adminEmail.trim().toLowerCase(),
              phone: form.adminPhone.replace(/\D/g, ''),
              password: form.adminPassword
            }
          }
        : {})
    };

    setSaving(true);
    try {
      const response = await api.createMainBranch(payload);
      if (!response?.success || !response?.branch?.id) {
        setError(response?.message || 'Failed to create main branch.');
        return;
      }
      await onCreated(response.branch);
      setForm(initialForm);
      setAddAdmin(false);
      setError('');
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to create main branch. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const fieldStyle = [styles.input, webInputReset];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Create Main Branch</Text>
              <Text style={styles.subtitle}>Add the main branch details and contact information.</Text>
            </View>
            <TouchableOpacity onPress={close} disabled={saving} style={styles.closeButton}>
              <Text style={styles.closeText}>×</Text>
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Main Branch Details</Text>
              <View style={styles.row}>
                <View style={styles.field}>
                  <Text style={styles.label}>Branch Name *</Text>
                  <TextInput
                    style={fieldStyle}
                    value={form.name}
                    onChangeText={(value) => updateForm('name', value)}
                    placeholder="e.g., Skanda International"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.label}>Branch Code *</Text>
                  <TextInput
                    style={fieldStyle}
                    value={form.code}
                    onChangeText={(value) => updateForm('code', value.toUpperCase())}
                    placeholder="e.g., SKD-MAIN"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="characters"
                  />
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Contact Details</Text>
              <View style={styles.row}>
                <View style={styles.field}>
                  <Text style={styles.label}>Contact Phone</Text>
                  <TextInput
                    style={fieldStyle}
                    value={form.phone}
                    onChangeText={(value) => updateForm('phone', value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit phone number"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    maxLength={10}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.label}>Contact Email</Text>
                  <TextInput
                    style={fieldStyle}
                    value={form.email}
                    onChangeText={(value) => updateForm('email', value)}
                    placeholder="name@example.com"
                    placeholderTextColor="#94A3B8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Address</Text>
              <Text style={styles.label}>Street Address</Text>
              <TextInput
                style={[fieldStyle, styles.multiline]}
                value={form.address}
                onChangeText={(value) => updateForm('address', value)}
                placeholder="Street, area, building"
                placeholderTextColor="#94A3B8"
                multiline
              />
              <View style={styles.row}>
                <View style={styles.field}>
                  <FloatingSelect
                    label="State / UT"
                    required
                    value={form.state}
                    options={INDIA_STATES_AND_UTS.map((state) => ({
                      label: `${state.name}${state.type === 'UT' ? ' (UT)' : ''}`,
                      value: state.name
                    }))}
                    onSelect={(state) => {
                      setForm((current) => ({ ...current, state, city: '', otherCity: '' }));
                    }}
                    placeholder="Select state / UT"
                  />
                </View>
                <View style={styles.field}>
                  <FloatingSelect
                    label="City"
                    required
                    value={form.city}
                    options={getCitiesForState(form.state)}
                    onSelect={(city) => {
                      setForm((current) => ({ ...current, city, otherCity: '' }));
                    }}
                    placeholder={form.state ? 'Select city' : 'Select state first'}
                    disabled={!form.state}
                  />
                  {form.city === 'Other' ? (
                    <TextInput
                      style={fieldStyle}
                      value={form.otherCity}
                      onChangeText={(value) => updateForm('otherCity', value)}
                      placeholder="Enter city"
                      placeholderTextColor="#94A3B8"
                    />
                  ) : null}
                </View>
                <View style={styles.field}>
                  <Text style={styles.label}>Pincode</Text>
                  <TextInput
                    style={fieldStyle}
                    value={form.pincode}
                    onChangeText={(value) => updateForm('pincode', value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6 digits"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <View style={styles.adminToggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Main Branch Admin (Optional)</Text>
                  <Text style={styles.helper}>Create an admin login now, or skip this section.</Text>
                </View>
                <Switch value={addAdmin} onValueChange={setAddAdmin} />
              </View>
              {addAdmin ? (
                <View style={styles.adminFields}>
                  <View style={styles.row}>
                    <View style={styles.field}>
                      <Text style={styles.label}>Admin Name *</Text>
                      <TextInput
                        style={fieldStyle}
                        value={form.adminName}
                        onChangeText={(value) => updateForm('adminName', value)}
                        placeholder="Full name"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Admin Email *</Text>
                      <TextInput
                        style={fieldStyle}
                        value={form.adminEmail}
                        onChangeText={(value) => updateForm('adminEmail', value)}
                        placeholder="admin@example.com"
                        placeholderTextColor="#94A3B8"
                        keyboardType="email-address"
                        autoCapitalize="none"
                      />
                    </View>
                  </View>
                  <View style={styles.row}>
                    <View style={styles.field}>
                      <Text style={styles.label}>Admin Mobile *</Text>
                      <TextInput
                        style={fieldStyle}
                        value={form.adminPhone}
                        onChangeText={(value) => updateForm('adminPhone', value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit mobile number"
                        placeholderTextColor="#94A3B8"
                        keyboardType="phone-pad"
                        maxLength={10}
                      />
                    </View>
                    <View style={styles.field}>
                      <PasswordInput
                        label="Temporary Password *"
                        value={form.adminPassword}
                        onChangeText={(value) => updateForm('adminPassword', value)}
                        placeholder="At least 8 characters"
                        placeholderTextColor="#94A3B8"
                        autoComplete="new-password"
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity onPress={close} disabled={saving} style={styles.cancelButton}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={submit} disabled={saving} style={[styles.submitButton, saving && { opacity: 0.65 }]}>
              {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.submitText}>Create Main Branch</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden'
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  },
  title: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  subtitle: { fontSize: 12, color: '#64748B', marginTop: 4 },
  closeButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 26, lineHeight: 28, color: '#64748B' },
  content: { padding: 20, gap: 12 },
  section: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    gap: 10
  },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  field: { flex: 1, minWidth: 180 },
  label: { fontSize: 11.5, fontWeight: '700', color: '#475569', marginBottom: 5 },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 8,
    color: '#0F172A',
    fontSize: 13
  },
  multiline: { minHeight: 68, textAlignVertical: 'top' },
  adminToggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  helper: { fontSize: 11.5, color: '#64748B', marginTop: 3 },
  adminFields: { gap: 10, marginTop: 4 },
  errorBox: {
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    padding: 10
  },
  errorText: { color: '#B91C1C', fontSize: 12.5, fontWeight: '700' },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0'
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1'
  },
  cancelText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  submitButton: {
    minWidth: 150,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: '#1D4ED8'
  },
  submitText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }
});