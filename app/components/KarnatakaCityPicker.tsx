import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KARNATAKA_CITIES } from '../constants/karnatakaCities';

interface KarnatakaCityPickerProps {
  value: string;
  onChange: (city: string) => void;
}

const webReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : undefined;

export const KarnatakaCityPicker: React.FC<KarnatakaCityPickerProps> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const isPreset = useMemo(
    () => KARNATAKA_CITIES.some((c) => c !== 'Other' && c.toLowerCase() === String(value || '').trim().toLowerCase()),
    [value]
  );
  const [otherMode, setOtherMode] = useState(Boolean(value && !isPreset));

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return KARNATAKA_CITIES;
    return KARNATAKA_CITIES.filter((c) => c.toLowerCase().includes(q));
  }, [search]);

  const handleSelect = (cityOption: string) => {
    setOpen(false);
    setSearch('');
    if (cityOption === 'Other') {
      setOtherMode(true);
      onChange('');
    } else {
      setOtherMode(false);
      onChange(cityOption);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <TouchableOpacity
        style={[styles.trigger, webReset]}
        onPress={() => setOpen((v) => !v)}
        activeOpacity={0.8}
      >
        <Text style={[styles.triggerText, !value && !otherMode && styles.placeholderText]} numberOfLines={1}>
          {otherMode ? 'Other (Custom City)' : value || 'Select City (Karnataka) *'}
        </Text>
        <Text style={styles.arrow}>{open ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {open && (
        <View style={styles.dropdownCard}>
          <TextInput
            style={[styles.searchInput, webReset]}
            value={search}
            onChangeText={setSearch}
            placeholder="Search Karnataka city..."
            placeholderTextColor="#94A3B8"
          />
          <ScrollView nestedScrollEnabled style={{ maxHeight: 190 }} keyboardShouldPersistTaps="handled">
            {filteredCities.map((c) => {
              const selected = (c === 'Other' && otherMode) || (!otherMode && value === c);
              return (
                <TouchableOpacity
                  key={c}
                  style={[styles.optionRow, selected && styles.optionRowActive]}
                  onPress={() => handleSelect(c)}
                >
                  <Text style={[styles.optionText, selected && styles.optionTextActive]}>
                    {selected ? `✓ ${c}` : c}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {otherMode && (
        <TextInput
          style={[styles.customInput, webReset]}
          value={value}
          onChangeText={onChange}
          placeholder="Enter custom city name *"
          placeholderTextColor="#94A3B8"
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  trigger: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  triggerText: { fontSize: 13, color: '#0F172A', fontWeight: '600', flex: 1 },
  placeholderText: { color: '#94A3B8', fontWeight: '400' },
  arrow: { fontSize: 11, color: '#64748B' },
  dropdownCard: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    padding: 6,
    gap: 6,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  optionRow: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
  },
  optionRowActive: { backgroundColor: '#EFF6FF' },
  optionText: { fontSize: 12.5, color: '#334155', fontWeight: '500' },
  optionTextActive: { color: '#1D4ED8', fontWeight: '700' },
  customInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
});

export default KarnatakaCityPicker;
