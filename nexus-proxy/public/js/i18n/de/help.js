export default {
  help: {
    lead: 'Anleitungen zu allen Funktionen – von den ersten Schritten bis zur Fehlersuche.',
    search: 'Hilfe durchsuchen …',
    results: '{n} Treffer für „{q}“',
    noResults: 'Dazu gibt es keinen Artikel',
    noResultsText: 'Versuche ein anderes Stichwort oder stelle uns deine Frage direkt.',
    stuckTitle: 'Nichts Passendes gefunden?',
    stuckText: 'Schau in die häufigen Fragen oder schreib uns – wir helfen gern.',
    toFaq: 'Zu den FAQ',
    toContact: 'Kontakt aufnehmen',
    articles: '{n} Artikel',
    cat: {
      start: { title: 'Erste Schritte', text: 'Los geht’s in wenigen Minuten.' },
      browse: { title: 'Surfen & Tabs', text: 'Seiten öffnen, wechseln und verstehen.' },
      organize: { title: 'Ordnung halten', text: 'Favoriten, Verlauf und Statistik.' },
      privacy: { title: 'Sicherheit & Datenschutz', text: 'Wie wir dich schützen – und was du steuern kannst.' },
      account: { title: 'Konto & Einstellungen', text: 'Passwort, Geräte, Design, Smartphone.' },
      trouble: { title: 'Probleme lösen', text: 'Wenn etwas nicht wie erwartet funktioniert.' },
    },
    a: {
      'first-steps': {
        title: 'Erste Schritte mit NEXUS PROXY',
        text: ['NEXUS PROXY öffnet geprüfte Webseiten über einen geschützten Server. Du bedienst es wie einen gewöhnlichen Browser – mit Tabs, Favoriten und Verlauf.'],
        steps: ['Erstelle ein Konto (Benutzername und Passwort genügen).', 'Wähle auf der Startseite eine beliebte Seite oder tippe eine Adresse bzw. einen Suchbegriff in die große Leiste.', 'Die Seite öffnet sich im Browser-Bereich. Mit dem Stern speicherst du sie als Favorit.'],
      },
      'address-bar': {
        title: 'Die Adress- und Suchleiste',
        text: ['In die Leiste kannst du eine Webadresse (z. B. wikipedia.org) oder einen Suchbegriff eingeben. NEXUS erkennt selbst, was du meinst: Adressen werden geöffnet, alles andere wird mit deiner Standard-Suchmaschine gesucht.', 'Beim Tippen erscheinen Vorschläge aus deinen Favoriten, deinem Verlauf, den freigegebenen Seiten und – wenn aktiviert – der Suchmaschine. Mit den Pfeiltasten wählst du einen Vorschlag, mit Enter öffnest du ihn.', 'Rechts neben der Leiste wählst du die Suchmaschine. Die Auswahl gilt sofort und bleibt gespeichert.'],
      },
      shortcuts: {
        title: 'Tastenkürzel',
        text: ['Mit der Tastatur bist du schneller: „/“ oder Strg/Cmd + K springt in die Adress- und Suchleiste, Alt + ← und Alt + → gehen zurück und vor, Alt + T öffnet einen neuen Tab, Alt + W schließt ihn, Alt + R oder F5 lädt neu und Alt + H öffnet die Startseite. „?“ zeigt die komplette Übersicht.'],
      },
      tabs: {
        title: 'Mit Tabs arbeiten',
        text: ['Jeder Tab behält seine eigene Seite und seinen eigenen Verlauf. Mit „+“ öffnest du einen neuen Tab, mit dem „×“ schließt du ihn. Per Klick auf den Tab wechselst du; mit der mittleren Maustaste schließt du ihn schnell.', 'Deine Tabs bleiben gespeichert: Wenn du die Seite neu lädst oder dich später wieder anmeldest, sind sie wieder da. Es sind bis zu 12 Tabs gleichzeitig möglich.'],
      },
      navigation: {
        title: 'Zurück, Vorwärts und Neu laden',
        text: ['Die Pfeile links neben der Adressleiste führen durch den Verlauf des aktuellen Tabs. „Neu laden“ ruft die Seite erneut ab; „Startseite“ springt zur Startseite von NEXUS. Während eine Seite lädt, zeigt ein Fortschrittsbalken den Stand.'],
      },
      'what-works': {
        title: 'Was funktioniert – und was nicht',
        text: ['NEXUS zeigt Seiten ohne Skripte an, weil fremder Code das größte Sicherheitsrisiko ist. Artikel, Nachschlagewerke, Nachrichten, Dokumentationen und Foren funktionieren gut: Text, Bilder, Tabellen und das Layout bleiben erhalten.', 'Nicht möglich sind Seiten, die ohne Skripte nichts anzeigen (Web-Apps wie Webmail, Karten, Online-Banking), Anmeldungen und andere absendende Formulare. Such-Formulare (GET) funktionieren.'],
      },
      'request-site': {
        title: 'Eine Seite freischalten lassen',
        text: ['Es werden nur Domains geöffnet, die die Administration freigegeben hat. Fehlt dir eine Seite, schlägst du sie vor:'],
        steps: ['Gib die Adresse ein. Ist sie nicht freigegeben, erscheint ein Hinweis mit dem Knopf „Freischaltung anfragen“.', 'Beschreibe kurz, wofür du die Seite brauchst, und sende die Anfrage ab.', 'Die Administration prüft sie. Nach der Freigabe lässt sich die Seite sofort öffnen.'],
      },
      favorites: {
        title: 'Favoriten speichern und verwalten',
        text: ['Klicke in der Adressleiste auf den Stern, um die aktuelle Seite zu speichern. Unter „Favoriten“ kannst du Einträge umbenennen, löschen, in Kategorien einordnen und per Ziehen und Ablegen neu sortieren. Alternativ sortierst du nach Name, Datum oder Häufigkeit.', 'Versehentlich gelöscht? Direkt nach dem Löschen erscheint „Rückgängig“.'],
      },
      categories: {
        title: 'Kategorien für Favoriten',
        text: ['Eigene Kategorien helfen, Favoriten zu ordnen. Lege sie unter „Favoriten → Kategorien → Neue Kategorie“ an, gib ihnen einen Namen und eine Farbe und ordne Favoriten über deren Menü zu. Über die Filter-Chips oben zeigst du jeweils nur eine Kategorie an.'],
      },
      saved: {
        title: 'Gespeicherte Seiten („Später lesen“)',
        text: ['Gespeicherte Seiten sind wie Lesezeichen mit Notiz: Speichere eine Seite über das Menü des Browsers, ergänze eine Notiz und finde sie später über die Suche wieder. Anders als Favoriten erscheinen sie nicht auf der Startseite.'],
      },
      history: {
        title: 'Verlauf und Suchverlauf',
        text: ['Unter „Verlauf“ siehst du besuchte Seiten nach Tagen gruppiert und deine früheren Suchen. Du kannst einzelne Einträge entfernen oder den Verlauf für die letzte Stunde, den Tag, die Woche oder komplett löschen.', 'Wer nichts speichern möchte, schaltet den Verlauf unter Einstellungen → Datenschutz ab.'],
      },
      stats: {
        title: 'Statistiken verstehen',
        text: ['Die Statistik zeigt nur deine eigene Nutzung: Seitenaufrufe pro Tag, die meistbesuchten Seiten, Verteilung nach Kategorien, Ladezeiten und deine aktivsten Uhrzeiten. Zu jedem Diagramm gibt es eine Tabellenansicht.', '„Ø Ladezeit“ ist der Durchschnitt, „p50“ der typische Wert und „p95“ der Wert, den 95 % der Aufrufe unterbieten. Die Erfassung kannst du ausschalten und die Daten jederzeit zurücksetzen.'],
      },
      'how-secure': {
        title: 'Wie NEXUS PROXY dich schützt',
        text: ['Jede Seite durchläuft mehrere unabhängige Schutzschichten: Nur freigegebene Domains werden geladen, unsichere Verbindungen werden auf HTTPS hochgestuft, Adressen aus internen Netzen werden abgelehnt, Skripte und aktive Inhalte werden entfernt und die Seite wird in einer abgeschotteten Sandbox angezeigt. Zeit- und Größenlimits sowie Ratenbegrenzung verhindern Missbrauch.', 'Wichtig: NEXUS PROXY schützt vor schädlichen Inhalten, ist aber kein Anonymisierungsdienst. Deine Verlaufsdaten liegen bei dir – nicht bei der Zielseite.'],
      },
      'privacy-controls': {
        title: 'Datenschutz selbst steuern',
        text: ['Unter Einstellungen → Datenschutz bestimmst du, was gespeichert wird: Verlauf, Suchverlauf, Statistik und die Abfrage von Suchvorschlägen. Ausgeschaltete Funktionen speichern nichts Neues. Bereits gespeicherte Daten löschst du unter „Verlauf“ und „Statistiken“.'],
      },
      'export-delete': {
        title: 'Daten exportieren und Konto löschen',
        text: ['Unter Einstellungen → Daten & Konto lädst du alle zu deinem Konto gespeicherten Daten als JSON-Datei herunter. Dort kannst du dein Konto auch löschen: Das entfernt Favoriten, Verlauf, Statistik, Einstellungen und Profilbild unwiderruflich. Zur Bestätigung ist dein Passwort nötig.'],
      },
      password: {
        title: 'Passwort ändern und Geräte verwalten',
        text: ['Ein gutes Passwort ist lang (mindestens 10 Zeichen) und nirgends sonst in Gebrauch. Ändere es unter Einstellungen → Sicherheit; dabei werden alle anderen Geräte abgemeldet.', 'Im selben Bereich siehst du alle angemeldeten Geräte und kannst einzelne oder alle anderen abmelden – praktisch, wenn du dich an einem fremden Gerät angemeldet hast.'],
      },
      themes: {
        title: 'Design und Sprache anpassen',
        text: ['Unter Einstellungen → Darstellung wählst du Dunkel, Hell oder „Automatisch“ (folgt deinem Betriebssystem), eine von vier Farbwelten und ob Animationen und der animierte Hintergrund laufen sollen. Wer Bewegung reduzieren möchte, schaltet Animationen aus – NEXUS beachtet außerdem die Systemeinstellung „Bewegung reduzieren“.', 'Die Sprache (Deutsch/Englisch) wechselst du oben rechts oder unter Einstellungen → Sprache & Suche.'],
      },
      mobile: {
        title: 'NEXUS PROXY am Smartphone',
        text: ['Auf kleinen Bildschirmen wird die Seitenleiste zu einer Navigationsleiste am unteren Rand; alle Bedienelemente sind für Touch ausgelegt. Du kannst NEXUS wie eine App zum Startbildschirm hinzufügen: In Chrome über das Menü „Zum Startbildschirm hinzufügen“, in Safari über „Teilen → Zum Home-Bildschirm“.'],
      },
      'not-loading': {
        title: 'Eine Seite lädt nicht',
        text: ['Wenn eine Seite nicht erscheint, zeigt NEXUS einen verständlichen Hinweis. Häufige Ursachen und Lösungen:'],
        steps: ['„Nicht erreichbar / Zeitüberschreitung“: Die Zielseite antwortet nicht. Versuche es später oder mit „Neu laden“ noch einmal.', '„Zu groß“: Die Seite oder Datei überschreitet das Größenlimit.', '„Zu viele Anfragen“: Warte kurz, die Ratenbegrenzung hebt sich automatisch auf.', 'Bleibt der Fehler, schreib uns über das Kontaktformular – mit der Adresse der Seite.'],
      },
      blocked: {
        title: '„Nicht freigegeben“ oder „blockiert“',
        text: ['„Nicht freigegeben“ bedeutet, dass die Domain nicht auf der Whitelist steht – du kannst die Freigabe anfragen (siehe „Eine Seite freischalten lassen“). „Blockiert“ bedeutet, dass die Domain als unsicher eingestuft wurde; solche Seiten werden bewusst nicht geöffnet.'],
      },
      'broken-layout': {
        title: 'Eine Seite sieht anders aus als gewohnt',
        text: ['Weil Skripte entfernt werden, fehlen Funktionen, die auf JavaScript beruhen: Menüs zum Aufklappen, nachladende Inhalte, Animationen, Cookie-Banner und Ähnliches. Der eigentliche Inhalt bleibt in aller Regel lesbar. Bei Seiten, die ohne Skripte gar nichts zeigen, ist NEXUS PROXY nicht das richtige Werkzeug.'],
      },
    },
  },
  faq: {
    lead: 'Antworten auf die häufigsten Fragen.',
    search: 'FAQ durchsuchen …',
    noResults: 'Keine passende Frage gefunden',
    stuckTitle: 'Deine Frage ist nicht dabei?',
    stuckText: 'Im Hilfe-Center stehen ausführliche Anleitungen – oder du schreibst uns direkt.',
    toHelp: 'Zum Hilfe-Center',
    q: {
      what: { q: 'Was ist NEXUS PROXY?', a: ['Eine Webplattform, die Webseiten für dich auf einem Server abruft, prüft und bereinigt und in einem geschützten Browser-Fenster anzeigt. Dazu bekommst du Tabs, Favoriten, Verlauf, Statistik und Einstellungen in einer modernen Oberfläche.'] },
      why: { q: 'Warum kann ich nicht jede Seite öffnen?', a: ['Aus Sicherheitsgründen werden nur Domains geöffnet, die die Administration geprüft und freigegeben hat (Whitelist). Fehlt dir eine Seite, kannst du sie direkt in der App zur Freigabe vorschlagen.'] },
      free: { q: 'Kostet NEXUS PROXY etwas?', a: ['Die Nutzung ist kostenlos. Ob und wie ein Betreiber den Dienst anbietet, legt der jeweilige Betreiber fest (siehe Impressum).'] },
      account: { q: 'Brauche ich eine E-Mail-Adresse für ein Konto?', a: ['Nein. Benutzername und Passwort genügen. Dafür gibt es keine „Passwort vergessen“-Funktion per E-Mail – bewahre dein Passwort gut auf, zum Beispiel in einem Passwort-Manager.'] },
      forgot: { q: 'Ich habe mein Passwort vergessen. Was nun?', a: ['Ohne hinterlegte E-Mail-Adresse kann das Passwort nicht automatisch zurückgesetzt werden. Wende dich über das Kontaktformular an die Administration, die dein Konto prüfen kann.'] },
      scripts: { q: 'Warum funktionieren manche Seiten nicht richtig?', a: ['NEXUS entfernt Skripte aus Seiten, weil fremder Code das größte Sicherheitsrisiko im Web ist. Inhalte bleiben lesbar, aber Funktionen, die JavaScript brauchen (Web-Apps, Karten, Live-Inhalte), laufen nicht.'] },
      login: { q: 'Kann ich mich auf Seiten anmelden oder Formulare absenden?', a: ['Nein. Es werden nur Abrufe (GET) durchgereicht. Such-Formulare funktionieren, Anmeldungen und andere absendende Formulare nicht. Das ist Absicht: So können deine Zugangsdaten nie über den Server einer fremden Seite landen.'] },
      anonymous: { q: 'Macht mich NEXUS PROXY anonym?', a: ['Die Zielseite sieht nur die Adresse des NEXUS-Servers, nicht deine. NEXUS ist aber ein Sicherheits- und Komfort-Werkzeug und kein Anonymisierungsdienst: Der Betreiber kann technisch sehen, welche Seiten abgerufen werden, wenn du den Verlauf aktiviert hast. Du kannst Verlauf, Suchverlauf und Statistik abschalten.'] },
      data: { q: 'Welche Daten werden gespeichert?', a: ['Konto (Passwort nur als Hash), Einstellungen, Favoriten und gespeicherte Seiten – plus, wenn du es nicht abschaltest, Verlauf, Suchverlauf und persönliche Statistik. Alles ist nur für dich sichtbar. Details stehen in der Datenschutzerklärung.'] },
      delete: { q: 'Wie lösche ich meine Daten?', a: ['Verlauf, Suchverlauf und Statistik löschst du in den jeweiligen Bereichen. Dein ganzes Konto löschst du unter Einstellungen → Daten & Konto; zuvor kannst du alles als JSON-Datei exportieren.'] },
      devices: { q: 'Kann ich mehrere Geräte nutzen?', a: ['Ja. Melde dich auf jedem Gerät an – Favoriten, Verlauf und Einstellungen sind überall gleich. Unter Einstellungen → Sicherheit siehst du alle angemeldeten Geräte und kannst sie abmelden.'] },
      speed: { q: 'Warum dauert das Laden manchmal etwas länger?', a: ['Die Seite wird erst von unserem Server abgerufen und geprüft, bevor sie zu dir kommt. Das kostet bei großen Seiten einen Moment. Die Ladezeiten siehst du in deiner Statistik.'] },
      mobile: { q: 'Gibt es eine App?', a: ['NEXUS PROXY läuft im Browser auf Desktop, Tablet und Smartphone und lässt sich zum Startbildschirm hinzufügen – dann startet es wie eine App, ohne Adressleiste.'] },
      offline: { q: 'Funktioniert NEXUS PROXY offline?', a: ['Nein, denn Seiten werden live abgerufen. Verlierst du die Verbindung, zeigt NEXUS einen Hinweis und stellt die Verbindung automatisch wieder her, sobald du online bist.'] },
      admin: { q: 'Wie werde ich Administrator?', a: ['Administratoren legt der Betreiber auf dem Server an (Befehl „npm run admin“). Es gibt bewusst keine Möglichkeit, sich selbst in der App zum Administrator zu machen.'] },
    },
  },
};
