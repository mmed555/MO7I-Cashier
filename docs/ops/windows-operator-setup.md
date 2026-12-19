# Windows operator setup — clone full repo and publish builds

Arabic + English steps to download the **entire** private `MUQTAREN Cashier` project from GitHub on your Windows PC, then run the interactive release launcher.

## 1) أدوات مرة واحدة (prerequisites)

| Tool | Why |
|------|-----|
| [Git for Windows](https://git-scm.com/download/win) | `git clone` / pull |
| [GitHub CLI `gh`](https://cli.github.com/) | Private repo clone + backup Releases upload |
| [Flutter SDK](https://docs.flutter.dev/get-started/install/windows) | Build Android + Windows |
| **Windows Developer Mode** | Flutter plugins need symlinks (`start ms-settings:developers`) |
| Android Studio / Android SDK | `flutter build apk` |
| [Inno Setup 6](https://jrsoftware.org/isdl.php) | Windows `setup.exe` (`ISCC.exe`) |
| OpenSSH Client **or** [PuTTY](https://www.chiark.greenend.org.uk/~sgtatham/putty/) `pscp` | Upload to CDN (use **PuTTY pscp** if you only have a VPS password) |

### Developer Mode (required for Windows Flutter build)

If you see `Building with plugins requires symlink support`:

```bat
start ms-settings:developers
```

Turn **Developer Mode** ON → close the terminal → open a **new** one → run `build-windows-release.bat` again.

In PowerShell (Admin) you can enable OpenSSH Client:

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Client~~~~0.0.1.0
```

## 2) تسجيل الدخول لـ GitHub (private repo)

```bat
gh auth login
```

اختَر GitHub.com → HTTPS → login من المتصفح، بحساب عنده صلاحية على `mmed555/MO7I-Cashier`.

تحقق:

```bat
gh auth status
gh repo view mmed555/MO7I-Cashier
```

## 3) تنزيل المشروع كامل من GitHub

من مجلد تشتغل فيه (مثال `D:\src`):

```bat
cd /d D:\src
gh repo clone mmed555/MO7I-Cashier
cd MUQTAREN Cashier
git checkout main
git pull origin main
```

ده ينزّل الريبو **كامل** (backend / web / Flutter apps / scripts)، مش ملفات البناء لوحدها.

بديل بدون `gh` (لو عندك SSH key على GitHub):

```bat
git clone git@github.com:mmed555/MO7I-Cashier.git
cd MUQTAREN Cashier
```

## 4) إعداد `publish.env` (CDN + اختياري Flutter)

```bat
copy scripts\windows\publish.env.example scripts\windows\publish.env
notepad scripts\windows\publish.env
```

حدّث على الأقل:

```
RELEASES_HOST=187.126.11.41
RELEASES_USER=root
RELEASES_REMOTE_ROOT=/www/wwwroot/releases.muqtaren.com
RELEASES_BASE_URL=https://releases.muqtaren.com
RELEASES_SSH_KEY=C:\Users\YOU\.ssh\id_ed25519
```

- المفتاح لازم يوصل لسيرفر الـ VPS (نفس اللي استخدمناه لـ `releases.muqtaren.com`).
- لو مفيش مفتاح: ثبّت PuTTY وضع `RELEASES_PASSWORD=...` بدل المفتاح.
- لو Flutter مش على PATH: `FLUTTER_ROOT=E:\flutter`

`publish.env` **متتجاهل من git** — متترفعوش.

## 5) تشغيل الملف التفاعلي

من جذر المشروع:

```bat
build-windows-release.bat
```

هتظهر قائمة:

1. سحب آخر `main` + بناء الاثنين + نشر  
2. سحب `main` + ويندوز فقط + نشر  
3. سحب `main` + أندرويد فقط + نشر  
4–6. بناء بدون سحب git  
7. بناء محلي بدون رفع  
8. فحص الأدوات فقط  

لو السكريبت وقف على `Working tree is not clean` وظهرَت ملفات `generated_plugin_registrant` / `generated_plugins.cmake` / `GeneratedPluginRegistrant.swift`، دي ملفات Flutter بتتولد لوحدها. النسخة الحالية من السكريبت بترجّعها قبل السحب. لو لسه على سكريبت قديم، من جذر المشروع:

```bat
git checkout -- apps/desktop/linux/flutter apps/desktop/macos/Flutter/GeneratedPluginRegistrant.swift apps/desktop/windows/flutter
```

بعدها شغّل `build-windows-release.bat` تاني. أي تعديل حقيقي في الكود لسه هيوقف السكريبت.

لو البناء وقف على `No target "mo7i_desktop"`، ده كاش CMake قديم بعد تغيير اسم الـ exe. امسح مجلد البناء المحلي ثم أعد التشغيل:

```bat
rmdir /s /q apps\desktop\build\windows
```

النسخة الحالية من السكريبت بتمسح الكاش ده لوحدها قبل `flutter build windows`.

النشر الافتراضي:

- يرفع على **CDN** ويحدّث `update.json` (التطبيق يقرأ منه)  
- ويرفع **نسخة احتياطية** على GitHub Releases الخاص  

تعطيل الرفع على GitHub فقط: مرّر `-SkipGitHub` بعد ما تختار من سطر الأوامر، مثال:

```bat
build-windows-release.bat -Target Both -SkipGitHub
```

## 6) بعد النجاح

- أندرويد: `https://releases.muqtaren.com/android/update.json`  
- ويندوز: `https://releases.muqtaren.com/windows/update.json`  
- التطبيق المبني مسبقاً لازم يكون من `main` بعد PR قناة CDN عشان يقرأ الهوست ده.

تفاصيل تقنية: [windows-desktop-release.md](./windows-desktop-release.md) · [client-update-releases.md](./client-update-releases.md)
