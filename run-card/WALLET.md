# Stempelkarte in Dokploy

Die Webkarte funktioniert unabhängig von den Wallets. Für die Wallets die folgenden Variablen in der Anwendung setzen. Dateien als schreibgeschützte Secrets außerhalb des Webroots einbinden, für den Containerbenutzer node lesbar. Keine Schlüssel in Git ablegen.

## Apple Wallet

- KU_PASS_TYPE_ID und KU_TEAM_ID aus Apple Developer
- KU_PASS_CERT und KU_PASS_KEY als Dateipfade zum Pass Type ID Zertifikat und zum zugehörigen privaten Schlüssel im PEM-Format
- KU_WWDR als Dateipfad zum ausstellenden Apple WWDR Zwischenzertifikat in PEM
- KU_PASS_KEY_PASSWORD bei verschlüsseltem Schlüssel

## Google Wallet

Der Container verwendet den Schlüssel im persistenten Volume. Im Demomodus ist /stempelkarte/api/google nur mit angemeldeter Karte aufrufbar. Google beschränkt das Speichern auf Testkonten. Die Schaltfläche ist im Produktionsimage aktiv. Mit KU_GOOGLE_PUBLIC=false in Dokploy und einem neuen Deployment lässt sie sich ausblenden.

- KU_GOOGLE_CLASS_ID als vollständige ID einer GenericClass im Format issuerId.className. Die Klasse wird beim Speichern im signierten Link mitgeliefert.
- KU_GOOGLE_CREDENTIALS als Dateipfad zur JSON-Schlüsseldatei eines für diesen Aussteller freigeschalteten Dienstkontos. Google Wallet API aktivieren und vor öffentlicher Ausgabe Veröffentlichung freigeben lassen.

Google Wallet verwendet pro Mitglied ein stabiles Objekt mit demselben QR-Code wie die Webkarte. Der Link öffnet den aktuellen Stempelstand. Apple zeigt den Stand beim Speichern. Es gibt keine Push-Aktualisierung. Beim ersten Start werden vorherige Kurzzeitcodes einmalig ersetzt. Bereits geöffnete Karten neu laden.
