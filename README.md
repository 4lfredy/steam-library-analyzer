<div align="center">

# Steam Library Analyzer

**See your whole Steam library at a glance — playtime, installed size, genres, unplayed games and forgotten titles — in a beautiful Persian (RTL) desktop app.**

[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6?logo=windows&logoColor=white)](#)
[![.NET](https://img.shields.io/badge/.NET-9.0-512BD4?logo=dotnet&logoColor=white)](#)
[![License](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)
[![Release](https://img.shields.io/github/v/release/4lfredy/steam-library-analyzer?color=66c0f4)](../../releases/latest)

<img src="docs/screenshots/main.jpg" alt="Steam Library Analyzer" width="860">

</div>

---

<div dir="rtl">

## ✨ معرفی

**Steam Library Analyzer** کتابخانهٔ استیم شما را به‌صورت محلی می‌خواند (بدون نیاز به ورود یا API Key) و یک داشبورد کامل می‌سازد: چند بازی دارید، چند ساعت بازی کرده‌اید، چقدر فضای دیسک اشغال شده، کدام بازی‌ها را نصب کرده‌اید ولی هرگز بازی نکرده‌اید و کدام بازی‌ها را بیش از یک سال است که اجرا نکرده‌اید.

### 🚀 امکانات

- **اسکن کامل کتابخانه** — خواندن `libraryfolders.vdf`، فایل‌های `appmanifest_*.acf` همهٔ کتابخانه‌ها و `localconfig.vdf` برای ساعت بازی و آخرین اجرا.
- **کارت‌های خلاصه** — تعداد بازی‌ها، مجموع ساعت بازی، حجم بازی‌های نصب‌شده و بازی‌های نصب‌شدهٔ بازی‌نشده.
- **نمودار ۱۰ بازی برتر** بر اساس ساعت بازی.
- **نمودار وضعیت کتابخانه** — نصب‌شده و بازی‌شده / نصب‌شده و بازی‌نشده / حذف‌شده ولی بازی‌شده.
- **نمودار ژانرها** — با دریافت اطلاعات از فروشگاه استیم (نام، ژانر و تصویر بازی‌ها).
- **لیست بازی‌ها** با تصویر، ساعت بازی، حجم، آخرین اجرا، ژانر و برچسب‌های «نصب‌شده / بازی‌نشده / ۲ هفتهٔ اخیر».
- **فیلتر و مرتب‌سازی** — جستجو، نصب‌شده، نصب‌نشده، بازی‌نشده، فراموش‌شده (بیش از ۱ سال) و مرتب‌سازی بر اساس ساعت، حجم، آخرین اجرا یا نام.
- **بینش‌ها** — بیشترین زمان بازی، فعال‌ترین بازی دو هفتهٔ اخیر، بزرگ‌ترین بازی نصب‌شده، میانگین زمان بازی و…
- **خروجی CSV** از کل کتابخانه.
- **رابط کاربری فارسی (RTL)** با تم ناوی و آبی استیم.

### 📸 تصاویر

| داشبورد | نمودار ژانرها |
| --- | --- |
| <img src="docs/screenshots/main.jpg" width="420"> | <img src="docs/screenshots/genres.jpg" width="420"> |

| مرتب‌سازی بر اساس حجم | بینش‌ها |
| --- | --- |
| <img src="docs/screenshots/sorted.jpg" width="420"> | <img src="docs/screenshots/insights.jpg" width="420"> |

### 📥 نصب

1. آخرین نسخهٔ نصب‌کننده را از بخش [Releases](../../releases/latest) دانلود کنید: **`SteamLibraryAnalyzer-Setup-1.0.0.exe`**
2. نصب‌کننده را اجرا کنید — نیازی به نصب .NET یا هیچ پیش‌نیاز دیگری نیست.
3. برنامه را از روی دسکتاپ یا منوی Start اجرا کنید.

### 🎮 استفاده

1. برنامه به‌صورت خودکار کتابخانهٔ استیم را اسکن می‌کند (مسیر Steam از رجیستری ویندوز خوانده می‌شود).
2. برای دریافت نام و ژانر بازی‌ها از فروشگاه استیم، دکمهٔ **«دریافت اطلاعات فروشگاه»** را بزنید (نتایج ذخیره می‌شوند).
3. با فیلترها بازی‌های نصب‌شده ولی بازی‌نشده یا فراموش‌شده را پیدا کنید.
4. با **«خروجی CSV»** کل کتابخانه را ذخیره کنید.

### 🛠 ساخت از سورس

پیش‌نیاز: [.NET 9 SDK](https://dotnet.microsoft.com/download) روی ویندوز.

```powershell
dotnet build desktop\SteamLibraryAnalyzer.csproj -c Release

dotnet publish desktop\SteamLibraryAnalyzer.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -o dist
```

### 🧱 ساختار پروژه

```
steam-library-analyzer/
├─ desktop/             پوستهٔ WinForms + WebView2 (C#) + پارسر VDF و اسکنر کتابخانه
├─ wwwroot/             رابط کاربری (HTML/CSS/JS + ECharts، RTL)
├─ installer/           اسکریپت Inno Setup برای ساخت فایل نصبی
├─ docs/screenshots/    تصاویر مستندات
└─ README.md
```

### 🧰 تکنولوژی‌ها

- **C# / .NET 9** (WinForms) + **WebView2** با نگاشت میزبان مجازی `app.local` و پل پیام‌رسانی برای اسکن کتابخانه و درخواست‌های HTTP
- **HTML / CSS / JavaScript** خالص + **ECharts 5.5** برای نمودارها
- **Inno Setup** برای نصب‌کننده (فارسی و انگلیسی)

### 📄 لایسنس

این پروژه تحت لایسنس [MIT](LICENSE) منتشر شده است. Steam و نام بازی‌ها متعلق به Valve هستند؛ این برنامه یک ابزار غیررسمی است.

</div>

---

## 🇬🇧 English

**Steam Library Analyzer** reads your Steam library locally (no login, no API key) and builds a complete dashboard: how many games you own, how many hours you have played, how much disk space is used, which installed games you have never played and which titles you have not touched for over a year.

### Features

- **Full library scan** — reads `libraryfolders.vdf`, every library's `appmanifest_*.acf` files and `localconfig.vdf` for playtime and last played.
- **Summary cards** — game count, total playtime, installed size and installed-but-unplayed games.
- **Top 10 games chart** by playtime.
- **Library status chart** — installed & played / installed & unplayed / removed but played.
- **Genre chart** — after fetching store data (names, genres and header images).
- **Games list** with header image, playtime, size, last played, genres and badges (installed / unplayed / last 2 weeks).
- **Filters and sorting** — search, installed, not installed, unplayed, forgotten (over a year) and sort by playtime, size, last played or name.
- **Insights** — most played game, most active game in the last two weeks, biggest installed game, average playtime and more.
- **CSV export** of the whole library.
- **Persian (RTL) UI** with a navy and Steam-blue theme.

### Install

1. Download **`SteamLibraryAnalyzer-Setup-1.0.0.exe`** from [Releases](../../releases/latest).
2. Run the installer — no .NET runtime or other prerequisites needed.
3. Launch from the desktop or Start menu.

### Build from source

Requires the [.NET 9 SDK](https://dotnet.microsoft.com/download) on Windows.

```powershell
dotnet build desktop\SteamLibraryAnalyzer.csproj -c Release

dotnet publish desktop\SteamLibraryAnalyzer.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -o dist
```

### Tech stack

- **C# / .NET 9** (WinForms) + **WebView2** with a virtual host mapping (`app.local`) and a message bridge for the library scan and HTTP requests
- **Vanilla HTML / CSS / JavaScript** + **ECharts 5.5** for charts
- **Inno Setup** installer (English and Persian)

### License

[MIT](LICENSE). Steam and game names belong to Valve; this is an unofficial tool.

---

<div align="center">

Made with ❤️ for the Persian Steam community

</div>
