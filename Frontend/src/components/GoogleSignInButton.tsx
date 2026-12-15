import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/src/theme';

type GoogleSignInButtonProps = {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
};

export function GoogleSignInButton({
  onPress,
  loading = false,
  disabled = false,
}: Readonly<GoogleSignInButtonProps>) {
  const isDisabled = loading || disabled;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Google ile devam et"
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed ? styles.buttonPressed : null,
        isDisabled ? styles.buttonDisabled : null,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors.textPrimary} />
      ) : (
        <>
          <View style={styles.iconContainer}>
            <Text style={styles.icon}>G</Text>
          </View>
          <Text style={styles.title}>Google</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cfcda0',
    backgroundColor: '#e3e2b5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  buttonPressed: {
    backgroundColor: '#d8d7a6',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  iconContainer: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    color: '#2563eb',
    fontSize: 19,
    fontWeight: '900',
  },
  title: {
    color: '#262415',
    fontSize: 15,
    fontWeight: '700',
  },
});
