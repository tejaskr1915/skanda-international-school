import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, borderRadius, spacing } from '../theme/theme';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class PortalErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: any) {
    console.error('PortalErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.wrap}>
          <View style={styles.card}>
            <Text style={styles.title}>⚠️ Portal View Recovery</Text>
            <Text style={styles.msg}>{this.state.errorMessage}</Text>
            <TouchableOpacity
              style={styles.btn}
              onPress={() => this.setState({ hasError: false, errorMessage: '' })}
            >
              <Text style={styles.btnText}>Reload View</Text>
            </TouchableOpacity>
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
  msg: { fontSize: 13, color: colors.textSecondary, marginBottom: 16 },
  btn: { backgroundColor: colors.brandPrimary, paddingVertical: 10, borderRadius: borderRadius.md, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' }
});
