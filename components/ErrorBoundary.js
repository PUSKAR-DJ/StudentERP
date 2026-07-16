// components/ErrorBoundary.js
//
// Root-level Error Boundary to catch JavaScript errors in children,
// prevent black/white screens of death, and present a premium recovery UI card.

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled JS Crash caught by ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleRestart = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.emoji}>⚠️</Text>
            <Text style={styles.title}>Something Went Wrong</Text>
            <Text style={styles.description}>
              An unexpected error occurred and the application was unable to continue rendering.
            </Text>

            {this.state.error && (
              <View style={styles.errorLogs}>
                <Text style={styles.errorTitle}>Error Signature:</Text>
                <ScrollView style={styles.scrollBox} nestedScrollEnabled>
                  <Text style={styles.errorText}>{this.state.error.toString()}</Text>
                  {__DEV__ && this.state.errorInfo && (
                    <Text style={styles.stackText}>{this.state.errorInfo.componentStack}</Text>
                  )}
                </ScrollView>
              </View>
            )}

            <TouchableOpacity style={styles.btn} onPress={this.handleRestart}>
              <Text style={styles.btnText}>Restart Session</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f1115',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#1c1f26',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  emoji: { fontSize: 44, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 8 },
  description: {
    color: '#888',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  errorLogs: {
    width: '100%',
    backgroundColor: '#0f1115',
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
    maxHeight: 150,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  errorTitle: { color: '#ff6b6b', fontSize: 11, fontWeight: '600', marginBottom: 4 },
  scrollBox: { flex: 1 },
  errorText: { color: '#fff', fontSize: 11, fontFamily: 'monospace' },
  stackText: { color: '#888', fontSize: 10, fontFamily: 'monospace', marginTop: 4 },
  btn: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
