import fs from 'node:fs';
import path from 'node:path';

const mobileDir = process.cwd();
const androidDir = path.join(mobileDir, 'android');
const appSrcDir = path.join(androidDir, 'app', 'src', 'main');
const pkgDir = path.join(appSrcDir, 'java', 'com', 'relax', 'app');
const drawableDir = path.join(appSrcDir, 'res', 'drawable');
const xmlDir = path.join(appSrcDir, 'res', 'xml');

fs.mkdirSync(pkgDir, { recursive: true });
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(xmlDir, { recursive: true });

for (const file of [
  'RelaxMediaService.java',
  'RelaxAudioPlugin.java',
  'RelaxBubble.java',
  'RelaxUpdaterPlugin.java',
  'RelaxGoogleAuthPlugin.java',
]) {
  fs.copyFileSync(
    path.join(mobileDir, 'native-android', file),
    path.join(pkgDir, file),
  );
}

fs.copyFileSync(
  path.join(mobileDir, 'native-android', 'ic_relax_notification.xml'),
  path.join(drawableDir, 'ic_relax_notification.xml'),
);

fs.copyFileSync(
  path.join(mobileDir, 'native-android', 'file_paths.xml'),
  path.join(xmlDir, 'file_paths.xml'),
);

// 1. Add Media3 dependencies & optional CI versionCode/versionName to app/build.gradle
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
let appGradle = fs.readFileSync(appGradlePath, 'utf8');
if (!appGradle.includes('media3-exoplayer')) {
  appGradle = appGradle.replace(
    /dependencies\s*\{/,
    `dependencies {
    implementation "androidx.media3:media3-common:1.4.1"
    implementation "androidx.media3:media3-datasource:1.4.1"
    implementation "androidx.media3:media3-exoplayer:1.4.1"
    implementation "androidx.media3:media3-session:1.4.1"
    implementation "com.google.android.gms:play-services-auth:21.2.0"`,
  );
}
if (process.env.RELAX_VERSION_CODE) {
  appGradle = appGradle.replace(/versionCode\s+\d+/, `versionCode ${process.env.RELAX_VERSION_CODE}`);
}
if (process.env.RELAX_VERSION_NAME) {
  appGradle = appGradle.replace(/versionName\s+"[^"]*"/, `versionName "${process.env.RELAX_VERSION_NAME}"`);
}
fs.writeFileSync(appGradlePath, appGradle);

// 2. Patch AndroidManifest.xml with foreground media playback permissions, installer permission, FileProvider & RelaxMediaService
const manifestPath = path.join(appSrcDir, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
const perms = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.REQUEST_INSTALL_PACKAGES',
];
for (const perm of perms) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace(
      '<application',
      `<uses-permission android:name="${perm}" />\n    <application`,
    );
  }
}

manifest = manifest.replace(
  /<service\s+android:name="\.RelaxPlaybackService"[\s\S]*?<\/service>\s*/g,
  '',
);

if (!manifest.includes('RelaxMediaService')) {
  manifest = manifest.replace(
    '</application>',
    `    <service
            android:name=".RelaxMediaService"
            android:foregroundServiceType="mediaPlayback"
            android:exported="true">
            <intent-filter>
                <action android:name="androidx.media3.session.MediaSessionService" />
            </intent-filter>
        </service>
    </application>`,
  );
}

if (!manifest.includes('androidx.core.content.FileProvider')) {
  manifest = manifest.replace(
    '</application>',
    `    <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>`,
  );
}
fs.writeFileSync(manifestPath, manifest);

// 3. Register RelaxAudioPlugin & RelaxUpdaterPlugin in MainActivity
const mainActivityJava = path.join(pkgDir, 'MainActivity.java');
const mainActivityKt = path.join(pkgDir, 'MainActivity.kt');
if (fs.existsSync(mainActivityJava)) {
  let src = fs.readFileSync(mainActivityJava, 'utf8');
  if (!src.includes('RelaxAudioPlugin')) {
    src = src.replace(
      'public class MainActivity extends BridgeActivity {}',
      `import android.os.Bundle;\n\npublic class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(RelaxAudioPlugin.class);\n        registerPlugin(RelaxUpdaterPlugin.class);\n        registerPlugin(RelaxGoogleAuthPlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n}`,
    );
    fs.writeFileSync(mainActivityJava, src);
  }
} else if (fs.existsSync(mainActivityKt)) {
  let src = fs.readFileSync(mainActivityKt, 'utf8');
  if (!src.includes('RelaxAudioPlugin')) {
    src = src.replace(
      'class MainActivity : BridgeActivity()',
      `import android.os.Bundle\n\nclass MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        registerPlugin(RelaxAudioPlugin::class.java)\n        registerPlugin(RelaxUpdaterPlugin::class.java)\n        registerPlugin(RelaxGoogleAuthPlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }\n}`,
    );
    fs.writeFileSync(mainActivityKt, src);
  }
}

console.log('Applied Android Media3 & Updater overlay successfully.');

// Generated after cap sync, including clean CI builds. Match the white disc in SplashScreen.tsx.
const resRoot = path.join(appSrcDir, 'res');
const xmlNS = 'xmlns:android="http://schemas.android.com/apk/res/android"';
function resource(name, xml) {
  const output = path.join(resRoot, name);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, xml.trim() + '\n');
}
for (const dir of fs.readdirSync(resRoot)) {
  const stale = dir.startsWith('drawable') ? ['splash.png', 'ic_launcher_foreground.xml', 'ic_launcher_background.xml']
    : dir.startsWith('mipmap') ? ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'] : [];
  for (const name of stale) fs.rmSync(path.join(resRoot, dir, name), { force: true });
}
const black = '#FF000000';
const white = '#FFFFFFFF';
function circle(radius) {
  return `M${54-radius},54a${radius},${radius} 0,1 0,${radius*2},0a${radius},${radius} 0,1 0,-${radius*2},0Z`;
}
function disc(dp, radius, legacy = false) {
  const k = radius / 24;
  return `<vector ${xmlNS} android:width="${dp}dp" android:height="${dp}dp"
    android:viewportWidth="108" android:viewportHeight="108">
    ${legacy ? `<path android:fillColor="${black}" android:pathData="${circle(53)}"/>` : ''}
    <path android:fillColor="${white}" android:pathData="${circle(radius)}"/>
    <group android:pivotX="54" android:pivotY="54" android:scaleX="${k}" android:scaleY="${k}">
        <path android:fillColor="${black}" android:pathData="${circle(11)}"/>
        <path android:fillColor="${white}" android:pathData="${circle(9)}"/>
        <path android:fillColor="${black}" android:pathData="${circle(3)}"/>
        <path android:fillColor="${white}" android:pathData="${circle(1)}"/>
        <path android:strokeColor="${black}" android:strokeWidth="2" android:strokeLineCap="round"
            android:pathData="M48,54c0,-1.7 0.7,-3.2 1.8,-4.2 M60,54c0,1.7 -0.7,3.2 -1.8,4.2"/>
    </group>
</vector>`;
}
resource('values/ic_launcher_background.xml', `<resources><color name="ic_launcher_background">${black}</color></resources>`);
resource('drawable/relax_foreground.xml', disc(108, 31));
resource('drawable/relax_start.xml', disc(80, 54));
resource('drawable/relax_system_start.xml', disc(288, 15));
resource('drawable/splash.xml', `<layer-list ${xmlNS}>
    <item android:drawable="@android:color/black"/>
    <item android:gravity="center" android:width="80dp" android:height="80dp" android:drawable="@drawable/relax_start"/>
</layer-list>`);
for (const name of ['ic_launcher','ic_launcher_round']) {
  resource('mipmap/' + name + '.xml', disc(48, 42, true));
  resource('mipmap-anydpi-v26/' + name + '.xml', `<adaptive-icon ${xmlNS}>
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/relax_foreground"/>
</adaptive-icon>`);
}
const themes = path.join(resRoot, 'values/styles.xml');
const baseThemes = fs.readFileSync(themes, 'utf8');
const launch = /<style name="AppTheme\.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/;
if (!launch.test(baseThemes)) throw Error('Missing Android launch style');
const launchStyle = `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:windowBackground">@drawable/splash</item>
        <item name="android:statusBarColor">@android:color/black</item>
        <item name="android:navigationBarColor">@android:color/black</item>
        <item name="windowSplashScreenBackground">@android:color/black</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/relax_system_start</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>`;
fs.writeFileSync(themes, baseThemes.replace(launch, launchStyle)
  .replace(/<item name="android:background">@null<\/item>(?:\s*<item name="android:windowBackground">@android:color\/black<\/item>)*/, '<item name="android:background">@null</item>\n        <item name="android:windowBackground">@android:color/black</item>'));
resource('values-v31/relax_launch.xml', '<resources>\n    ' + launchStyle.replace('</style>',
  `    <item name="android:windowSplashScreenBackground">@android:color/black</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/relax_system_start</item>
    </style>`) + '\n</resources>');
