# Stempelkarte in Dokploy

Die Webkarte funktioniert unabhängig von den Wallets. Für die Wallets die folgenden Variablen in der Anwendung setzen. Dateien als schreibgeschützte Secrets außerhalb des Webroots einbinden, für den Containerbenutzer node lesbar. Keine Schlüssel in Git ablegen.

## Apple Wallet

- KU_PASS_TYPE_ID und KU_TEAM_ID aus Apple Developer
- KU_PASS_CERT und KU_PASS_KEY als Dateipfade zum Pass Type ID Zertifikat und zum zugehörigen privaten Schlüssel im PEM-Format
- KU_WWDR als Dateipfad zum ausstellenden Apple WWDR Zwischenzertifikat in PEM
- KU_PASS_KEY_PASSWORD bei verschlüsseltem Schlüssel

## Google Wallet

- KU_GOOGLE_CLASS_ID als vollständige ID einer bestehenden GenericClass im Format issuerId.className
- KU_GOOGLE_CREDENTIALS als Dateipfad zur JSON-Schlüsseldatei eines für diesen Aussteller freigeschalteten Dienstkontos. Google Wallet API aktivieren und vor öffentlicher Ausgabe Veröffentlichung freigeben lassen.

Nach dem Deployment mit einem Testkonto auf iPhone und Android speichern und den Link zur Live-Karte prüfen. Der Pass enthält den Laufnamen und den Stand beim Speichern. Es gibt keine Push-Aktualisierung. Bei einem neuen Stand auf Android entsteht ein neues Objekt, alte Karten ggf. entfernen. Die rotierenden QR-Codes bleiben ausschließlich in der angemeldeten Webkarte.
