// Signs Android release builds (APK and AAB) with your own upload key.
// The key lives in android-keys/ (outside android/, so `expo prebuild --clean` never deletes it).
// scripts/build-all.sh creates it the first time. Without it, builds fall back to the debug key.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// quran-app: release signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;

    const releaseConfig = `signingConfigs {
        ${MARK}
        release {
            def keyProps = new Properties()
            def keyFile = new File(rootProject.projectDir, '../android-keys/keystore.properties')
            if (keyFile.exists()) { keyFile.withInputStream { keyProps.load(it) } }
            if (keyProps['storeFile']) {
                storeFile new File(rootProject.projectDir, '../android-keys/' + keyProps['storeFile'])
                storePassword keyProps['storePassword']
                keyAlias keyProps['keyAlias']
                keyPassword keyProps['keyPassword']
            }
        }
`;
    if (!/signingConfigs \{\n/.test(g)) throw new Error('withReleaseSigning: signingConfigs block not found in app/build.gradle');
    g = g.replace(/signingConfigs \{\n/, releaseConfig);

    const releaseUse = /(signed-apk-android\.?\s*\n\s*)signingConfig signingConfigs\.debug/;
    if (!releaseUse.test(g)) throw new Error('withReleaseSigning: release buildType signingConfig not found');
    g = g.replace(
      releaseUse,
      "$1signingConfig new File(rootProject.projectDir, '../android-keys/keystore.properties').exists() ? signingConfigs.release : signingConfigs.debug",
    );
    cfg.modResults.contents = g;
    return cfg;
  });
};
