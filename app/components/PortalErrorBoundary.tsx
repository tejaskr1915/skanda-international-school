import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, borderRadius, spacing } from '../theme/theme';

interface Props {
  children: React.ReactNode;
  resetKey?: string;
  onBackToDashboard?: () => void;
}

interface State {
  hasError: boolean;
}

export class PortalErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: any) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.error('PortalErrorBoundary caught:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.wrap}>
          <View style={styles.card}>
            <Text style={styles.title}>⚠️ Unable to Load Section</Text>
            <Text style={styles.msg}>
              This section couldn't load right now. Please try again or return to the dashboard.
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={styles.btn}
                onPress={() => this.setState({ hasError: false })}
              >
                <Text style={styles.btnText}>Reload View</Text>
              </TouchableOpacity>
              {this.props.onBackToDashboard && (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => {
                    this.setState({ hasError: false });
                    this.props.onBackToDashboard?.();
                  }}
                >
                  <Text style={styles.secondaryBtnText}>Back to Dashboard</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC', padding: spacing.lg },
  card: { maxWidth: 440, width: '100%', backgroundColor: '#FFFFFF', borderRadius: borderRadius.xl, padding: spacing.xl, borderWidth: 1, borderColor: '#BFDBFE' },
  title: { fontSize: 18, fontWeight: '900', color: colors.brandDark, marginBottom: 8 },
  msg: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginBottom: 16 },
  btnRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  btn: { flex: 1, minWidth: 130, backgroundColor: colors.brandPrimary, paddingVertical: 10, paddingHorizontal: 14, borderRadius: borderRadius.md, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryBtn: { flex: 1, minWidth: 130, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', paddingVertical: 10, paddingHorizontal: 14, borderRadius: borderRadius.md, alignItems: 'center' },
  secondaryBtnText: { color: colors.brandPrimary, fontSize: 13, fontWeight: '800' }
});
