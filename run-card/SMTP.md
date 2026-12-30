# Kassel United – SMTP in Dokploy

In der Anwendung kassel-united unter Environment eintragen und neu deployen.
Die Zugangsdaten ausschließlich serverseitig hinterlegen.

- SMTP_HOST – SMTP-Hostname des Mailanbieters
- SMTP_PORT – 587 mit STARTTLS (Standard) oder 465 mit direktem TLS
- SMTP_USER – standardmäßig info@naser-solutions.de
- SMTP_PASS – SMTP-Passwort oder App-Passwort

Das Konto muss als info@naser-solutions.de senden dürfen. Das persistente Volume /data bei Updates beibehalten.

Zum Prüfen unter /stempelkarte/ ein Laufkonto öffnen und im Bereich „E-Mail für Passwort-Reset“ eine eigene Adresse bestätigen. Abmelden, mit Laufname und bestätigter Adresse einen Link anfordern und im gleichen Browser mit einem neuen Passwort abschließen. Links sind einmalig und 30 Minuten gültig. Das Admin-Konto nutzt einen separaten Login.
