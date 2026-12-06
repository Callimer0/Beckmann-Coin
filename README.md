# Beckmann-Coin · Hash-Rennen

Proof-of-Work-Show mit Wettbüro. Rechner minen um die Wette, das Publikum setzt Beckmann-Coins (BKC) auf seinen Favoriten. Jedes neue Konto startet mit **100 BKC**.

## Was in diesem Ordner liegt

```
public/index.html            Die Webseite (Login, Wetten, Master-Dashboard, Racer-PC)
public/core.js               Die Spielregeln: Konten, Wetten, Auszahlung, SHA-256
netlify/functions/api.mjs    Der Server auf Netlify (benutzt core.js + Netlify Blobs als Speicher)
netlify.toml                 Sagt Netlify, wo Webseite und Server liegen (nichts manuell einstellen!)
package.json                 Liste der benötigten Pakete (@netlify/blobs)
lokaler-server.mjs           Alternative: Server ohne Internet für das Schul-WLAN
.gitignore                   Dateien, die nicht ins GitHub-Repository gehören
```

**Wichtig:** `netlify.toml`, `package.json`, `public/` und `netlify/` müssen direkt in der obersten Ebene liegen, nicht in einem Unterordner.

---

## Veröffentlichen auf Netlify (über GitHub)

> **Nicht** per Drag & Drop auf „Netlify Drop“ hochladen! Dabei werden nur die Webseiten-Dateien veröffentlicht, die Server-Funktion fehlt, und Konten und Wetten funktionieren dann nicht.

### 1. Code auf GitHub hochladen
1. Auf [github.com](https://github.com) anmelden (oder kostenlos registrieren).
2. Oben rechts **+ → New repository**. Name z. B. `beckmann-coin`, **Private** ist in Ordnung. **Create repository**.
3. Auf der leeren Repository-Seite auf **„uploading an existing file“** klicken.
4. Den **Inhalt** dieses Ordners (nicht den Ordner selbst) in das Browserfenster ziehen: `public`, `netlify`, `netlify.toml`, `package.json`, `lokaler-server.mjs`, `README.md`, `.gitignore`.
   Tipp: `.gitignore` ist eine versteckte Datei. Fehlt sie, ist das nicht schlimm.
5. Unten **Commit changes**.
6. Kontrolle: Auf der Repository-Seite müssen `netlify.toml` und `package.json` direkt sichtbar sein.

### 2. Projekt bei Netlify anlegen
1. Auf [app.netlify.com](https://app.netlify.com) mit dem GitHub-Konto anmelden.
2. **Add new project** (früher „Add new site“) → **Import an existing project** → **GitHub**.
3. Netlify Zugriff auf das Repository `beckmann-coin` erlauben und es auswählen.
4. Bei den Einstellungen **nichts ändern**. Netlify liest alles aus `netlify.toml`.
   Build command bleibt leer, Publish directory zeigt `public`, Functions directory `netlify/functions`.
5. Projektname wählen, z. B. `beckmann-coin` → Adresse wird `https://beckmann-coin.netlify.app`.

### 3. Master-Key als geheime Variable eintragen
1. Im Netlify-Projekt: **Project configuration → Environment variables → Add a variable**.
2. Key: `MASTER_KEY` · Value: dein Master-Key · Scopes: **All scopes** (mindestens „Functions“).
3. Speichern.

Der Key steht dann **nur** auf dem Server. Er ist nicht im Code und nicht auf GitHub.

### 4. Neu veröffentlichen
Umgebungsvariablen wirken erst nach einem neuen Deploy:
**Deploys → Trigger deploy → Deploy project**. Warten, bis „Published“ erscheint (etwa 1 Minute).

### 5. Testen
1. `https://<dein-projekt>.netlify.app/api/ping` öffnen. Erwartet: `{"ok":true,"app":"beckmann-coin",…}`
2. Die Startseite öffnen. Oben rechts muss **„Live-Server“** stehen.
3. Mit dem Master-Key ins Dashboard. Auf einem **Handy** ein Konto anlegen. Wetten öffnen, setzen, Rennen starten.

### Später etwas ändern
Datei auf GitHub ersetzen (im Repository auf die Datei → Stift-Symbol oder „Add file → Upload files“). Netlify veröffentlicht automatisch neu.

### Wenn etwas nicht klappt
| Problem | Ursache und Lösung |
|---|---|
| `/api/ping` zeigt „Page not found“ | Die Funktion wurde nicht veröffentlicht. Wurde per Drag & Drop hochgeladen, oder `netlify.toml` liegt in einem Unterordner. → Schritt 1 und 2 prüfen. |
| „Auf dem Server ist noch kein MASTER_KEY eingestellt“ | Variable fehlt oder kein neuer Deploy danach → Schritte 3 und 4. |
| „Der Master-Key ist falsch“ | Tippfehler. Groß- und Kleinschreibung zählen. Den Wert in Netlify prüfen. |
| Oben steht „Verbindung weg“ | Kein Internet oder die Funktion hat einen Fehler. In Netlify unter **Logs → Functions → api** nachsehen. |
| Deploy schlägt fehl | Im Deploy-Log nach der roten Zeile suchen. Meist fehlt `package.json` in der obersten Ebene. |

---

## Am Tag der Show
- Publikum: Adresse (am besten als QR-Code) zeigen → Name eingeben → wetten.
- Master (iPad am Fernseher): Master-Key eingeben → **Bühnenmodus** + **Vollbild**.
- **Wer rechnet?** Das wählst du im versteckten Technik-Panel: im Dashboard **3× schnell auf die goldene Münze oben links tippen** (am PC: 3× Taste T).
  Am besten vor dem Spiegeln auf den Fernseher, sonst sieht das Publikum das Panel.
  - *Nur dieses Gerät*: Alle Racer rechnen auf dem Master-Gerät. Das Publikum sieht trotzdem einzelne „Rechner“.
  - *Racer-PCs*: Jeder PC öffnet `…/#worker`, gibt den Master-Key ein und meldet sich an.
  - *Publikum*: Jedes Handy mit Konto rechnet selbst mit. Bildschirm anlassen!
- Zwischen zwei Shows: im Pult **Show zurücksetzen**.

## Alternative: Lokaler Server im Schul-WLAN (ohne Internet)
Braucht nur [Node.js](https://nodejs.org) (Version 18 oder neuer) auf einem Laptop:
```
MASTER_KEY=DeinKey node lokaler-server.mjs
```
Windows (PowerShell): `$env:MASTER_KEY="DeinKey"; node lokaler-server.mjs`
Der Server zeigt die Adresse an, z. B. `http://192.168.0.23:8080`. Alle Geräte im selben WLAN öffnen sie.

## Für Neugierige: Warum ist der Key sicher?
Der Server vergleicht nur **SHA-256-Hashes**: Er rechnet `SHA-256("k|" + Eingabe)` aus und vergleicht mit dem Hash des echten Keys. Der Key selbst kommt nie zum Handy. Nach jedem falschen Versuch wartet der Server 0,6 Sekunden. Dadurch dauert systematisches Durchprobieren extrem lange.
