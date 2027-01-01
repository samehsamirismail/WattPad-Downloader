# Android app

The app shows the Samir Bookstore website full screen. It adds the phone's file picker, saves finished books to Downloads, and makes the back button work. It needs Android 10 or later, with Android System WebView and Chrome kept up to date in the Play Store.

The app holds no stories and does not work without the website. It needs a connection to the site at all times.

## Install it

1. On the phone, open [samir-bookstore-0.2.0.apk](samir-bookstore-0.2.0.apk) and press the download button.
2. Open the file. Android asks you to allow installs from your browser, because the app does not come from Google Play.
3. Open Samir Bookstore. It opens https://samir-bookstore.onrender.com. If nobody has visited for a while, the first page takes about a minute.

## Use it with a site on your own computer

The APK here always opens the trial site. Empty `siteUrl` in `gradle.properties` and [build the app](#build-it) first. It then asks for an address. The phone and the computer must be on the same Wi-Fi.

1. Set the project up as in [SETUP.md](../../SETUP.md), parts 1 to 3.
2. Find the computer's address on your network, such as `192.168.1.20`.
3. In `.env`, set `APP_ORIGIN=http://192.168.1.20:3000`. Without this, sign-in from the phone is refused. While it is set, open the site at that address on the computer too.
4. Run `pnpm build`, then `pnpm start`.
5. Enter `192.168.1.20:3000` in the app.

If the site does not open, check that the computer's firewall allows port 3000. On Windows with WSL 2, the port also has to be forwarded to WSL.

Plain HTTP works only for addresses on a home network. Every other address must use HTTPS.

To change the address later, hold the app's icon and choose "Change address".

## Change the site it opens

Put the address in `gradle.properties` as `siteUrl`, raise `versionCode` and `versionName` in `app/build.gradle`, and build again. The app then opens the site at once and no longer asks for an address.

## Build it

You need JDK 17 or later and the Android SDK with platform 36. Run this in `apps/android`:

```bash
./gradlew testDebugUnitTest lintRelease assembleRelease
```

The APK lands in `app/build/outputs/apk/release`. It is unsigned unless `keystore.properties` exists in this folder, or `KEYSTORE_PROPERTIES` holds the path of such a file:

```
storeFile=release.jks
storePassword=
keyAlias=
keyPassword=
```

`storeFile` is relative to the properties file. Keep both files out of git and keep a backup. Android only installs an update that was signed with the same key.

## Known gaps

- An earlier build opened the home page on a simulated Android 11 phone. Sign-in, file upload, downloads and real phones have not been tested.
- Facebook and Apple sign-in open in the browser, so they do not sign you in to the app.
- Nobody has published it on Google Play.
