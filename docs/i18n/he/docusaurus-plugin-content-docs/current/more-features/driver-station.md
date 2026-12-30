---
sidebar_position: 3
sidebar_label: "🎮 FIRST Driver Station"
---

# 🎮 _FIRST_ Driver Station {#first-driver-station}

AdvantageScope משתלבת באופן הדוק עם [*FIRST*® Driver Station](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) כדי לפשט את הניטור החי במהלך משחקים ואת ניתוח קובצי היומן לאחר המשחק. אפשר להשתמש בה הן ישירות בתוך _FIRST_ Driver Station (באמצעות [AdvantageScope Lite](/more-features/advantagescope-lite)) והן דרך אפליקציית שולחן העבודה של AdvantageScope.

## גישה ל-AdvantageScope מתוך Driver Station {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) מובנית בתוך _FIRST_ Driver Station ואינה דורשת התקנה נפרדת. כדי לפתוח אותה, לחצו על סמל ה-⚙️ ב-_FIRST_ Driver Station ובחרו **Open Log Viewer in Browser**, או היכנסו ישירות לכתובת `http://localhost:6768/ascope`.

<img src="/img/tutorials/taking-control-1.webp" alt="פתיחת AdvantageScope Lite מתוך FIRST Driver Station" />

בעת הפעלה מתוך _FIRST_ Driver Station:

- AdvantageScope מתחברת אוטומטית בשידור חי ל-Driver Station ונפתחת עם [פריסת ברירת המחדל של Driver Station](#default-layout).
- אפשר לפתוח קובצי `.wpilog` שמורים של Driver Station מתוך `קובץ` > `פתיחת יומן(ים)...`, ולפתוח קובצי יומן חיצוניים של Driver Station באמצעות גרירה ושחרור לתוך החלון.
- אפשר לשחזר את הפריסה לברירת המחדל בכל עת דרך `כרטיסיות` > `איפוס לפריסת ברירת המחדל`.
- אפשר לשנות את שפת הממשק תחת `אפליקציה` > `הגדרת שפה`, והיא מכבדת אוטומטית את הגדרת **אילוץ אנגלית** של Driver Station כשהיא מופעלת.

## שימוש באפליקציית שולחן העבודה {#desktop-application}

אפליקציית שולחן העבודה של AdvantageScope מספקת תמיכה מלאה הן בנתונים חיים מ-Driver Station והן בקובצי יומן שמורים של Driver Station:

- כשמריצים את האפליקציה על אותו מחשב שבו פועל _FIRST_ Driver Station, לחצו על `קובץ` > `התחברות ל-Driver Station` (או הקישו `Ctrl+Option+Shift+K` ב-macOS / `Ctrl+Alt+Shift+K` ב-Windows/Linux) כדי להזרים נתוני אבחון חיים מה-DS ללא צורך בהגדרה נוספת.
- התחברות חיה ל-_FIRST_ Driver Station או פתיחת קובץ `.wpilog` שהוקלט על ידו מציעות אוטומטית להשתמש בחלון ייעודי עם פריסת ברירת המחדל של Driver Station (או לעשות שימוש חוזר בחלון קיים עם פריסת DS).
- אפשר להעביר כל חלון שולחן עבודה לפריסת Driver Station באופן ידני דרך `קובץ` > `איפוס לפריסת DS`.
- אפשר למזג יומני Driver Station עם קובצי `.wpilog` מהרובוט דרך `קובץ` > `הוספת יומן(ים) חדשים...` עם יישור אוטומטי של חותמות הזמן, כך שאפשר להשוות ישירות בין טלמטריית הרובוט לבין מדדי רשת, מתח סוללה או אירועי FMS. להדרכה צעד-אחר-צעד, עיינו במדריך 🕹️ [לוקחים שליטה](/tutorials/taking-control).

## פריסת ברירת המחדל של Driver Station {#default-layout}

הפריסה המובנית של Driver Station כוללת כרטיסיות מוגדרות מראש המותאמות לשדות שמתעד _FIRST_ Driver Station. כל כרטיסייה משתמשת בכינויים קריאים לאותות נפוצים.

:::tip
כמה כרטיסיות כוללות שדות אבחון נוספים ש**מוסתרים כברירת מחדל** כדי לשמור על תצוגה ראשונית נקייה. לחצו על סמל העין ליד כל שדה מוסתר ברשימת המקורות כדי להציג אותו.
:::

### סקירה כללית {#overview}

הכרטיסייה **סקירה כללית** היא 📉 [גרף קווי](/tab-reference/line-graph) המספק סיכום ברמה גבוהה של תקינות הרובוט לאורך משחק. מתח הסוללה (`0–20 V`) מוצג על הציר השמאלי וניצולת מעבד הרובוט (`0–100%`) על הציר הימני. בתחתית, שדות בדידים מדגישים את מצב הרובוט, נפילות מתח (brownout), תקלות Watchdog, עצירות חירום, מצב החיבור ל-FMS והתראות פעילות של Driver Station מקובצות לפי חומרה.

<img src="/img/more-features/driver-station/he/driver-station-1.webp" alt="כרטיסיית סקירה כללית בפריסת ברירת המחדל של Driver Station" />

### מסוף {#console}

הכרטיסייה **מסוף** היא תצוגת 💬 [מסוף](/tab-reference/console) המקושרת ל-`DS:/Dscomm/Console` ומציגה את פלט המסוף של הרובוט והודעות אירועים מ-Driver Station. הדגשת אזהרות ושגיאות מופעלת כברירת מחדל לצד תמיכה מלאה ב[רצפי בריחה של ANSI](/tab-reference/console#ansi-formatting). לחיצה על כל שורה מקפיצה את ציר הזמן המסונכרן בכל הכרטיסיות אל אותה חותמת זמן.

<img src="/img/more-features/driver-station/he/driver-station-2.webp" alt="כרטיסיית מסוף בפריסת ברירת המחדל של Driver Station" />

### חשמל {#power}

הכרטיסייה **חשמל** היא 📉 [גרף קווי](/tab-reference/line-graph) המתמקד בצריכת זרם וביציבות המתח. מתח הסוללה (`0–20 V`) מוצג על הציר השמאלי מול זרמי כל 24 ערוצי חלוקת החשמל (`0–80 A`) על הציר הימני, עם מחוונים בדידים בתחתית עבור נפילות מתח והתראות סוללה במתח גבוה.

<img src="/img/more-features/driver-station/he/driver-station-3.webp" alt="כרטיסיית חשמל בפריסת ברירת המחדל של Driver Station" />

### תקשורת {#communication}

הכרטיסייה **תקשורת** היא 📉 [גרף קווי](/tab-reference/line-graph) לאבחון תקינות הרשת בין ה-Driver Station, הרובוט, הרדיו וה-FMS. זמן הלוך-חזור של חבילות (`ms`) מוצג על הציר השמאלי וחבילות שאבדו על הציר הימני, עם נתיבים בדידים העוקבים אחר חיבור ה-TCP לרובוט, מוכנות קוד הרובוט והחיבור ל-FMS. זמן הלוך-חזור FMS, חבילות FMS שאבדו וזמינות פינג לרובוט, לרדיו ול-FMS טעונים מראש ומוסתרים כברירת מחדל.

<img src="/img/more-features/driver-station/he/driver-station-4.webp" alt="כרטיסיית תקשורת בפריסת ברירת המחדל של Driver Station" />

### מערכת {#system}

הכרטיסייה **מערכת** היא 📉 [גרף קווי](/tab-reference/line-graph) המנטר את משאבי העיבוד והזיכרון הן בבקר הרובוט והן במחשב ה-Driver Station. ניצולת מעבד הרובוט, מעבד DS וזיכרון DS (`0–100%`) מוצגת על הציר השמאלי לצד זיכרון ה-RAM הפנוי ברובוט (`GB`) על הציר הימני. רמת סוללת DS והאחסון הפנוי ברובוט טעונים מראש ומוסתרים כברירת מחדל.

<img src="/img/more-features/driver-station/he/driver-station-5.webp" alt="כרטיסיית מערכת בפריסת ברירת המחדל של Driver Station" />

### CAN {#can}

הכרטיסייה **CAN** היא 📉 [גרף קווי](/tab-reference/line-graph) המציג את הניצולת (`0–100%`) על הציר השמאלי עבור **אפיק CAN 0** עד **אפיק CAN 4**, כך שאפשר לזהות בקלות עומס יתר באפיק או קפיצות תעבורה בזמן פעילות אינטנסיבית של מנגנונים.

<img src="/img/more-features/driver-station/he/driver-station-6.webp" alt="כרטיסיית CAN בפריסת ברירת המחדל של Driver Station" />

### ג'ויסטיקים {#joysticks}

הכרטיסייה **ג'ויסטיקים** היא תצוגת 🎮 [ג'ויסטיקים](/tab-reference/joysticks) להפעלה חוזרת של קלט בקרים חי או מוקלט. חריצים 0 ו-1 מוגדרים כברירת מחדל ל-**ג'ויסטיק גנרי** (וחריצים 2–5 מוגדרים ל-**ללא**), ואפשר להחליף כל חריץ לפריסת בקר ייעודית כגון בקר Xbox או PlayStation.

<img src="/img/more-features/driver-station/he/driver-station-7.webp" alt="כרטיסיית ג'ויסטיקים בפריסת ברירת המחדל של Driver Station" />

### סטטיסטיקת סוללה {#battery-stats}

הכרטיסייה **סטטיסטיקת סוללה** היא תצוגת 📊 [סטטיסטיקה](/tab-reference/statistics) המציגה את היסטוגרמת ההתפלגות (`0–20 V`, גודל צעד `0.5 V`) ומדדי סיכום למתח הסוללה לאורך כל הפרקים שבהם הרובוט היה **מופעל** ביומן.

<img src="/img/more-features/driver-station/he/driver-station-8.webp" alt="כרטיסיית סטטיסטיקת סוללה בפריסת ברירת המחדל של Driver Station" />

### סטטיסטיקת ניצולת {#utilization-stats}

הכרטיסייה **סטטיסטיקת ניצולת** היא תצוגת 📊 [סטטיסטיקה](/tab-reference/statistics) המציגה את היסטוגרמת ההתפלגות (`0–100%`, גודל צעד `5%`) ומדדי סיכום בפרקים שבהם הרובוט היה **מופעל** עבור ניצולת מעבד הרובוט ומעבד DS, כאשר **אפיק CAN 0** עד **אפיק CAN 4** טעונים מראש ומוסתרים כברירת מחדל.

<img src="/img/more-features/driver-station/he/driver-station-9.webp" alt="כרטיסיית סטטיסטיקת ניצולת בפריסת ברירת המחדל של Driver Station" />
