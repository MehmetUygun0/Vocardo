const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
const googlePlugin = iosClientId
  ? [
      'react-native-nitro-google-signin',
      {
        iosUrlScheme: `com.googleusercontent.apps.${iosClientId.replace(
          /\.apps\.googleusercontent\.com$/,
          '',
        )}`,
      },
    ]
  : null;

module.exports = function createAppConfig({ config }) {
  return {
    ...config,
    plugins: googlePlugin ? [...config.plugins, googlePlugin] : config.plugins,
  };
};
