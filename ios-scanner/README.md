# AI CAD STUDIO Scanner (iPhone)

Aplicație iPhone care scanează un obiect 3D **în întregime pe telefon** (fără server, fără internet, fără cost):

1. **Captură ghidată cu ARKit** (merge și fără LiDAR): atingi baza obiectului pe ecran, apoi mergi încet în jurul lui. Pozele se fac automat, fiecare cu poziția exactă a telefonului dată de ARKit.
2. **Reconstrucție pe telefon**, pe una din două căi:
   - **Apple Object Capture**, dacă iPhone-ul o suportă (aplicația verifică la pornire). Dă un model texturat USDZ și îl poți vedea în AR.
   - **Metoda proprie**, pe orice iPhone: Vision decupează obiectul în fiecare poză, un bloc de voxeli e „sculptat” după contururi folosind pozițiile ARKit, iar suprafața se colorează din poze. Exportă **OBJ color** și **STL** în milimetri.
3. **Vizualizare** 3D în aplicație, dimensiuni în mm și export prin Share (AirDrop, Files, mail).

Limitele sunt spuse cinstit: golurile pe care niciun contur nu le arată (interiorul unei căni) rămân pline. Părțile foarte subțiri pot dispărea. Obiectele lucioase sau transparente se decupează prost. **Codul nu a fost încă compilat**: e scris pe Windows, iar prima compilare se face în Xcode.

## Instalare pe iPhone cu Xcode (gratuit, cu Apple ID-ul tău)

Ai nevoie de un Mac cu Xcode instalat (din App Store) și de iPhone conectat prin cablu.

### 1. Descarcă fișierele
Pe Mac, deschide pagina repository-ului pe GitHub, pe branch-ul indicat. Apasă **Code → Download ZIP** și dezarhivează. Fișierele sunt în folderul `ios-scanner/AICADScanner/` (6 fișiere `.swift`).

### 2. Creează proiectul
1. Xcode → **File → New → Project…** → **iOS** → **App** → Next.
2. Completează:
   - **Product Name:** `AICADScanner`
   - **Team:** apasă „Add Account…”, intră cu Apple ID-ul tău, apoi alege **„(Personal Team)”**.
   - **Organization Identifier:** ceva unic, de exemplu `com.numeletau.aicad`
   - **Interface:** SwiftUI · **Language:** Swift · **Storage:** None · **debifează** testele.
3. Salvează proiectul, de exemplu pe Desktop.

### 3. Pune codul nostru
1. În stânga, în Project Navigator, șterge `ContentView.swift` și `AICADScannerApp.swift` făcute de Xcode: clic dreapta → Delete → **Move to Trash**.
2. Trage cele 6 fișiere `.swift` din folderul descărcat peste folderul galben `AICADScanner` din stânga. În fereastra care apare, bifează **„Copy items if needed”** și ținta **AICADScanner**, apoi Finish.

### 4. Permisiuni (obligatoriu, altfel aplicația se închide la cameră)
Clic pe proiect (iconița albastră, sus în stânga) → ținta **AICADScanner** → tabul **Info** → la „Custom iOS Target Properties” apasă **+** și adaugă:
- **Privacy - Camera Usage Description** = `Camera is used to scan objects in 3D.`
- **Application supports iTunes file sharing** = `YES`
- **Supports opening documents in place** = `YES`

Ultimele două fac scanările vizibile în aplicația **Files** de pe iPhone, ca să poți trimite pozele.

### 5. Telefonul
1. Conectează iPhone-ul prin cablu și apasă **Trust** pe telefon.
2. Pe iPhone: **Settings → Privacy & Security → Developer Mode → On**. Telefonul repornește; confirmă.
3. În Xcode, sus în mijloc, alege **iPhone-ul tău** ca destinație.
4. În tabul **Signing & Capabilities**: bifat „Automatically manage signing”, Team = **Personal Team**.

### 6. Mod rapid (recomandat)
**Product → Scheme → Edit Scheme… → Run → Build Configuration: Release.** Fără asta, calculul pe telefon e de câteva ori mai lent.

### 7. Rulează
Apasă **▶ (Run)**. Prima dată, pe iPhone: **Settings → General → VPN & Device Management** → Apple ID-ul tău → **Trust**. Apoi apasă din nou ▶.

### Dacă apar erori
Apasă iconița cu triunghi roșu din stânga sus (Issue Navigator) și trimite un screenshot cu lista de erori.

### Important pentru prezentare
Cu Apple ID gratuit, aplicația **expiră după 7 zile**. Cu 1–2 zile înainte de prezentare, conectează telefonul și apasă din nou ▶ în Xcode.

## Cum scanezi
- Pune obiectul unde poți merge complet în jurul lui (un scaun sau taburet în mijlocul camerei). Ajută o suprafață cu model (o revistă, o pânză) și un fundal care nu seamănă cu obiectul.
- **New scan** → mișcă puțin telefonul până apar punctele galbene → **atinge baza obiectului** pe ecran (apare un punct verde).
- Mergi încet în jurul obiectului, cu el în mijlocul ecranului. Cercul de jos se umple. O a doua tură, puțin mai sus, ajută partea de sus. Ținta e 40–100 de poze.
- **Done** → calculul durează de la câteva zeci de secunde la câteva minute → modelul 3D, dimensiunile în mm și butoanele de export.
