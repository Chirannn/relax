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
    implementation platform("org.jetbrains.kotlin:kotlin-bom:1.9.24")
    implementation "androidx.media3:media3-common:1.4.1"
    implementation "androidx.media3:media3-datasource:1.4.1"
    implementation "androidx.media3:media3-exoplayer:1.4.1"
    implementation "androidx.media3:media3-session:1.4.1"
    implementation "androidx.credentials:credentials:1.3.0"
    implementation "androidx.credentials:credentials-play-services-auth:1.3.0"
    implementation "com.google.android.libraries.identity.googleid:googleid:1.1.1"`,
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
