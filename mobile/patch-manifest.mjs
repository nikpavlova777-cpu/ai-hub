// Посилання orbita-hub.github.io/app/… (QR-код підключення) відкриваються в застосунку
import fs from 'fs';
const p = 'android/app/src/main/AndroidManifest.xml';
let s = fs.readFileSync(p, 'utf8');
const filter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="orbita-hub.github.io" android:pathPrefix="/app" />
            </intent-filter>`;
if (!s.includes('orbita-hub.github.io')) s = s.replace(/(<category android:name="android.intent.category.LAUNCHER"\s*\/>\s*<\/intent-filter>)/, `$1${filter}`);
if (!s.includes('orbita-hub.github.io')) throw new Error('не вдалося додати intent-filter');
fs.writeFileSync(p, s);
console.log('manifest patched');
