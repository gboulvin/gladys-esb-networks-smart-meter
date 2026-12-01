# ESB Networks smart meter

30-Minuten-Lastgang irischer ESB-Networks-Smart-Meter.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **ESB Networks smart meter** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Nur Irland, Cloud-Zugriff. Öffnen Sie den Tab **Konfiguration** und tragen Sie ein:

- die **MPRN**: die 11-stellige Zählpunktnummer von Ihrer Rechnung;
- **E-Mail** und **Passwort** Ihres [ESB-Networks-Kontos](https://myaccount.esbnetworks.ie), in dem Ihr Smart Meter registriert ist;
- das **Aktualisierungsintervall** (standardmäßig 6 Stunden: ESB veröffentlicht die Messwerte verzögert);
- optional eine **Schwelle für hohen Verbrauch** in kWh pro halbe Stunde (0 = aus).

Mit **Verbindung testen** prüfen Sie das Konto. Das Passwort wird von Gladys gespeichert und nie in die Protokolle geschrieben.

## Verwendung

Die Integration legt ein Gerät für Ihren Zähler an, mit zwei Merkmalen: dem Verbrauch pro 30 Minuten (kWh) und dem Tagesverbrauch (kWh). Die Messwerte werden mit ihrem echten Datum veröffentlicht, daher stimmen die Verlaufsdiagramme, auch wenn ESB sie verspätet liefert. Fügen Sie das Gerät Ihren Dashboards und Energieansichten hinzu.

## Szenen und Dashboards

- **Auslöser**: _Neue Zählermesswerte_ (Variablen: Anzahl, Energie, Zeit des letzten Werts) und _Hoher Verbrauch_ (eine halbe Stunde über Ihrer Schwelle).
- **Aktion**: _Zählermesswerte aktualisieren_ (Ausgaben: neue Messwerte, letzte halbe Stunde, Tagessumme). Sie löst keinen Auslöser aus.
- **Widget** _Smart Meter_: letzte halbe Stunde, Tagessumme, Synchronisierungsstatus und eine Aktualisieren-Taste.

## Hilfe

ESB Networks hat keine öffentliche API: Die Integration meldet sich wie ein Browser in Ihrem Kundenkonto an und lädt Ihre Halbstundendatei. Ändert ESB sein Portal, kann die Anmeldung bis zu einem Update fehlschlagen. Fragen oder Probleme? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-esb-networks-smart-meter/issues).
