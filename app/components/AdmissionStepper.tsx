import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface StepperProps {
  currentStep: number;
  onSelectStep?: (step: number) => void;
  maxUnlockedStep?: number;
}

const STEPS = [
  { step: 1, label: 'Student Details' },
  { step: 2, label: 'Programme' },
  { step: 3, label: 'Board Selection' },
  { step: 4, label: 'Curriculum & Subjects' },
  { step: 5, label: 'Parent / Guardian' },
  { step: 6, label: 'Previous Education' },
  { step: 7, label: 'Facilities & Documents' },
  { step: 8, label: 'Review & Submit' },
];

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const AdmissionStepper: React.FC<StepperProps> = ({
  currentStep,
  onSelectStep,
  maxUnlockedStep = 8,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.grid}>
        {STEPS.map((item, idx) => {
          const isDone = item.step < currentStep;
          const isCurrent = item.step === currentStep;
          const canClick = Boolean(onSelectStep && item.step <= Math.max(maxUnlockedStep, currentStep));
          const isWide = idx >= 6;

          return (
            <TouchableOpacity
              key={item.step}
              disabled={!canClick}
              onPress={() => canClick && onSelectStep?.(item.step)}
              activeOpacity={0.85}
              style={[
                styles.stepCard,
                isWide && styles.stepCardWide,
                isCurrent && styles.stepCardCurrent,
                isDone && styles.stepCardDone,
                webNoOutline,
              ]}
            >
              <View style={styles.topRow}>
                <View
                  style={[
                    styles.circle,
                    isCurrent && styles.circleCurrent,
                    isDone && styles.circleDone,
                  ]}
                >
                  <Text
                    style={[
                      styles.circleText,
                      (isCurrent || isDone) && styles.circleTextLight,
                    ]}
                  >
                    {isDone ? '✓' : item.step}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    isCurrent && styles.labelCurrent,
                    isDone && styles.labelDone,
                  ]}
                >
                  {item.label}
                </Text>
              </View>
              <View
                style={[
                  styles.bar,
                  isCurrent && styles.barCurrent,
                  isDone && styles.barDone,
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stepCard: {
    flexBasis: '15.5%',
    flexGrow: 1,
    minWidth: 110,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 9,
    gap: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepCardWide: {
    flexBasis: '48%',
    minWidth: 200,
  },
  stepCardCurrent: {
    backgroundColor: '#EFF6FF',
    borderColor: '#1D4ED8',
  },
  stepCardDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCurrent: {
    backgroundColor: '#1D4ED8',
  },
  circleDone: {
    backgroundColor: '#16A34A',
  },
  circleText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  circleTextLight: {
    color: '#FFFFFF',
  },
  label: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  labelCurrent: {
    color: '#1D4ED8',
  },
  labelDone: {
    color: '#15803D',
  },
  bar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
  },
  barCurrent: {
    backgroundColor: '#1D4ED8',
  },
  barDone: {
    backgroundColor: '#16A34A',
  },
});

export default AdmissionStepper;
